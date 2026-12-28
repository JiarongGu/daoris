// Who has the pages of the web, and what is asked of them. That is the window, which has a browser for it: see ../instead/browser-elsewhere.ts, which hands on to it
// what an agent wants done with a page.
import { keptElsewhere } from './asleep'

/** By Orca's names. What was wrong is said as Orca says it, so that the agent can go by it. */
export type PageAsked = { method: string; given: unknown[] }
export type PageAnswer = { got: unknown } | { wrong: { code: string; message: string; data?: unknown } }
export type PagesElsewhere = { run(asked: PageAsked, signal: AbortSignal | undefined): Promise<PageAnswer>; /** Closes all there are, and keeps nothing of them. */ forget(): Promise<void> }

/** What they sleep under. */
export const PAGES = 'browser'
let pages: PagesElsewhere | undefined
export function handPagesOn(to: PagesElsewhere): void {
  pages = to
  keptElsewhere(PAGES, to.forget)
}
export const whoHasPages = (): PagesElsewhere | undefined => pages
