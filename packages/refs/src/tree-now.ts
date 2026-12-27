// All that is in a folder of a repository, as a commit of everything would have it. It is put together in an index apart, so that whatever the person staged
// themselves stays as they left it.
import { randomUUID } from 'node:crypto'
import { copyFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { buildCheckpointEnv, runCheckpointGit, type CheckpointGitTarget } from '../../../refs/orca/src/main/native-chat/checkpoints/git-checkpoint-env'

/** The name git gives that. Two that are the same have the same in them. */
export async function treeNow(target: CheckpointGitTarget): Promise<string> {
  const index = join(tmpdir(), `index-${randomUUID()}`), env = buildCheckpointEnv({ GIT_INDEX_FILE: index })
  const { stdout: own } = await runCheckpointGit(target, ['rev-parse', '--git-path', 'index'])
  try {
    // With what git knows of the files already, only those that were changed are read. A new repository has no index yet.
    await copyFile(resolve(target.cwd, own.trim()), index).catch(() => {})
    await runCheckpointGit(target, ['add', '--all', '--', ':/'], { env })
    return (await runCheckpointGit(target, ['write-tree'], { env })).stdout.trim()
  } finally {
    await rm(index, { force: true })
  }
}
