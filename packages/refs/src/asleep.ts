// What Orca has that sleeps until somebody here wants it, by name. The files of ../instead that stand at Orca's own switches ask here. Nobody else has to know
// which there are.
import { rm } from 'node:fs/promises'
import { beginPictures, pictures } from './pictures'
import { setTimeout as delay } from 'node:timers/promises'
import { connectorStateFolder } from '../../../refs/orca/src/main/bots/core/profile-state-root'

const awake = new Map<string, AbortController>(), reasons = new Map<string, string>(), listeners = new Map<string, Set<(on: boolean) => void>>(), keepers = new Map<string, () => Promise<void>>()

export const isAwake = (name: string): boolean => awake.has(name)
export const untilAsleep = (name: string): AbortSignal | undefined => awake.get(name)?.signal
export function onWoken(name: string, hear: (on: boolean) => void): () => void {
  const all = listeners.get(name) ?? new Set()
  listeners.set(name, all.add(hear))
  return () => void all.delete(hear)
}
/** What an agent is told that reaches for it while it sleeps. */
export const whyAsleep = (name: string): string => reasons.get(name) ?? 'The person has not opened this in Daoris.'
/** Has it run from now on, or stop. `why` is what whoever reaches for it is told then. */
export function wake(name: string, on: boolean, why?: string): void {
  if (why !== undefined) reasons.set(name, why)
  if (awake.has(name) === on) return
  if (on) {
    beginPictures(name)
    awake.set(name, new AbortController())
  } else {
    const closing = awake.get(name)
    awake.delete(name)
    closing?.abort()
  }
  for (const hear of listeners.get(name) ?? []) hear(on)
}
/** What it kept is not in a folder of a connector's, and goes in a way of its own. */
export const keptElsewhere = (name: string, forget: () => Promise<void>): void => void keepers.set(name, forget)
const gone = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }
/** Takes away what it kept, keys and all, once it sleeps. It writes the last of that just as it is told to stop. What nobody in Orca has a switch for keeps nothing
 *  here: the name says which folder goes. */
export async function forgetKept(name: string): Promise<void> {
  const forget = keepers.get(name), folder = pictures(name)
  try {
    if (forget) await forget()
    else if (listeners.get(name)?.size) {
      await delay(300)
      if (!awake.has(name)) await rm(connectorStateFolder(name), gone)
    }
  } finally {
    if (folder && !awake.has(name)) await rm(folder, gone)
  }
}

/** Something that was woken is at work on something of the person's just now: on what, by its name for the person, and out of which conversation. */
export type Use = { name: string; on: string; session: string | undefined }
let hears: (use: Use) => void = () => {}
export const onUse = (hear: typeof hears): void => { hears = hear }
export const isUsed = (use: Use): void => hears(use)
