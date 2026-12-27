// Committing and sending what the person has looked at, and nothing else. Orca commits whatever is staged by the time it is asked, and sends whichever branch
// is there then. So what they were shown has a name, and nothing is done once the folder does not go by it any more.
import { buildCheckpointEnv, runCheckpointGit, treeNow } from '@daoris/refs/orca'
import type { Orca } from './orca.ts'

/** A folder of a repository as it was when it was shown: all that is in it, and where its branch stood. */
export type Seen = { tree: string; branch?: string; head?: string }

export function openCommits(orca: Orca) {
  const at = (workspace: string) => ({ cwd: workspace.slice(workspace.indexOf('::') + 2) })
  const git = async (workspace: string, ...args: string[]) => (await runCheckpointGit(at(workspace), args, { env: buildCheckpointEnv() })).stdout.trim()
  const stands = async (workspace: string): Promise<Omit<Seen, 'tree'>> => { const { branch, head } = await orca.call('git.status', { worktree: `id:${workspace}` }); return { branch, head } }
  const isThere = async (workspace: string, { branch, head }: Seen) => { const now = await stands(workspace); return now.branch === branch && now.head === head }
  return {
    see: async ({ workspace }: { workspace: string }): Promise<Seen> => ({ ...(await stands(workspace)), tree: await treeNow(at(workspace)) }),
    /** Commits all of it. `moved` is that something was changed since, and `nobody` that git does not know who it is that commits. */
    async commit({ workspace, message, seen }: { workspace: string; message: string; seen: Seen }): Promise<'committed' | 'moved' | 'nobody'> {
      if (!(await isThere(workspace, seen)) || (await treeNow(at(workspace))) !== seen.tree) return 'moved'
      if (!(await git(workspace, 'var', 'GIT_AUTHOR_IDENT').then(() => true, () => false))) return 'nobody'
      const worktree = `id:${workspace}`
      await orca.call('git.bulkStage', { worktree, filePaths: [], scope: 'all' })
      // Somebody at work there can have written in between.
      if ((await git(workspace, 'write-tree')) !== seen.tree) return 'moved'
      const { success, error } = await orca.call('git.commit', { worktree, message })
      if (!success) throw new Error(error)
      return 'committed'
    },
    /** Sends the branch as it was shown. */
    async send({ workspace, publish, seen }: { workspace: string; /** Nobody else has this branch yet. */ publish?: boolean; seen: Seen }): Promise<'sent' | 'moved'> {
      if (!(await isThere(workspace, seen))) return 'moved'
      await orca.call('git.push', { worktree: `id:${workspace}`, ...(publish && { publish }) })
      return 'sent'
    },
    /** Who commits in this repository, for git asks for a name and an address. It is written down there alone. */
    async sign({ workspace, name, email }: { workspace: string; name: string; email: string }): Promise<void> {
      await git(workspace, 'config', 'user.name', name)
      await git(workspace, 'config', 'user.email', email)
    }
  }
}
