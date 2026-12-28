// Stands in for the hidden window that Orca draws a page into where it has no window of its own: here a page is a view that ours puts beside the conversation, so
// that the person sees it and can take it over. All else of a page, from its sign-ins to how it is closed, is Orca's.
import { WebContentsView, type BrowserWindow } from 'electron'
import { join } from 'node:path'
import * as theirs from '../../../refs/orca/src/main/browser/backends/offscreen-page-window-lifecycle'
import { installBrowserJavaScriptDialogs } from '../../../refs/orca/src/main/browser/guest-lifecycle/prompts/browser-javascript-dialogs'
import { ORCA_BROWSER_GUEST_WEB_PREFERENCES } from '../../../refs/orca/src/shared/browser/guest-lifecycle/browser-guest-web-preferences'

export * from '../../../refs/orca/src/main/browser/backends/offscreen-page-window-lifecycle'

export type PageViews = {
  opened(view: WebContentsView): void
  closed(view: WebContentsView): void
  renderer(): Electron.WebContents | undefined
  prompt(guest: number): { browserPageId: string; renderer: Electron.WebContents } | undefined
  active(page: string, session: string | undefined): void
}
let views: PageViews | undefined
export const pageViews = () => views
export const setPageViews = (ours: PageViews | undefined): void => { views = ours }

export const createOffscreenPageWindow: typeof theirs.createOffscreenPageWindow = (partition) => {
  const view = new WebContentsView({
    webPreferences: {
      ...ORCA_BROWSER_GUEST_WEB_PREFERENCES, partition, preload: join(__dirname, 'browser-offscreen-page-preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: true,
      // Somebody works in it while the person looks elsewhere.
      backgroundThrottling: false
    }
  }), { webContents } = view
  // Ours asks the person, and the agent can answer as well.
  installBrowserJavaScriptDialogs(webContents, () => null)
  let isGone = false
  const gone = () => { if (!isGone) { isGone = true; views?.closed(view) } }
  webContents.once('destroyed', gone)
  views?.opened(view)
  // All that Orca has of such a window.
  return {
    webContents, isDestroyed: () => isGone || webContents.isDestroyed(),
    destroy() { gone(); if (!webContents.isDestroyed()) webContents.close() }
  } as unknown as BrowserWindow
}
