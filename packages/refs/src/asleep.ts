// What Orca has that sleeps until somebody here wants it, by name. The files of ../instead that stand at Orca's own switches ask here. Nobody else has to know
// which there are.
import { readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { connectorStateFolder } from '../../../refs/orca/src/main/bots/core/profile-state-root'

const awake = new Set<string>(), listeners = new Map<string, Set<(on: boolean) => void>>(), keepers = new Map<string, () => Promise<void>>()

export const isAwake = (name: string): boolean => awake.has(name)
export function onWoken(name: string, hear: (on: boolean) => void): () => void {
  const all = listeners.get(name) ?? new Set()
  listeners.set(name, all.add(hear))
  return () => void all.delete(hear)
}
/** Has it run from now on, or stop. */
export function wake(name: string, on: boolean): void {
  if (awake.has(name) === on) return
  if (on) awake.add(name)
  else awake.delete(name)
  for (const hear of listeners.get(name) ?? []) hear(on)
}
/** What it kept is not in a folder of a connector's, and goes in a way of its own. */
export const keptElsewhere = (name: string, forget: () => Promise<void>): void => void keepers.set(name, forget)
const gone = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }
/** Takes away what it kept, keys and all, once it sleeps. It writes the last of that just as it is told to stop. What nobody in Orca has a switch for keeps nothing
 *  here: the name says which folder goes. */
export async function forgetKept(name: string): Promise<void> {
  const forget = keepers.get(name)
  if (forget) await forget()
  else if (listeners.get(name)?.size) {
    await delay(300)
    if (!awake.has(name)) await rm(connectorStateFolder(name), gone)
  }
  // Pictures that an agent took of a page or a program, which may show anything that is the person's. Orca has them stay for a day and more. The folder for what is
  // temporary is Daoris's own: see environment.ts of the host.
  if (!awake.has(name)) for (const one of await readdir(tmpdir())) if (one.startsWith(`orca-${name}`)) await rm(join(tmpdir(), one), gone)
}

/** Something that was woken is at work on something of the person's just now: on what, by its name for the person, and out of which conversation. */
export type Use = { name: string; on: string; session: string | undefined }
let hears: (use: Use) => void = () => {}
export const onUse = (hear: typeof hears): void => { hears = hear }
export const isUsed = (use: Use): void => hears(use)
