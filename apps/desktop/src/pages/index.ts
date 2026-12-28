// The pages of the web that somebody at work has open, each a view in the window that the person can look at and take over. What an agent does with one is
// Orca's browser, whole. This is bundled by itself and loaded with the first page: see ../main/pages.ts.
import {
  AgentBrowserBridge, applyBrowserSessionProxies, BrowserError, BrowserHostLeaseRegistry, BrowserHostRequestRegistry, browserManager, browserSessionRegistry, ElectronAppEnvironment,
  ELECTRON_EMITTER_MAX_LISTENERS_PER_EVENT, forgetBrowserProfileOwnedStores, handleBrowserGuestLogin, handleElectronProxyLogin, initializeBrowserIdentityModeStore, initializeBrowserProcessUserAgent,
  initializeBrowserSessionsForApp, isBrowserIdentityModeStoreInitialized, isEligibleLocalCertificateHost, LOCAL_CLI_RPC_CALLER, normalizeBrowserNavigationUrl, OffscreenBrowserBackend, respondToBrowserPagePrompt,
  pendingSnapshotRemovals, retireDeletedBrowserSessionProfile, RuntimeBrowserCommands, RuntimeBrowserPageRegistry, runWithActiveRpcCaller, setAppEnvironment,
  setNetworkProxySettingsSource, setPageViews,
} from "@daoris/refs/orca-pages";
import { app, BaseWindow, session, webContents, type BrowserWindow, type Rectangle, type WebContents, type WebContentsView } from "electron";
import { mkdirSync } from "node:fs";
import type { Page, PageDoes } from "../bridge.ts";

/** One that nobody has looked at yet is as large as Orca has it. */
const UNSEEN: Rectangle = { x: 0, y: 0, width: 1280, height: 800 };
type Options = { window(): BrowserWindow | undefined; folder: string; orcaProfileId: string; proxy: string; changed(): void };

function securityOf(url: string): Page["security"] {
  const parsed = URL.parse(url);
  if (parsed?.protocol === "https:") return "secure";
  if (parsed?.protocol === "http:") return isEligibleLocalCertificateHost(parsed.hostname) ? "local" : "insecure";
  if (parsed?.protocol === "about:" || parsed?.protocol === "file:") return "local";
}

function login(event: Electron.Event, guest: WebContents | null, details: Electron.AuthenticationResponseDetails, auth: Electron.AuthInfo, reply: (user?: string, password?: string) => void) {
  handleElectronProxyLogin(event, guest, details, auth, reply, session.defaultSession);
  handleBrowserGuestLogin(event, guest, details, auth, reply);
}

// Popup guests have the same navigation, security and dialog listeners as the page that opened them.
function guestCreated(_: Electron.Event, guest: WebContents) {
  if (browserSessionRegistry.profileIdForSession(guest.session) !== null) guest.setMaxListeners(ELECTRON_EMITTER_MAX_LISTENERS_PER_EVENT);
}

export async function openPages({ window, folder, orcaProfileId, proxy, changed }: Options) {
  mkdirSync(folder, { recursive: true });
  // The program that a page is worked with would keep its own in the person's home folder.
  process.env.AGENT_BROWSER_SOCKET_DIR = folder;
  setAppEnvironment(new ElectronAppEnvironment());
  const first = !isBrowserIdentityModeStoreInitialized();
  if (first) initializeBrowserProcessUserAgent(initializeBrowserIdentityModeStore(folder).appliedMode);
  let through = { httpProxyUrl: proxy }, shown: { page: string; at: Rectangle } | undefined, closed = false;
  setNetworkProxySettingsSource(() => through);
  const profile = { orcaProfileId, profileDirectory: folder, routeMaintenance: false };
  if (first) await initializeBrowserSessionsForApp(profile);
  else {
    browserSessionRegistry.configureForOrcaProfile(profile);
    await browserSessionRegistry.initializeBrowserSessionsFromPersistedState();
  }
  const views = new Set<WebContentsView>(), sessions = new Map<string, string>(), pending = new Set<Promise<unknown>>();
  const tell = () => { if (!closed) changed(); };
  const renderer = () => window()?.webContents;
  app.on("login", login);
  app.on("web-contents-created", guestCreated);

  const contentsOf = (page: string): WebContents | undefined => { const id = browserManager.getGuestWebContentsId(page); return id === null ? undefined : webContents.fromId(id) ?? undefined; };
  function lay() {
    const its = shown && contentsOf(shown.page);
    for (const view of views) {
      const isIt = its !== undefined && view.webContents === its;
      if (isIt) view.setBounds(shown!.at);
      view.setVisible(isIt);
    }
  }
  /** Small windows that a page has opened, to sign in for one. Orca keeps them out of sight where it has no window, and here the person is to use them. */
  function toFront(contents: WebContents | undefined) {
    const its = contents && BaseWindow.getAllWindows().find(one => one.contentView.children.some(child => (child as WebContentsView).webContents === contents) || (one as { webContents?: WebContents }).webContents === contents);
    its?.show();
    its?.focus();
  }
  setPageViews({
    renderer,
    prompt(guest) {
      const browserPageId = browserManager.getOwningTabIdForGuestWebContentsId(guest), own = renderer();
      return browserPageId && own ? { browserPageId, renderer: own } : undefined;
    },
    active(page, session) {
      sessions.delete(page);
      if (session) sessions.set(page, session);
      tell();
    },
    opened(view) {
      const its: WebContents = view.webContents;
      views.add(view);
      window()?.contentView.addChildView(view);
      view.setBounds(UNSEEN);
      view.setVisible(false);
      for (const event of ["did-navigate", "did-navigate-in-page", "page-title-updated", "did-start-loading", "did-stop-loading", "did-fail-load"] as const) its.on(event as "did-navigate", tell);
      // One that the person's own click opened is what they wait for.
      its.on("did-create-window", () => setTimeout(() => {
        if (closed || its.isDestroyed()) return;
        const page = browserManager.getTabIdForWebContentsId(its.id), popup = page !== null && !browserManager.control.isAgentUsingPage(page) && browserManager.getPopupPages().findLast(({ openerBrowserPageId }) => openerBrowserPageId === page);
        if (popup) toFront(webContents.fromId(popup.webContentsId));
        tell();
      }, 100));
    },
    closed(view) {
      if (!views.delete(view)) return;
      window()?.contentView.removeChildView(view);
      tell();
    },
  });
  const bridge = new AgentBrowserBridge(browserManager, { onTabsChanged: tell });
  const backend = new OffscreenBrowserBackend(browserManager, { getAgentBrowserBridge: () => bridge });
  const leases = new BrowserHostLeaseRegistry({ authorityRuntimeId: "daoris" }), requests = new BrowserHostRequestRegistry(), elsewhere = new RuntimeBrowserPageRegistry(), place = async (selector: string) => ({ id: selector.replace(/^id:/, "") });
  const commands = new RuntimeBrowserCommands({
    getRuntimeId: () => "daoris", getAgentBrowserBridge: () => bridge, getOffscreenBrowserBackend: () => backend, resolveWorkspaceSelector: place, resolveBrowserWorkspace: place, resolveBrowserNetworkExecutionHost: () => ({ kind: "local" }),
    getBrowserHostLeaseRegistry: () => leases, getBrowserHostRequestRegistry: () => requests, getRuntimeBrowserPageRegistry: () => elsewhere, notifyBrowserPageList: tell,
    // Orca has no window of its own here, and opens and closes pages as it does without one.
    getAvailableAuthoritativeWindowId: () => null, getAuthoritativeWindowId() { throw new Error("there is no window of Orca's"); },
  }) as unknown as Record<string, ((...given: unknown[]) => unknown) | undefined>;
  browserManager.setBrowserGuestStateChangedListener(tell);
  browserManager.setOffscreenTabOpener(({ worktreeId, profileId, url, httpReferrer }) => void backend.createTab({ worktreeId, url, ...profileId && { profileId }, ...httpReferrer && { httpReferrer } }).then(tell, error => console.error("a link could not be opened as a page", error)));

  const list = (): Page[] => {
    const popups = browserManager.getPopupPages();
    return [...browserManager.getWebContentsIdByTabId()].flatMap(([id, guest]) => {
      const its = webContents.fromId(guest);
      if (!its || its.isDestroyed()) return [];
      const failed = browserManager.getBrowserPageLoadError(id), { navigationHistory: past } = its, url = its.getURL();
      const children = popups.filter(({ openerBrowserPageId }) => openerBrowserPageId === id);
      const using = [id, ...children.map(one => one.browserPageId)].filter(page => browserManager.control.isAgentUsingPage(page));
      const active = [...sessions.keys()].findLast(page => using.includes(page));
      return [{
        id, workspace: browserManager.getWorktreeIdForTab(id), url, security: securityOf(url), title: its.getTitle(), isLoading: its.isLoading(), canGoBack: past.canGoBack(), canGoForward: past.canGoForward(),
        isAgentAt: using.length > 0, session: active && sessions.get(active), ...failed && { failed: failed.description },
        popups: children.map(({ browserPageId, webContentsId }) => ({ id: browserPageId, url: webContents.fromId(webContentsId)?.getURL() ?? "" })),
      }];
    });
  };
  async function track<T>(work: Promise<T>): Promise<T> {
    pending.add(work);
    try { return await work; } finally { pending.delete(work); tell(); }
  }
  return {
    list,
    /** What an agent asks, by Orca's name for it. */
    async run(method: string, given: unknown[], session?: string) {
      const command = commands[method];
      if (closed || !command) throw new BrowserError("browser_unavailable", `there is no ${method} here`);
      return track(runWithActiveRpcCaller(LOCAL_CLI_RPC_CALLER, async () => command(...given), session));
    },
    async open(workspace: string, to: string) {
      const { browserPageId } = await backend.createTab({ worktreeId: workspace, url: normalizeBrowserNavigationUrl(to) ?? "about:blank" });
      tell();
      return browserPageId;
    },
    /** The one the person looks at, and where in the window. */
    show(page: string | undefined, at?: Rectangle) {
      if (page && at && page !== shown?.page) {
        const guest = browserManager.getGuestWebContentsId(page);
        if (guest !== null) bridge.onTabChanged(guest, browserManager.getWorktreeIdForTab(page));
      }
      shown = page !== undefined && at ? { page, at } : undefined;
      lay();
    },
    async act(page: string, does: PageDoes) {
      const its = contentsOf(page);
      if (!its) return;
      switch (does.is) {
        case "back": its.navigationHistory.goBack(); break;
        case "forward": its.navigationHistory.goForward(); break;
        case "reload": its.reload(); break;
        case "stop": its.stop(); break;
        // What went wrong with it the page says itself.
        case "go": { const url = normalizeBrowserNavigationUrl(does.to); if (url) await its.loadURL(url).catch(() => {}); break; }
        case "answer": { const own = renderer(); if (own) await track(respondToBrowserPagePrompt(own, does)); break; }
        case "cancelDownload": if (browserManager.downloads.unfinishedIds(page).includes(does.id)) browserManager.downloads.cancel(does.id, "Canceled."); break;
        case "popup": { const popup = browserManager.getPopupPages().find(({ browserPageId }) => browserPageId === does.id); toFront(popup && webContents.fromId(popup.webContentsId)); break; }
        case "close": await backend.closeTab(page);
      }
      tell();
    },
    picture: async (page: string) => (await contentsOf(page)?.capturePage())?.toDataURL(),
    async through(proxy: string) { through = { httpProxyUrl: proxy }; await track(applyBrowserSessionProxies(browserSessionRegistry.listProfiles())); },
    async close() {
      closed = true;
      app.off("login", login);
      app.off("web-contents-created", guestCreated);
      browserManager.setOffscreenTabOpener(null);
      browserManager.setBrowserGuestStateChangedListener(null);
      await backend.destroyAll();
      await Promise.allSettled(pending);
      await bridge.destroyAllSessions();
      browserManager.unregisterAll();
      setPageViews(undefined);
      setNetworkProxySettingsSource(null);
    },
    async forgetProfiles() {
      for (const one of browserSessionRegistry.listProfiles()) {
        const { id, partition } = one, kept = session.fromPartition(partition);
        if (!forgetBrowserProfileOwnedStores(id)) throw new Error("Could not clear saved browser logins.");
        await retireDeletedBrowserSessionProfile(one, undefined, browserSessionRegistry.whenSessionInitializing(partition));
        await Promise.all([kept.clearData(), kept.clearAuthCache()]);
      }
      await Promise.all(pendingSnapshotRemovals());
      browserSessionRegistry.configureForOrcaProfile(profile);
    },
  };
}
export type Pages = Awaited<ReturnType<typeof openPages>>;
