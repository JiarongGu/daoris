// Going back to before a turn: the conversation, and with it the files if the person wants. Orca saves the files before each
// turn and puts them back. What it does not do is say beforehand which ones that would change, theirs among them. So the
// workspace is saved once more as it is now, in the same way, and the two are compared.
//
// The conversation goes back first and the files after it, and those can stay behind: one is held by another program, say. Orca answers so, and goes no further.
import {
  captureGitCheckpoint,
  checkpointScopeRefPrefix,
  listPopulatedSubmodules,
  rewindCheckpointStorage,
  runCheckpointGit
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

/** What came of it, where the files were to go back too. With `filesPartlyRestored` some of them may have, and what was there before is in that folder. */
export type Back = { filesRestored?: boolean; filesPartlyRestored?: { folder: string; backupDir: string } }

/** Those that are being done now. */
const underWay = new Set<Promise<unknown>>()
/** So long one is waited for as the host closes. The rest of closing wants its time as well. */
const FINISHING = 8_000
/** Once none is under way any more: closed in the middle of one, the files would stay behind. */
export const allBack = async (): Promise<void> => {
  const over = new AbortController()
  await Promise.race([Promise.allSettled(underWay), delay(FINISHING, undefined, { signal: over.signal }).catch(() => {})])
  over.abort()
}

/** What putting back the files from before the turn that `itemId` opened would change. */
export async function previewRewind({ sessionId, itemId }: { sessionId: string; itemId: string }): Promise<Preview> {
  const host = conversations()
  const available = await host.checkRewindCheckpoint(sessionId, itemId)
  if (!available.canRestoreFiles) return available
  const point = await rewindCheckpointStorage(host.deps.journalDatabase).read({ kind: 'lookup', sessionId, itemId })
  if (!point) return { canRestoreFiles: false, reason: 'no-checkpoint' }
  const { cwd, wslDistro, checkpointRef } = point
  // Among the conversation's own points, so that it goes when they do.
  const now = `${checkpointScopeRefPrefix(sessionId)}now`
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
export function rewind(orca: Orca, { sessionId, itemId, restoreFiles = false, seen }: { sessionId: string; itemId: string; restoreFiles?: boolean; seen?: string }): Promise<Back> {
  const work = (async () => {
    if (restoreFiles) await areAsSeen({ sessionId, itemId }, seen)
    const { epoch: expectedEpoch } = (await conversations().history({ sessionId, direction: 'tail', limit: 1 })).page
    return orca.act('agentSession.rewind', sessionId, { itemId, expectedEpoch, restoreFiles })
  })(), done = () => void underWay.delete(work)
  underWay.add(work)
  work.then(done, done)
  return work
}
