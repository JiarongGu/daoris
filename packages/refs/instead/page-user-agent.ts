// Stands in for what a page's site is told it is seen with. Orca says so as its application starts, and refuses to say it later. Here nothing of its browser is
// loaded before somebody wants a page, and that is still ahead of the first session one is opened in, which is when Electron takes it over.
import { app } from 'electron'
import * as theirs from '../../../refs/orca/src/main/browser/identity/browser-process-user-agent'

export * from '../../../refs/orca/src/main/browser/identity/browser-process-user-agent'

let identity: theirs.BrowserProcessUserAgentIdentity | undefined
export const initializeBrowserProcessUserAgent: typeof theirs.initializeBrowserProcessUserAgent = (mode) => {
  const said = app.userAgentFallback, plain = theirs.cleanElectronUserAgent(said), [electron = ''] = / Electron\/\S+/.exec(said) ?? []
  // Google turns away whatever says that it is a browser it is not, so it is told of Electron, and not of the application's own name.
  const electronUserAgent = plain.replace(/Chrome\/\S+/, (chrome) => chrome + electron)
  app.userAgentFallback = mode === 'clean' ? plain : electronUserAgent
  return (identity = { mode, userAgent: app.userAgentFallback, electronUserAgent })
}
export const isBrowserProcessUserAgentInitialized = (): boolean => identity !== undefined
export const getBrowserProcessUserAgentIdentity: typeof theirs.getBrowserProcessUserAgentIdentity = () => identity ?? theirs.getBrowserProcessUserAgentIdentity()
