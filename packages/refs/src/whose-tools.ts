// For which project a companion has the tools there are for everybody. A bot of Orca's belongs to one project or to none, and has the tools by that. A companion
// works in any, each conversation in its own, so it goes by what that conversation is about.
import { AsyncLocalStorage } from 'node:async_hooks'

const at = new AsyncLocalStorage<string>()
let projectOf: (sessionId: string) => string | undefined = () => undefined
export const setProjectOf = (how: typeof projectOf): void => void (projectOf = how)
/** Whatever is asked of the tools meanwhile is for this conversation. */
export function inTalk<T>(sessionId: string | undefined, act: () => T): T {
  const project = sessionId === undefined ? undefined : projectOf(sessionId)
  return project === undefined ? act() : at.run(project, act)
}
export const projectNow = (): string | undefined => at.getStore()

let folderOf: (sessionId: string) => string | undefined = () => undefined
/** The folder that a companion is at work in, where that is not their own. */
export const setFolderAtHand = (how: typeof folderOf): void => void (folderOf = how)
export const folderAtHand = (sessionId: string): string | undefined => folderOf(sessionId)
