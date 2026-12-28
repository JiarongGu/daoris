/*!
 * Orca, https://github.com/stablyai/orca
 * Copyright (c) 2026 Lovecast Inc.
 * MIT License, in full in refs/orca/LICENSE, and in licenses/orca.txt of every build.
 * Used by reference at the commit pinned in refs/: nothing of it is copied or changed.
 */

// Orca's browser, for Electron's main process alone. It is bundled by itself, with `buildPages` of ../tools/build.ts, and loaded only once somebody wants a page.

/** Where its code finds the application it runs in, and that application. */
export { setAppEnvironment } from '../../../refs/orca/src/shared/app-lifecycle/app-environment'
export { ElectronAppEnvironment } from '../../../refs/orca/src/main/host/electron-app-environment'
/** The pages there are, what they may do, and what is kept of them on the disk. */
export { browserManager } from '../../../refs/orca/src/main/browser/guest-lifecycle/manager/browser-manager'
export { browserSessionRegistry } from '../../../refs/orca/src/main/browser/sessions/profiles/browser-session-registry'
export { initializeBrowserSessionsForApp } from '../../../refs/orca/src/main/browser/sessions/browser-session-startup'
export { retireDeletedBrowserSessionProfile } from '../../../refs/orca/src/main/browser/sessions/profiles/browser-session-profile-retirement'
export { forgetBrowserProfileOwnedStores } from '../../../refs/orca/src/main/browser/sessions/profiles/browser-profile-owned-stores'
export { pendingSnapshotRemovals } from '../../../refs/orca/src/main/browser/cookies/session-restore/browser-session-cookie-tracker'
export { ELECTRON_EMITTER_MAX_LISTENERS_PER_EVENT } from '../../../refs/orca/src/main/window/electron-emitter-listener-budget'
/** What a site is told it is seen with. Ours stands in for the second: see ../instead/page-user-agent.ts. */
export { initializeBrowserIdentityModeStore, isBrowserIdentityModeStoreInitialized } from '../../../refs/orca/src/main/browser/identity/mode/browser-identity-mode-store'
export { initializeBrowserProcessUserAgent } from '../instead/page-user-agent'
/** Opens and closes pages where Orca itself has no window. Ours has them in the window: see ../instead/page-in-view.ts. */
export { OffscreenBrowserBackend } from '../../../refs/orca/src/main/browser/backends/offscreen-browser-backend'
export { setPageViews } from '../instead/page-in-view'
/** What an agent does with a page, and the program it is done through. */
export { AgentBrowserBridge } from '../../../refs/orca/src/main/browser/agent-browser/agent-browser-bridge'
export { RuntimeBrowserCommands } from '../../../refs/orca/src/main/runtime/browser/commands/browser-commands'
/** As whom they are given: an agent, which is held to more than the person is. */
export { runWithActiveRpcCaller } from '../../../refs/orca/src/main/runtime/rpc/callers/active-call'
export { LOCAL_CLI_RPC_CALLER } from '../../../refs/orca/src/main/runtime/rpc/callers/rpc-caller-identity'
/** What such commands ask for where pages can be on other computers. Here there are none. */
export { BrowserHostLeaseRegistry } from '../../../refs/orca/src/main/runtime/browser-host/leases/browser-host-lease-registry'
export { BrowserHostRequestRegistry } from '../../../refs/orca/src/main/runtime/browser-host/leases/browser-host-request-registry'
export { RuntimeBrowserPageRegistry } from '../../../refs/orca/src/main/runtime/browser/client-pages/runtime-browser-page-registry'
/** The same questions and authentication handlers as in a desktop browser pane. */
export { respondToBrowserPagePrompt } from '../../../refs/orca/src/main/browser/guest-lifecycle/prompts/browser-page-prompts'
export { handleBrowserGuestLogin } from '../../../refs/orca/src/main/browser/guest-lifecycle/prompts/browser-http-auth-prompt'
export { handleElectronProxyLogin } from '../../../refs/orca/src/main/network/electron-proxy-credentials'
/** An address as somebody writes it. */
export { isEligibleLocalCertificateHost, normalizeBrowserNavigationUrl } from '../../../refs/orca/src/shared/browser/navigation/browser-url'
/** What was wrong, by Orca's name for it. */
export { BrowserError } from '../../../refs/orca/src/main/browser/browser-error'
/** Through which proxy a page is reached, and that another is to hold from now on. */
export { applyBrowserSessionProxies } from '../../../refs/orca/src/main/browser/sessions/proxy/browser-session-proxy'
export { setNetworkProxySettingsSource } from '../../../refs/orca/src/main/browser/network/execution-routes/browser-network-proxy-settings-source'
