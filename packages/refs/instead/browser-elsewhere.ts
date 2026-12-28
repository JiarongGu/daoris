// Stands in for the browser that Orca's own server looks for as it starts: an Orca that is installed here, which it would start, or a Chromium. Here the pages of the
// web are in the window. What an agent wants done with one is handed on to it, as long as a plugin wants them, and what came of that is given back.
import type * as theirs from '../../../refs/orca/src/main/orcad/browser-providers/orcad-browser-startup'
import { BrowserError } from '../../../refs/orca/src/main/browser/browser-error'
import type { RuntimeBrowserCommands } from '../../../refs/orca/src/main/runtime/browser/commands/browser-commands'
import { browserUnavailableError, setRuntimeBrowserCommandsFactory } from '../../../refs/orca/src/main/runtime/browser/installation/runtime-browser-commands-factory'
import { isAwake } from '../src/asleep'
import { PAGES, whoHasPages } from '../src/pages-elsewhere'

const isPlain = (one: unknown): one is Record<string, unknown> => typeof one === 'object' && one !== null && !Array.isArray(one)
/** Whoever asks can lose interest. That is told by itself, and all else is data. */
function signalIn(given: readonly unknown[]): AbortSignal | undefined {
  for (const one of given) {
    if (one instanceof AbortSignal) return one
    if (isPlain(one) && one.signal instanceof AbortSignal) return one.signal
  }
  return undefined
}

export const startOrcadBrowserProvider: typeof theirs.startOrcadBrowserProvider = () => {
  const isThere = () => isAwake(PAGES) && whoHasPages() !== undefined
  setRuntimeBrowserCommandsFactory((orca) => new Proxy({} as RuntimeBrowserCommands, {
    has: (_, method) => typeof method === 'string' && method !== 'then',
    get: (_, method) => typeof method !== 'string' || method === 'then' ? undefined : async (...given: unknown[]) => {
      if (!isThere()) throw browserUnavailableError()
      // A page that somebody looks at from another computer is drawn over and over. Here the person has it before them.
      if (given.some((one) => typeof one === 'function')) throw new BrowserError('browser_screencast_unavailable', 'A page is only to be seen in the window here.')
      const signal = signalIn(given), plain = given.flatMap((one) => (one instanceof AbortSignal ? [] : isPlain(one) ? [{ ...one, signal: undefined }] : [one]))
      const [first] = plain
      // Only here is it known which workspace a folder is.
      if (isPlain(first) && typeof first.worktree === 'string' && first.worktree && first.worktree !== 'all') first.worktree = `id:${(await orca.resolveBrowserWorkspace(first.worktree)).id}`
      const answer = await whoHasPages()!.run({ method, given: plain }, signal)
      if ('wrong' in answer) throw new BrowserError(answer.wrong.code, answer.wrong.message, answer.wrong.data)
      return answer.got
    }
  }), { headless: true, isAvailable: isThere })
  return { ready: Promise.resolve(), stop: async () => {} }
}
