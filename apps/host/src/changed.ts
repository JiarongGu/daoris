// What has come into a folder or changed in it since a time, as its files say themselves, whoever did it and by whatever means. Orca knows that of
// repositories only.
import { runCheckpointGit } from '@daoris/refs/orca'
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

/** A folder can hold any number of files. So many are looked at, and of so many it is told. */
const LOOKED = 20_000
const TOLD = 200

export type Changed = { path: string; at: number }

/** What a companion's home has from the beginning, and is theirs to go by. All else there is something they made. */
const OF_HOME = ['SOUL.md', 'MEMORY.md', 'MEMORY.md.new', 'AGENTS.md', 'CLAUDE.md', 'bot.json', 'memory', 'skills']

/** Every file below, but for what programs keep there for themselves. A link is not followed: it can lead anywhere. */
async function filesIn(folder: string, but: readonly string[] = []): Promise<string[]> {
  const files: string[] = [], ahead = ['']
  for (let below = ahead.shift(); below !== undefined && files.length < LOOKED; below = ahead.shift()) {
    for (const one of await readdir(join(folder, below), { withFileTypes: true }).catch(() => [])) {
      if (one.name.startsWith('.') || one.name === 'node_modules') continue
      const path = below ? `${below}/${one.name}` : one.name
      if (but.includes(path)) continue
      if (one.isDirectory()) ahead.push(path)
      else if (one.isFile()) files.push(path)
    }
  }
  return files
}

/** The latest first. Of a repository `known` are the files that Git says are not as they were, or were committed since. */
export const madeAtHome = async (home: string, since: number): Promise<Changed[]> => changedIn(home, since, await filesIn(home, OF_HOME))

/** What was committed in a repository since then. It is as it is there, and Git says nothing more of it. */
export async function committedIn(folder: string, since: number): Promise<string[]> {
  const told = await runCheckpointGit({ cwd: folder }, ['log', `--since=${new Date(since).toISOString()}`, '--name-only', '--no-renames', '--format=', '-z', 'HEAD']).catch(() => undefined)
  return (told?.stdout ?? '').split('\0').map((path) => path.replace(/^\n+/, '')).filter(Boolean)
}

export async function changedIn(folder: string, since: number, known?: readonly string[]): Promise<Changed[]> {
  const files = known ?? (await filesIn(folder)), found: Changed[] = []
  for (let n = 0; n < files.length; n += 200) {
    await Promise.all(files.slice(n, n + 200).map(async (path) => {
      const file = await stat(join(folder, path)).catch(() => undefined)
      // A copy can have the time of what it was made from. When it came to be here is another.
      const at = file?.isFile() ? Math.max(file.mtimeMs, file.birthtimeMs) : 0
      if (at >= since) found.push({ path, at })
    }))
  }
  return found.sort((one, other) => other.at - one.at).slice(0, TOLD)
}
