// The companions, whom Orca calls bots, and what they remember. Who they are, what they say and when they tidy up is Orca's. The page they have with
// them is Orca's too, and every change of it is told here, to be kept in full.
import { openMemories, type Fact } from '@daoris/character'
import { botHomeFolder, isStarterSoul, parseBotMemoryFacts, setMemoryHears, setNight, type Bot, type MemoryAuthor } from '@daoris/refs/orca'
import { readFile, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { workspaceOf } from './arranging.ts'
import type { Orca } from './orca.ts'

/** What the person says of one. Null takes something away. `face` is a square picture on this computer. */
export type Said = { name?: string; nature?: string; maker?: string; model?: string | null; effort?: string | null; permissions?: string | null; face?: string }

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

  const soulOf = (bot: Bot) => join(botHomeFolder(bot), 'SOUL.md')
  const named = (id: string): Bot => {
    const bot = bots().find((one) => one.id === id)
    if (!bot) throw new Error('that companion is not there any more')
    return bot
  }
  /** What Orca has no name for: who they are is in a file of theirs, which they can change themselves, and a picture goes in by itself. */
  async function shape(bot: Bot, { name = bot.name, nature, face }: Said): Promise<void> {
    if (nature !== undefined) await writeFile(soulOf(bot), `# ${name}\n\n${nature.trim()}\n`)
    if (face) await orca().call('bots.avatar.upload', { botId: bot.id, png: (await readFile(face)).toString('base64') })
  }
  const launchOf = (model: string | null | undefined, effort: string | null | undefined) => (model || effort ? { ...(model ? { model } : {}), ...(effort ? { options: { effort } } : {}) } : null)

  return {
    /** Everybody there is, as the person knows them. */
    list: () =>
      Promise.all(bots().map(async (bot) => {
        const soul = await readFile(soulOf(bot), 'utf8').catch(() => ''), { chats } = await orca().call('bots.chats', { botId: bot.id, all: true }), { id, name, agent: maker, launch, permissionMode: permissions, avatar } = bot
        return {
          id, name, maker, model: launch?.model, effort: launch?.options?.effort, permissions, nature: isStarterSoul(soul) ? '' : soul.replace(/^# .*\n+/, '').trim(),
          face: avatar?.startsWith('data:') || (avatar && isAbsolute(avatar)) ? avatar : undefined, workspace: workspaceOf(bot), folder: botHomeFolder(bot), chat: bot.chatSessionId ?? undefined,
          /** Those that somebody had with them. A night is none. */
          chats: (chats as { id: string }[]).map(({ id }) => id)
        }
      })),
    async add({ name, maker, model, effort, permissions, ...more }: Said & { name: string }) {
      const launch = launchOf(model, effort)
      // Without the last, Orca has them say hello by themselves right away.
      const { bot } = await orca().call('bots.create', { name, ...(maker ? { agent: maker } : {}), ...(launch ? { launch } : {}), ...(permissions ? { permissionMode: permissions } : {}), takingOver: true })
      await shape(bot, more)
      return { id: bot.id as string }
    },
    async change({ id, ...said }: Said & { id: string }): Promise<void> {
      const { name, maker, model, effort, permissions } = said, bot = named(id), isOther = maker !== undefined && maker !== bot.agent
      const launch = model === undefined && effort === undefined && !isOther ? undefined : launchOf(model === undefined && !isOther ? bot.launch?.model : model, effort === undefined && !isOther ? bot.launch?.options?.effort : effort)
      const updates = { ...(name === undefined ? {} : { name }), ...(isOther ? { agent: maker } : {}), ...(launch === undefined ? {} : { launch }), ...(permissions === undefined ? {} : { permissionMode: permissions }) }
      if (Object.keys(updates).length) await orca().call('bots.update', { botId: id, updates })
      await shape(named(id), said)
    },
    /** What a companion remembers that matters to these words and is not on the page they have with them. */
    async brings(bot: Bot, words: string): Promise<string | undefined> {
      const found = words.trim() ? await memories.brings(bot.id, words, await pageOf(botHomeFolder(bot))).catch(failed) : undefined
      return found?.length ? `You also remember this, which is not in MEMORY.md:\n${found.map(({ text, date }) => `- ${date ? `${date}: ` : ''}${text}`).join('\n')}` : undefined
    },
    /** All that somebody remembers and remembered. */
    remembers: async ({ companion }: { companion: string }) => {
      const page = new Set((await pageOf(botHomeFolder(named(companion)))).map(({ text }) => text))
      return { memories: (await memories.history(companion)).map((one) => ({ ...one, isOnPage: one.until === undefined && page.has(one.text) })) }
    },
    /** The person takes one back. It stays in what was. */
    async takeBack({ companion, id }: { companion: string; id: number }): Promise<void> {
      const { text } = (await memories.history(companion)).find((one) => one.id === id && one.until === undefined) ?? {}
      if (text === undefined) throw new Error('that does not hold any more')
      if ((await pageOf(botHomeFolder(named(companion)))).some((one) => one.text === text)) await orca().call('bots.memory.forget', { botId: companion, fact: text })
      await memories.end(companion, id, 'the person')
    },
    forget: (companion: string) => memories.forget(companion),
    /** By the number somebody had before Orca kept them: see ./before.ts. */
    rememberedBefore: (id: number) => memories.history(String(id)),
    close: () => memories.close()
  }
}
export type Companions = ReturnType<typeof openCompanions>
