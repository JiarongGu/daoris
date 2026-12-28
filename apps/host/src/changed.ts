// What has come into a folder or changed in it since a time, as its files say themselves, whoever did it and by whatever means. Orca knows that of
// repositories only.
import { ownFile, runCheckpointGit } from '@daoris/refs/orca'
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

/** A folder can hold any number of files. So many are looked at, and of so many it is told. */
const LOOKED = 20_000
const TOLD = 200

export type Changed = { path: string; at: number }

/** Every file below, but for what programs keep there for themselves. A link is not followed: it can lead anywhere. */
async function filesIn(folder: string, but: (path: string) => boolean = () => false): Promise<string[]> {
  const files: string[] = [], ahead = ['']
  for (let below = ahead.shift(); below !== undefined && files.length < LOOKED; below = ahead.shift()) {
    for (const one of await readdir(join(folder, below), { withFileTypes: true }).catch(() => [])) {
      if (one.name.startsWith('.') || one.name === 'node_modules') continue
      const path = below ? `${below}/${one.name}` : one.name
      if (but(path)) continue
      if (one.isDirectory()) ahead.push(path)
      else if (one.isFile()) files.push(path)
    }
  }
  return files
}

/** What a companion made in their home, and not what is theirs to go by there. */
export const madeAtHome = async (home: string, since: number): Promise<Changed[]> => changedIn(home, since, await filesIn(home, (path) => ownFile(path) !== undefined))

/** What was committed in a repository since then. It is as it is there, and Git says nothing more of it. Several work in copies of one, and each takes over what others
 *  have made: of a copy it is only what was committed in it itself, which Git knows by its log of where that copy stood. */
export async function committedIn(folder: string, since: number, isCopy: boolean): Promise<string[]> {
  const told = await runCheckpointGit({ cwd: folder }, ['log', ...(isCopy ? ['--walk-reflogs', '--grep-reflog=^commit'] : []), `--since=${new Date(since).toISOString()}`, '--name-only', '--no-renames', '--format=', '-z', 'HEAD']).catch(() => undefined)
  return (told?.stdout ?? '').split('\0').map((path) => path.replace(/^\n+/, '')).filter(Boolean)
}

/** The latest first. Of a repository `known` are the files that Git says are not as they were, or were committed since. */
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
