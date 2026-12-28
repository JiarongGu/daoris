// Stands in for how Orca reads what is to be committed, for an agent to put it into words. Orca reads what is staged, so a window that commits everything it
// shows would have to stage all of it only to ask, over whatever the person had picked out by hand. Here it is read as it is, and nothing is staged for it.
import type { GitRuntimeOptions } from '../../../refs/orca/src/main/git/command-runner/git-runtime-options'
import { MAX_STAGED_COMMIT_CONTEXT_BYTES as maxBuffer } from '../../../refs/orca/src/main/git/source-control/git-show-max-bytes'
import type * as theirs from '../../../refs/orca/src/main/git/source-control/mutations/staged-commit-context'
import { runCheckpointGit } from '../../../refs/orca/src/main/native-chat/checkpoints/git-checkpoint-env'
import { treeNow } from '../src/tree-now'

export * from '../../../refs/orca/src/main/git/source-control/mutations/staged-commit-context'

/** What git calls a folder with nothing in it, for a repository without a commit. */
const NOTHING = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'

export const getStagedCommitContext: typeof theirs.getStagedCommitContext = async (cwd, { wslDistro, signal, admissionTier }: GitRuntimeOptions = {}) => {
  const target = { cwd, wslDistro, signal, admissionTier }, git = async (args: string[]) => (await runCheckpointGit(target, args, { maxBuffer })).stdout
  const now = await treeNow(target), [before, branch] = await Promise.all([git(['rev-parse', '--verify', 'HEAD']).then((head) => head.trim(), () => NOTHING), git(['branch', '--show-current']).catch(() => '')])
  // A repository may hide a submodule's new commit from diff even though the tree records it.
  const between = (...how: string[]) => git(['-c', 'core.quotePath=false', 'diff', '--ignore-submodules=dirty', ...how, before, now])
  const stagedSummary = (await between('--name-status')).trim()
  if (!stagedSummary) return null
  // One that is too large goes by its files alone, as Orca has it.
  return { branch: branch.trim() || null, stagedSummary, stagedPatch: await between('--patch', '--minimal', '--no-color', '--no-ext-diff').catch(() => '') }
}
