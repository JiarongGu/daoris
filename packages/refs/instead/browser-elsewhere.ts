// Stands in for the browser that Orca's own server looks for as it starts: an Orca that is installed here, which it would start, or a Chromium. Here the pages of the
// web are in the window. What an agent wants done with one is handed on to it, as long as a plugin wants them, and what came of that is given back.
import type * as theirs from '../../../refs/orca/src/main/orcad/browser-providers/orcad-browser-startup'
import { BrowserError } from '../../../refs/orca/src/main/browser/browser-error'
import type { RuntimeBrowserCommands } from '../../../refs/orca/src/main/runtime/browser/commands/browser-commands'
import { browserUnavailableError, setRuntimeBrowserCommandsFactory } from '../../../refs/orca/src/main/runtime/browser/installation/runtime-browser-commands-factory'
import { getActiveRpcAgentSessionId } from '../../../refs/orca/src/main/runtime/rpc/callers/active-call'
import { isAwake, untilAsleep, whyAsleep } from '../src/asleep'
import { PAGES, whoHasPages, type PageAsked } from '../src/pages-elsewhere'

const isPlain = (one: unknown): one is Record<string, unknown> => typeof one === 'object' && one !== null && !Array.isArray(one)

export const startOrcadBrowserProvider: typeof theirs.startOrcadBrowserProvider = () => {
  const isThere = () => isAwake(PAGES) && whoHasPages() !== undefined
  setRuntimeBrowserCommandsFactory((orca) => new Proxy({} as RuntimeBrowserCommands, {
    has: (_, method) => typeof method === 'string' && method !== 'then',
    get: (_, method) => typeof method !== 'string' || method === 'then' ? undefined : async (...given: unknown[]) => {
      const closing = untilAsleep(PAGES), pages = whoHasPages()
      // Orca's own words for it have an agent tell the person that this computer cannot open a page.
      if (!closing) throw new BrowserError(browserUnavailableError().code, whyAsleep(PAGES))
      if (!pages) throw browserUnavailableError()
      // A page that somebody looks at from another computer is drawn over and over. Here the person has it before them.
      if (given.some((one) => typeof one === 'function')) throw new BrowserError('browser_screencast_unavailable', 'A page is only to be seen in the window here.')
      // JSON cannot carry a signal. Keep its exact place in Orca's argument list.
      const asked: PageAsked = { method, given, session: getActiveRpcAgentSessionId() }
      let signal = closing
      for (const [at, one] of given.entries()) {
        const stop = one instanceof AbortSignal ? one : isPlain(one) ? one.signal : undefined
        if (!(stop instanceof AbortSignal)) continue
        asked.signal = { at, nested: !(one instanceof AbortSignal) }
        signal = AbortSignal.any([closing, stop])
        given[at] = isPlain(one) && asked.signal.nested ? { ...one, signal: undefined } : null
        break
      }
      const [first] = given
      // Only here is it known which workspace a folder is.
      if (isPlain(first) && typeof first.worktree === 'string' && first.worktree && first.worktree !== 'all') given[0] = { ...first, worktree: `id:${(await orca.resolveBrowserWorkspace(first.worktree)).id}` }
      signal.throwIfAborted()
      const answer = await pages.run(asked, signal)
      if ('wrong' in answer) throw new BrowserError(answer.wrong.code, answer.wrong.message, answer.wrong.data)
      return answer.got
    }
  }), { headless: true, isAvailable: isThere })
  return { ready: Promise.resolve(), stop: async () => {} }
}
