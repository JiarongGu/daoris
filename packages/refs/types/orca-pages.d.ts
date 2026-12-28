// What Daoris relies on in ../src/orca-pages.ts, written by hand so a type check never reads refs/. What Electron gives is written as `object`: this package has no
// Electron, and whoever uses this has.
export declare class ElectronAppEnvironment {}
export declare function setAppEnvironment(environment: ElectronAppEnvironment): void

/** `pageId` is Orca's for a page, `worktreeId` the workspace it was opened from, and `webContentsId` Electron's for what shows it. */
export declare const browserManager: {
  getWebContentsIdByTabId(): ReadonlyMap<string, number>
  getGuestWebContentsId(pageId: string): number | null
  getTabIdForWebContentsId(webContentsId: number): string | null
  getOwningTabIdForGuestWebContentsId(webContentsId: number): string | null
  unregisterAll(): void
  downloads: { unfinishedIds(page: string): string[]; cancel(id: string, reason: string): void }
  getWorktreeIdForTab(pageId: string): string | undefined
  getBrowserPageLoadError(pageId: string): { code: number; description: string } | null
  /** Small windows that a page has opened and still has. */
  getPopupPages(): { browserPageId: string; webContentsId: number; openerBrowserPageId: string }[]
  setBrowserGuestStateChangedListener(hear: ((worktreeId: string) => void) | null): void
  /** What becomes of a link that wants a page of its own. */
  setOffscreenTabOpener(open: ((asked: { worktreeId: string; profileId: string | null; url: string; httpReferrer?: object }) => void) | null): void
  /** Whether an agent is at it, or was until a moment ago. */
  control: { isAgentUsingPage(pageId: string): boolean }
}
type Profile = { id: string; partition: string }
export declare const browserSessionRegistry: {
  listProfiles(): Profile[]
  profileIdForSession(session: object): string | null
  whenSessionInitializing(partition: string): Promise<void> | null
  initializeBrowserSessionsFromPersistedState(): Promise<boolean>
  configureForOrcaProfile(kept: { orcaProfileId: string; profileDirectory: string }): void
}
export declare function retireDeletedBrowserSessionProfile(profile: Profile, before?: undefined, pending?: Promise<void> | null): Promise<void>
export declare function forgetBrowserProfileOwnedStores(profile: string): boolean
export declare function pendingSnapshotRemovals(): Promise<void>[]
export declare const ELECTRON_EMITTER_MAX_LISTENERS_PER_EVENT: number
export declare function initializeBrowserSessionsForApp(kept: { orcaProfileId: string; profileDirectory: string; routeMaintenance: boolean }): Promise<void>
/** What a site is told it is seen with, as it was chosen in that folder, or as Orca has it. Said before the first page there is. */
export declare function initializeBrowserIdentityModeStore(folder: string): { appliedMode: 'clean' | 'native' }
export declare function isBrowserIdentityModeStoreInitialized(): boolean
export declare function initializeBrowserProcessUserAgent(mode: 'clean' | 'native'): void
/** The proxy the person has set. An empty one is the system's. */
export declare function setNetworkProxySettingsSource(source: (() => { httpProxyUrl?: string; httpProxyBypassRules?: string }) | null): void
/** Has another one hold for pages that are open. */
export declare function applyBrowserSessionProxies(profiles: { id: string; partition: string }[]): Promise<void>

export declare class AgentBrowserBridge {
  constructor(manager: typeof browserManager, options?: { onTabsChanged?: () => void })
  destroyAllSessions(): Promise<void>
  onTabChanged(guest: number, workspace?: string): void
}
export declare class OffscreenBrowserBackend {
  constructor(manager: typeof browserManager, options?: { getAgentBrowserBridge?: () => AgentBrowserBridge | null })
  createTab(page: { url: string; worktreeId?: string; profileId?: string; httpReferrer?: object }): Promise<{ browserPageId: string }>
  closeTab(pageId: string): Promise<void>
  destroyAll(): Promise<void>
}
/** Told of each view that a page is shown in, as it comes and goes: what stands in for Orca's hidden window. See ../instead/page-in-view.ts. */
export declare function setPageViews(views: {
  opened(view: any): void; closed(view: any): void
  renderer(): object | undefined
  prompt(guest: number): { browserPageId: string; renderer: object } | undefined
  active(page: string, session: string | undefined): void
} | undefined): void

export declare class BrowserHostLeaseRegistry { constructor(options: { authorityRuntimeId: string }) }
export declare class BrowserHostRequestRegistry {}
export declare class RuntimeBrowserPageRegistry {}
/** Everything an agent can do with a page, by the names Orca has for it. */
export declare class RuntimeBrowserCommands {
  constructor(host: {
    getRuntimeId(): string
    getAgentBrowserBridge(): AgentBrowserBridge | null
    getOffscreenBrowserBackend(): OffscreenBrowserBackend | null
    resolveWorkspaceSelector(selector: string): Promise<{ id: string }>
    resolveBrowserWorkspace(selector: string): Promise<{ id: string }>
    resolveBrowserNetworkExecutionHost(): { kind: 'local' }
    getBrowserHostLeaseRegistry(): BrowserHostLeaseRegistry
    getBrowserHostRequestRegistry(): BrowserHostRequestRegistry
    getRuntimeBrowserPageRegistry(): RuntimeBrowserPageRegistry
    notifyBrowserPageList(): void
    getAvailableAuthoritativeWindowId(): number | null
    getAuthoritativeWindowId(): number
  })
}
export type Caller = { kind: string }
export declare const LOCAL_CLI_RPC_CALLER: Caller
export declare function runWithActiveRpcCaller<T>(caller: Caller, run: () => T, session?: string): T

export declare function respondToBrowserPagePrompt(sender: object, response: { requestId: string; answer: unknown }): Promise<'answered' | 'failed' | 'rejected'>
export declare function handleBrowserGuestLogin(event: object, guest: object | null, details: object, auth: object, reply: (user?: string, pass?: string) => void): void
export declare function handleElectronProxyLogin(event: object, guest: object | null, details: object, auth: object, reply: (user?: string, pass?: string) => void, session: object): void
export declare function isEligibleLocalCertificateHost(host: string): boolean

/** Nothing for what is no address. */
export declare function normalizeBrowserNavigationUrl(written: string): string | null
export declare class BrowserError extends Error {
  constructor(code: string, message: string, data?: unknown)
  readonly code: string
  readonly data?: unknown
}
