// The companions, whom Orca calls bots, and what they remember. Who they are, what they say and when they tidy up is Orca's. The page they have with
// them is Orca's too, and every change of it is told here, to be kept in full.
import type { Fact, Memories } from '@daoris/character'
import { botHomeFolder, isStarterSoul, parseBotMemoryFacts, setMemoryHears, setNight, type Bot, type MemoryAuthor, type PhoneApp } from '@daoris/refs/orca'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { workspaceOf, type Orca } from './orca.ts'
import type { openSettings } from './settings.ts'

/** What the person says of one. Null takes something away. `face` is a square picture on this computer. */
export type Said = { name?: string; nature?: string; maker?: string; model?: string | null; effort?: string | null; permissions?: string | null; face?: string }

/** Whose doing a change of the page was, as it is kept with it. */
const BY: Record<MemoryAuthor['kind'], string> = { chat: 'they themselves', kept: 'they themselves', bot: 'they themselves', owner: 'the person', undo: 'taken back', 'tidy-up': 'a night' }
const factsOf = (page: string): Fact[] => parseBotMemoryFacts(page).map(({ text, date, source: from }) => ({ text, date, from }))
const factsIn = (lines: readonly { line: string }[]): Fact[] => lines.flatMap(({ line }) => factsOf(line))
/** As Orca writes one, with whom it came from where that was not the person. */
const lineOf = ({ text, date, from }: Fact): string => `- ${date ? `${date} ` : ''}${text}${from ? ` · from: ${from.replace(/[·\s]+/g, ' ')}` : ''}`
const ownerOf = (companion: string) => `companion/${companion}` as const
/** Much of a page is left for what comes, where one is written for somebody who remembers more than fits. */
const PAGE = { lines: 60, characters: 6_000 }

/** Before Orca is started: a night can be due right away, and it is told of what is remembered before it goes over it. */
export function openCompanions({ memories, settings, orca }: { memories: Memories; settings: ReturnType<typeof openSettings>; orca(): Orca }) {
  const failed = (error: unknown) => console.error('what a companion remembers was not kept', error)
  const bots = (): Bot[] => orca().runtime.parts.bots.bots.list()
  const pageOf = async (folder: string): Promise<Fact[]> => factsOf(await readFile(join(folder, 'MEMORY.md'), 'utf8').catch(() => ''))

  /** What the person is putting right just now, by companion. The page only tells which line went and which came. */
  const corrects = new Map<string, { id: number; why?: string | undefined }>()
  setMemoryHears((bot, by, { added, removed }) => {
    // A night says itself what became of each, and that something only left the page.
    if (by.kind !== 'tidy-up') memories.changed(ownerOf(bot), { added: factsIn(added), removed: factsIn(removed), by: BY[by.kind], corrects: by.kind === 'owner' ? corrects.get(bot) : undefined }).catch(failed)
  })
  setNight({
    async ask(folder, { memory, chats: said, today, fresh }) {
      const bot = bots().find((one) => botHomeFolder(one) === folder)
      if (!bot) throw new Error('a night was due for somebody who is not there')
      return memories.ask(ownerOf(bot.id), { page: factsOf(memory), said, today, fresh })
    },
    async read(bot, reply, { memory, today, fresh, leaves }) {
      const page = factsOf(memory), { comes, gone, replaced, keep } = await memories.read(ownerOf(bot), reply, { page, today, fresh, leaves: leaves(page.length) })
      // All else on the page stays as it stands there, and what is new comes first.
      const lines = memory.split(/\r?\n/), said = new Map(parseBotMemoryFacts(memory).map(({ line, text }) => [line, text])), [first = lines.length] = said.keys()
      const stays = (from: number, to?: number) => lines.slice(from, to).filter((_, at) => !gone.has(said.get(from + at) ?? ''))
      return {
        page: [...stays(0, first), ...comes.map(lineOf), ...stays(first)].join('\n'), replaced: lines.filter((_, at) => replaced.has(said.get(at) ?? '')),
        keep: ({ added, removed }) => keep({ added: factsIn(added), removed: factsIn(removed) })
      }
    }
  })

  /** By conversation, the application it came from, and whether others are there. */
  async function phoneChatsOf({ folderWorkspaceId, telegramBots, larkApps }: Bot): Promise<Record<string, { app: PhoneApp; isGroup: boolean }>> {
    if (!telegramBots?.length && !larkApps?.length) return {}
    const { folderWorkspace } = await orca().call('folderWorkspace.show', { folderWorkspaceId }), links = (folderWorkspace?.externalConversations ?? []) as { source: string; sessionId: string; externalId: string; place?: { kind: string } }[]
    return Object.fromEntries(links.flatMap(({ source, sessionId, place }) => (source === 'telegram' || source === 'lark' ? [[sessionId, { app: source, isGroup: !!place && place.kind !== 'direct_message' }] as const] : [])))
  }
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
  /** One that still holds, and whether it is on the page. */
  async function holding(companion: string, id: number): Promise<{ text: string; isOnPage: boolean }> {
    const { text } = (await memories.history(ownerOf(companion))).find((one) => one.id === id && one.until === undefined) ?? {}
    if (text === undefined) throw new Error('that does not hold any more')
    return { text, isOnPage: (await pageOf(botHomeFolder(named(companion)))).some((one) => one.text === text) }
  }
  let welcoming = Promise.resolve()
  /** Looking around by themselves spends what the person pays for, so nobody does until the person wants it, and what tools the person added is there
   *  for all of them. Orca has both the other way round. It is said once of everybody, however they came to be here, and is the person's from then on.
   *  Whoever makes somebody new waits for it: their tools change by it, and Orca starts whoever is in a conversation already once more for that. */
  const welcome = () => (welcoming = welcoming.then(async () => {
    for (const { id, lookAround } of bots()) {
      if (settings.now.welcomed.includes(id)) continue
      if (!lookAround) await orca().call('bots.update', { botId: id, updates: { lookAround: { on: false } } })
      await orca().call('bots.tools.setHostMcpServers', { botId: id, enabled: true })
      settings.change({ welcomed: [...settings.now.welcomed, id] })
    }
  }).catch((error) => console.error('somebody new was not given what everybody begins with', error)))
  const launchOf = (model: string | null | undefined, effort: string | null | undefined) => (model || effort ? { ...(model ? { model } : {}), ...(effort ? { options: { effort } } : {}) } : null)

  return {
    /** Sees to all there are, and to whoever comes, also one that another of them proposed. Gives back how to stop. */
    async welcome(): Promise<() => void> {
      await welcome()
      return orca().follow('runtime.clientEvents.subscribe', {}, ({ type, kinds }) => { if (type === 'botsChanged' && (!kinds || kinds.includes('bot'))) void welcome() })
    },
    /** Settles once whoever is there has been given what everybody begins with. */
    welcomed: welcome,
    /** Everybody there is, as the person knows them. */
    list: () =>
      Promise.all(bots().map(async (bot) => {
        const soul = await readFile(soulOf(bot), 'utf8').catch(() => ''), { chats } = await orca().call('bots.chats', { botId: bot.id, all: true }), phoneChats = await phoneChatsOf(bot), { id, name, agent: maker, launch, permissionMode: permissions, avatar, lookAround, notifications } = bot
        return {
          /** Nothing is begun by them while they rest: they look around at nothing, tidy nothing up and keep no times. */
          rests: !!bot.paused, tools: !!bot.hostMcpServers, skills: bot.skillProjects ?? [], isQuiet: !!notifications && !Object.values(notifications).some(Boolean), lookAround, made: bot.acceptedOffers ?? [],
          id, name, maker, model: launch?.model, effort: launch?.options?.effort, permissions, nature: isStarterSoul(soul) ? '' : soul.replace(/^# .*\n+/, '').trim(),
          face: avatar?.startsWith('data:') || (avatar && isAbsolute(avatar)) ? avatar : undefined, workspace: workspaceOf(bot), folder: botHomeFolder(bot), chat: bot.chatSessionId ?? undefined,
          /** Those that somebody had with them. A night is none. */
          chats: (chats as { id: string }[]).map(({ id }) => id),
          /** Where they are to be spoken to from a phone, who else may do so there, and in which conversations somebody did. */
          telegram: bot.telegramBots ?? [], lark: bot.larkApps ?? [], guests: (bot.members ?? []).filter(({ source }) => source === 'telegram' || source === 'lark'), phoneChats
        }
      })),
    /** Without `nights` nobody goes over what they remember until the person has them do it. */
    async add({ name, maker, model, effort, permissions, nights = true, ...more }: Said & { name: string; nights?: boolean | undefined }) {
      const launch = launchOf(model, effort)
      // Without the last, Orca has them say hello by themselves right away.
      const { bot } = await orca().call('bots.create', { name, ...(maker ? { agent: maker } : {}), ...(launch ? { launch } : {}), ...(permissions ? { permissionMode: permissions } : {}), takingOver: true })
      if (!nights) await orca().call('bots.update', { botId: bot.id, updates: { tidyUp: { on: false } } })
      await welcome()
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
      return (words.trim() && (await memories.brings(ownerOf(bot.id), words, await pageOf(botHomeFolder(bot))).catch(failed))) || undefined
    },
    /** All that somebody remembers and remembered. */
    remembers: async ({ companion }: { companion: string }) => {
      const page = new Set((await pageOf(botHomeFolder(named(companion)))).map(({ text }) => text))
      return { memories: (await memories.history(ownerOf(companion))).map((one) => ({ ...one, isOnPage: one.until === undefined && page.has(one.text) })) }
    },
    /** The person has them remember something, on their page from then on, in place of what they name. */
    async keep({ companion, text, why, replaces: id }: { companion: string; text: string; why?: string; replaces?: number }): Promise<void> {
      const fact = id === undefined ? undefined : await holding(companion, id)
      if (id !== undefined) corrects.set(companion, { id, why })
      try {
        await orca().call('bots.memory.edit', { botId: companion, text, ...(fact?.isOnPage ? { fact: fact.text } : {}) })
      } finally {
        corrects.delete(companion)
      }
      // Nothing came to the page where the words stood there already, and then nothing has taken the place of the other yet.
      if (fact && fact.text !== text && (await memories.history(ownerOf(companion))).some((one) => one.id === id && one.until === undefined)) await memories.end(ownerOf(companion), id!, why || 'the person')
    },
    /** The person takes one back. It stays in what was. */
    async takeBack({ companion, id, why }: { companion: string; id: number; why?: string }): Promise<void> {
      const { text, isOnPage } = await holding(companion, id)
      if (why) await memories.end(ownerOf(companion), id, why)
      if (isOnPage) await orca().call('bots.memory.forget', { botId: companion, fact: text })
      await memories.end(ownerOf(companion), id, 'the person')
    },
    /** Writes the page of somebody who remembers things and has none yet: what is always told first, and then the latest, as much as leaves room. */
    async writePage(companion: string): Promise<void> {
      const file = join(botHomeFolder(named(companion)), 'MEMORY.md'), page = await readFile(file, 'utf8').catch(() => '# Memory\n')
      if (factsOf(page).length) return
      const held = (await memories.history(ownerOf(companion))).filter(({ until }) => until === undefined).toReversed().sort((one, other) => Number(other.always) - Number(one.always))
      let room = PAGE.characters
      const lines = held.slice(0, PAGE.lines).map(({ text, date, from }) => lineOf({ text: text.replace(/\s*\n\s*/g, ' '), date, from })).filter((line) => (room -= line.length) >= 0)
      await writeFile(`${file}.new`, `${page.trimEnd()}\n\n${lines.join('\n')}\n`)
      await rename(`${file}.new`, file)
    },
    forget: (companion: string) => memories.forget(ownerOf(companion)),
    /** Where they work from, for what they make where no project is chosen. */
    homeOf: (companion: string) => botHomeFolder(named(companion))
  }
}
export type Companions = ReturnType<typeof openCompanions>
