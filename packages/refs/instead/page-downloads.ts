// Downloads on a server page only report their start and finish to stream viewers.
// Have Orca send all three desktop events to the window that shows the page. An agent is told the name of one alone, and would look for the file all over, or
// have it saved again to find out: here it is told where that goes.
import * as theirs from '../../../refs/orca/src/main/browser/guest-lifecycle/manager/downloads/browser-page-downloads'
import { pageViews } from './page-in-view'

export * from '../../../refs/orca/src/main/browser/guest-lifecycle/manager/downloads/browser-page-downloads'

export class BrowserPageDownloads extends theirs.BrowserPageDownloads {
  readonly #places: Map<string, string>
  constructor(host: ConstructorParameters<typeof theirs.BrowserPageDownloads>[0]) {
    const places = new Map<string, string>()
    super({
      ...host, rendererForPage: (page) => host.rendererForPage(page) ?? pageViews()?.renderer() ?? null,
      emitPageEvent: (page, event) => host.emitPageEvent(page, event.kind === 'download' ? { ...event, filename: places.get(event.filename) ?? event.filename } : event)
    })
    this.#places = places
  }
  /** No two that are being saved have one name. */
  override track(download: Parameters<theirs.BrowserPageDownloads['track']>[0]): void {
    if (download.savePath) this.#places.set(download.filename, download.savePath)
    super.track(download)
  }
}
