// Who has the pages of the web, and what is asked of them. That is the window, which has a browser for it: see ../instead/browser-elsewhere.ts, which hands on to it
// what an agent wants done with a page.
import { keptElsewhere, onWoken } from './asleep'

/** By Orca's names. What was wrong is said as Orca says it, so that the agent can go by it. */
export type PageAsked = { method: string; given: unknown[]; session?: string; signal?: { at: number; nested: boolean }; id?: string }
export type PageAnswer = { got: unknown } | { wrong: { code: string; message: string; data?: unknown } }
export type PagesElsewhere = { enable(): void; run(asked: PageAsked, signal: AbortSignal): Promise<PageAnswer>; forget(): Promise<void> }

/** What they sleep under. */
export const PAGES = 'browser'
let pages: PagesElsewhere | undefined
export function handPagesOn(to: PagesElsewhere): void {
  pages = to
  onWoken(PAGES, (on) => { if (on) to.enable() })
  keptElsewhere(PAGES, to.forget)
}
export const whoHasPages = (): PagesElsewhere | undefined => pages
