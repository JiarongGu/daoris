// Downloads on a server page only report their start and finish to stream viewers.
// Have Orca send all three desktop events to the window that shows the page.
import * as theirs from '../../../refs/orca/src/main/browser/guest-lifecycle/manager/downloads/browser-page-downloads'
import { pageViews } from './page-in-view'

export * from '../../../refs/orca/src/main/browser/guest-lifecycle/manager/downloads/browser-page-downloads'

export class BrowserPageDownloads extends theirs.BrowserPageDownloads {
  constructor(host: ConstructorParameters<typeof theirs.BrowserPageDownloads>[0]) {
    super({ ...host, rendererForPage: (page) => host.rendererForPage(page) ?? pageViews()?.renderer() ?? null })
  }
}
