// What Orca has that sleeps until somebody here wants it, by name. The files of ../instead that stand at Orca's own switches ask here. Nobody else has to know
// which there are.
import { rm } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { connectorStateFolder } from '../../../refs/orca/src/main/bots/core/profile-state-root'

const awake = new Set<string>(), listeners = new Map<string, Set<(on: boolean) => void>>()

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
/** Takes away what it kept, keys and all, once it sleeps. It writes the last of that just as it is told to stop. What nobody in Orca has a switch for keeps nothing
 *  here: the name says which folder goes. */
export async function forgetKept(name: string): Promise<void> {
  if (!listeners.get(name)?.size) return
  await delay(300)
  if (!awake.has(name)) await rm(connectorStateFolder(name), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
}
