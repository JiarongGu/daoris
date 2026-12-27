// Stands in for what Orca reads of a bot's home before a night. Whoever makes a night's question of it is told no more than that, and not whose it is.
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-home-reads'

export * from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-home-reads'

/** The name of what stands among the files and says in which folder they are. */
export const WHOSE = 'daoris:whose'
export const readTidyUpHome: typeof theirs.readTidyUpHome = async (reads, deps, folder) => {
  const read = await theirs.readTidyUpHome(reads, deps, folder)
  // What Orca tries out with some is for its own way of asking.
  return { ...read, pilot: false, files: [...read.files, { name: WHOSE, text: folder }] }
}
