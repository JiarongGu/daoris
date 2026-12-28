// The pages of the web that somebody at work has open, each a view in the window that the person can look at and take over. What an agent does with one is
// Orca's browser, whole. This is bundled by itself and loaded with the first page: see ../main/pages.ts.
import { AgentBrowserBridge, answerBrowserJavaScriptDialog, applyBrowserSessionProxies, BrowserError, BrowserHostLeaseRegistry, BrowserHostRequestRegistry, browserManager, browserSessionRegistry, ElectronAppEnvironment, getBrowserJavaScriptDialog, initializeBrowserIdentityModeStore, initializeBrowserProcessUserAgent, initializeBrowserSessionsForApp, LOCAL_CLI_RPC_CALLER, normalizeBrowserNavigationUrl, OffscreenBrowserBackend, onBrowserJavaScriptDialogOpened, RuntimeBrowserCommands, RuntimeBrowserPageRegistry, runWithActiveRpcCaller, setAppEnvironment, setNetworkProxySettingsSource, setPageViews } from "@daoris/refs/orca-pages";
import { BaseWindow, session, webContents, type Rectangle, type WebContents, type WebContentsView } from "electron";
import { mkdirSync } from "node:fs";
import type { Page, PageDoes } from "../bridge.ts";

/** One that nobody has looked at yet is as large as Orca has it. */
const UNSEEN: Rectangle = { x: 0, y: 0, width: 1280, height: 800 };
/** For so long after the last thing an agent did there it is said to be at it. Orca's own window waits as long. */
const AT_IT = 21_000;

type Options = { window(): BaseWindow | undefined; /** Where what is kept of them goes. */ folder: string; proxy: string; changed(): void };

export async function openPages({ window, folder, proxy, changed }: Options) {
  mkdirSync(folder, { recursive: true });
  // The program that a page is worked with would keep its own in the person's home folder.
  process.env.AGENT_BROWSER_SOCKET_DIR = folder;
  setAppEnvironment(new ElectronAppEnvironment());
  initializeBrowserProcessUserAgent(initializeBrowserIdentityModeStore(folder).appliedMode);
  let through = { httpProxyUrl: proxy }, shown: { page: string; at: Rectangle } | undefined, later: ReturnType<typeof setTimeout> | undefined;
  setNetworkProxySettingsSource(() => through);
  const views = new Set<WebContentsView>(), tell = () => { changed(); clearTimeout(later); later = setTimeout(changed, AT_IT); };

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
    opened(view) {
      const its: WebContents = view.webContents;
      views.add(view);
      window()?.contentView.addChildView(view);
      view.setBounds(UNSEEN);
      view.setVisible(false);
      for (const event of ["did-navigate", "did-navigate-in-page", "page-title-updated", "did-start-loading", "did-stop-loading", "did-fail-load"] as const) its.on(event as "did-navigate", tell);
      onBrowserJavaScriptDialogOpened(its.id, tell);
      // One that the person's own click opened is what they wait for.
      its.on("did-create-window", () => setTimeout(() => {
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
  await initializeBrowserSessionsForApp({ orcaProfileId: "local-default", profileDirectory: folder, routeMaintenance: false });
  let bridge: AgentBrowserBridge | undefined;
  const backend = new OffscreenBrowserBackend(browserManager, { getAgentBrowserBridge: () => bridge ?? null }), its = bridge = new AgentBrowserBridge(browserManager, { onTabsChanged: tell });
  const leases = new BrowserHostLeaseRegistry({ authorityRuntimeId: "daoris" }), requests = new BrowserHostRequestRegistry(), elsewhere = new RuntimeBrowserPageRegistry(), place = async (selector: string) => ({ id: selector.replace(/^id:/, "") });
  const commands = new RuntimeBrowserCommands({
    getRuntimeId: () => "daoris", getAgentBrowserBridge: () => its, getOffscreenBrowserBackend: () => backend, resolveWorkspaceSelector: place, resolveBrowserWorkspace: place, resolveBrowserNetworkExecutionHost: () => ({ kind: "local" }),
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
      const asks = getBrowserJavaScriptDialog(guest), failed = browserManager.getBrowserPageLoadError(id), { navigationHistory: past } = its;
      return [{
        id, workspace: browserManager.getWorktreeIdForTab(id), url: its.getURL(), title: its.getTitle(), isLoading: its.isLoading(), canGoBack: past.canGoBack(), canGoForward: past.canGoForward(), isAgentAt: browserManager.control.isAgentUsingPage(id),
        ...failed && { failed: failed.description }, ...asks && { asks: { kind: asks.type, from: asks.origin, text: asks.message, answer: asks.defaultPromptText } },
        popups: popups.filter(({ openerBrowserPageId }) => openerBrowserPageId === id).map(({ browserPageId, webContentsId }) => ({ id: browserPageId, url: webContents.fromId(webContentsId)?.getURL() ?? "" })),
      }];
    });
  };
  const closeAll = () => Promise.all(list().map(({ id }) => backend.closeTab(id)));
  return {
    list,
    /** What an agent asks, by Orca's name for it. */
    async run(method: string, given: unknown[]) {
      const command = commands[method];
      if (!command) throw new BrowserError("browser_unavailable", `there is no ${method} here`);
      try { return await runWithActiveRpcCaller(LOCAL_CLI_RPC_CALLER, () => command(...given)); } finally { tell(); }
    },
    async open(workspace: string, to: string) {
      const { browserPageId } = await backend.createTab({ worktreeId: workspace, url: normalizeBrowserNavigationUrl(to) ?? "about:blank" });
      tell();
      return browserPageId;
    },
    /** The one the person looks at, and where in the window. */
    show(page: string | undefined, at?: Rectangle) { shown = page !== undefined && at ? { page, at } : undefined; lay(); },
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
        case "answer": answerBrowserJavaScriptDialog(its.id, { accept: does.yes, promptText: does.text ?? "" }); break;
        case "popup": { const popup = browserManager.getPopupPages().find(({ browserPageId }) => browserPageId === does.id); toFront(popup && webContents.fromId(popup.webContentsId)); break; }
        case "close": await backend.closeTab(page);
      }
      tell();
    },
    picture: async (page: string) => (await contentsOf(page)?.capturePage())?.toDataURL(),
    async through(proxy: string) { through = { httpProxyUrl: proxy }; await applyBrowserSessionProxies(browserSessionRegistry.listProfiles()); },
    /** All are closed, and what was kept of them is gone: who was signed in where, and where they were. Others can be opened after that. */
    async clear() {
      await closeAll();
      for (const { partition } of browserSessionRegistry.listProfiles()) { const kept = session.fromPartition(partition); await Promise.all([kept.clearData(), kept.clearAuthCache()]); }
      mkdirSync(folder, { recursive: true });
      tell();
    },
    /** The window is about to go. */
    async close() {
      clearTimeout(later);
      await closeAll();
      await its.destroyAllSessions();
    },
  };
}
export type Pages = Awaited<ReturnType<typeof openPages>>;
