// Going back to before a turn: the conversation, and with it the files if the person wants. Orca saves the files before each
// turn and puts them back. What it does not do is say beforehand which ones that would change, theirs among them. So the
// workspace is saved once more as it is now, in the same way, and the two are compared.
//
// The conversation goes back first and the files after it, so that one can be left half way: Daoris was ended in the middle, or a file was held by another
// program. Orca writes that down, keeps the point the files were to go back to, and leaves it there, since the person may have gone on with them meanwhile.
// Here the person is told, and has it finished once they have seen what that would change, or has the files stay.
import {
  captureGitCheckpoint,
  checkpointScopeRefPrefix,
  listPopulatedSubmodules,
  rewindCheckpointStorage,
  runCheckpointGit,
  type Rewind
} from '@daoris/refs/orca'
import { relative } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { conversations, type Orca } from './orca.ts'

export type FileChange = { path: string; change: 'overwritten' | 'deleted' | 'brought back' }
const CHANGES: Record<string, FileChange['change']> = { A: 'brought back', D: 'deleted' }

export type Preview =
  | { canRestoreFiles: false; reason: string }
  /** `seen` stands for the files as they are now. Going back wants it, and is refused when they have changed since. */
  | { canRestoreFiles: true; files: FileChange[]; seen: string }

/** One whose files did not go back with the conversation. `itemId` is the one it went back to before, which is gone from there, and `at` when that was. */
export type Half = { sessionId: string; itemId: string; at: number; /** Some of them may have, and what was there before is kept. */ partly?: { folder: string; backupDir: string } }

/** Those that are being done now. */
const underWay = new Map<Promise<unknown>, string>()
function track<T>(sessionId: string, work: Promise<T>): Promise<T> {
  underWay.set(work, sessionId)
  const done = () => void underWay.delete(work)
  work.then(done, done)
  return work
}
/** So long one is waited for as the host closes. The rest of closing wants its time as well. */
const FINISHING = 8_000
/** Once none is under way any more: closed in the middle of one, the host would leave it half way. */
export const allBack = async (): Promise<void> => {
  const over = new AbortController()
  await Promise.race([Promise.allSettled(underWay.keys()), delay(FINISHING, undefined, { signal: over.signal }).catch(() => {})])
  over.abort()
}

/** What Orca has written down of the one that was left half way in that conversation. */
function leftIn(sessionId: string): Rewind | undefined {
  const { rewind } = conversations().deps.store.getRecord(sessionId) ?? {}
  return rewind?.phase === 'completed' && rewind.restoreFiles && rewind.filesRestored === false ? rewind : undefined
}

/** Ended in the middle of it, how far that came is found out by Orca as it opens the conversation. */
async function settle(sessionId: string): Promise<void> {
  const host = conversations(), phase = host.deps.store.getRecord(sessionId)?.rewind?.phase
  if ((phase === 'prepared' || phase === 'provider-succeeded') && ![...underWay.values()].includes(sessionId)) await host.conversation(sessionId).catch((error) => console.error('a conversation that was going back could not be opened', error))
}
/** Whether it did go back to before those words, for whoever asked for that and never heard. */
export async function wentBack({ sessionId, itemId }: { sessionId: string; itemId: string }): Promise<boolean> {
  await Promise.allSettled([...underWay].flatMap(([work, session]) => (session === sessionId ? work : [])))
  await settle(sessionId)
  const { rewind } = conversations().deps.store.getRecord(sessionId) ?? {}
  return rewind?.itemId === itemId && rewind.phase === 'completed'
}

/** All that were left half way. */
export async function halves(): Promise<Half[]> {
  const host = conversations()
  const found: Half[] = []
  for (const { sessionId } of host.deps.store.listConversations()) {
    await settle(sessionId)
    const left = leftIn(sessionId)
    if (left) found.push({ sessionId, itemId: left.itemId, at: host.deps.store.getRecord(sessionId)!.updatedAt, ...(left.filesPartlyRestored && { partly: left.filesPartlyRestored }) })
  }
  return found
}

/** What putting back the files from before the turn that `itemId` opened would change. */
export async function previewRewind({ sessionId, itemId }: { sessionId: string; itemId: string }): Promise<Preview> {
  const host = conversations(), left = leftIn(sessionId)
  // Orca writes down the last one alone. What the files were before the one that is half way is kept until the person has said what is to become of it.
  if (left && left.itemId !== itemId) return { canRestoreFiles: false, reason: 'half-way' }
  const available = await host.checkRewindCheckpoint(sessionId, itemId)
  if (!available.canRestoreFiles) return available
  const point = await rewindCheckpointStorage(host.deps.journalDatabase).read({ kind: 'lookup', sessionId, itemId })
  if (!point) return { canRestoreFiles: false, reason: 'no-checkpoint' }
  const { cwd, wslDistro, checkpointRef } = point
  // Among the conversation's own points, so that it goes when they do. Where some may have gone back already, what they were before that stays under the first.
  const now = `${checkpointScopeRefPrefix(sessionId)}${left ? 'half' : 'now'}`
  await captureGitCheckpoint({ cwd, wslDistro }, now)

  const files: FileChange[] = []
  const seen: string[] = []
  for (const repository of [cwd, ...(await listPopulatedSubmodules({ cwd, wslDistro }))]) {
    const git = async (...args: string[]) => (await runCheckpointGit({ cwd: repository, wslDistro }, args)).stdout
    seen.push((await git('rev-parse', `${now}^{tree}`)).trim())
    // The workspace may be a folder inside a repository. Orca puts back only what is in it.
    const told = (await git('diff-tree', '-r', '--relative', '--no-renames', '--name-status', '-z', now, checkpointRef)).split('\0')
    const inside = relative(cwd, repository).replaceAll('\\', '/')
    for (let at = 0; at + 1 < told.length; at += 2) {
      files.push({ path: inside ? `${inside}/${told[at + 1]}` : told[at + 1]!, change: CHANGES[told[at]!] ?? 'overwritten' })
    }
  }
  return { canRestoreFiles: true, files, seen: seen.join() }
}
/** The files are as they were when the person was shown which of them would change. Orca puts them back a moment later and looks at nothing then: what is saved in
 *  between is replaced, as it is wherever Orca goes back by itself. */
async function areAsSeen(which: { sessionId: string; itemId: string }, seen: string | undefined): Promise<void> {
  const now = await previewRewind(which)
  if (!now.canRestoreFiles) throw new Error(`the files cannot be put back: agent_session_rewind:${now.reason}`)
  if (now.seen !== seen) throw new Error('the files are not as they were when it was shown which of them would change')
}

/** `seen` is what the preview gave, where the files are to go back too. */
export const rewind = (orca: Orca, { sessionId, itemId, restoreFiles = false, seen }: { sessionId: string; itemId: string; restoreFiles?: boolean; seen?: string }): Promise<{ filesRestored?: boolean }> => track(sessionId, (async () => {
  if (leftIn(sessionId)) throw new Error('agent_session_rewind:half-way')
  if (restoreFiles) await areAsSeen({ sessionId, itemId }, seen)
  const { epoch: expectedEpoch } = (await conversations().history({ sessionId, direction: 'tail', limit: 1 })).page
  return orca.act('agentSession.rewind', sessionId, { itemId, expectedEpoch, restoreFiles })
})())

/** Has one that was left half way done with: the files go back as well, or with `stay` they are left as they are. Orca puts them back as it does the first
 *  time, and what came of it is written where it has that. */
export const finishRewind = ({ sessionId, seen, stay = false }: { sessionId: string; seen?: string; stay?: boolean }): Promise<void> => track(sessionId, (async () => {
  const host = conversations(), { store, rewindCheckpoints: points } = host.deps, left = leftIn(sessionId)
  // It was done with elsewhere meanwhile.
  if (!left) return
  const { itemId, providerItemId, operationId } = left
  const write = (came: Partial<Rewind>) => store.updateRecord(sessionId, { kind: 'rewind', fence: store.getRecord(sessionId)!.lease.runtimeFence, rewind: { ...left, ...came } })
  if (stay) await write({ restoreFiles: false })
  else {
    // Orca looks whether others are at work in the folder, and takes it that whoever goes back is not.
    if (host.readStatusSummary(sessionId)?.status === 'working') throw new Error('agent_session_rewind:busy')
    await areAsSeen({ sessionId, itemId }, seen)
    const came = await points.restoreForRewind(sessionId, itemId, operationId)
    if (!came.ok) {
      if (came.partlyRestored) await write({ filesRollbackIncomplete: true, filesPartlyRestored: came.partlyRestored })
      throw new Error(`agent_session_rewind:${came.reason}`)
    }
    await write({ filesRestored: true })
  }
  await points.pruneAfterRewind(sessionId, [itemId, ...(providerItemId ? [providerItemId] : [])])
})())
