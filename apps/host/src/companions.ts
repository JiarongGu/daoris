// The companions, whom Orca calls bots, and what they remember. Who they are, what they say and when they tidy up is Orca's. The page they have with
// them is Orca's too, and every change of it is told here, to be kept in full.
import { openMemories, type Fact } from '@daoris/character'
import { botHomeFolder, parseBotMemoryFacts, setMemoryHears, setNight, type Bot, type MemoryAuthor } from '@daoris/refs/orca'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Orca } from './orca.ts'

/** Whose doing a change of the page was, as it is kept with it. */
const BY: Record<MemoryAuthor['kind'], string> = { chat: 'they themselves', kept: 'they themselves', bot: 'they themselves', owner: 'the person', undo: 'taken back', 'tidy-up': 'a night' }
const factsIn = (lines: readonly { line: string }[]): Fact[] => lines.flatMap(({ line }) => parseBotMemoryFacts(line)).map(({ text, date }) => ({ text, date }))

/** Before Orca is started: a night can be due right away, and it is told of what is remembered before it goes over it. */
export function openCompanions({ file, orca }: { file: string; orca(): Orca }) {
  const memories = openMemories(file)
  const failed = (error: unknown) => console.error('what a companion remembers was not kept', error)
  const bots = (): Bot[] => orca().runtime.parts.bots.bots.list()
  const pageOf = async (folder: string): Promise<Fact[]> => parseBotMemoryFacts(await readFile(join(folder, 'MEMORY.md'), 'utf8').catch(() => '')).map(({ text, date }) => ({ text, date }))

  setMemoryHears((bot, by, { added, removed }) => {
    // A night says itself what it does with each, and that something only left the page.
    if (by.kind !== 'tidy-up') memories.changed(bot, { added: factsIn(added), removed: factsIn(removed), by: BY[by.kind] }).catch(failed)
  })
  const today = () => new Date().toLocaleDateString('sv')
  setNight({
    async ask(folder, said, today) {
      const bot = bots().find((one) => botHomeFolder(one) === folder)
      if (!bot) throw new Error('a night was due for somebody who is not there')
      return memories.ask(bot.id, { page: await pageOf(folder), said, today })
    },
    take: (bot, reply) => memories.take(bot, reply, today())
  })

  return {
    /** What a companion remembers that matters to these words and is not on the page they have with them. */
    async brings(bot: Bot, words: string): Promise<string | undefined> {
      const found = words.trim() ? await memories.brings(bot.id, words, await pageOf(botHomeFolder(bot))).catch(failed) : undefined
      return found?.length ? `You also remember this, which is not in MEMORY.md:\n${found.map(({ text, date }) => `- ${date ? `${date}: ` : ''}${text}`).join('\n')}` : undefined
    },
    /** All that somebody remembers and remembered. */
    remembers: async ({ companion }: { companion: string }) => ({ memories: await memories.history(companion) }),
    forget: (companion: string) => memories.forget(companion),
    close: () => memories.close()
  }
}
export type Companions = ReturnType<typeof openCompanions>
