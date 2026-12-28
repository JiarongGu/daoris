// The companions, whom Orca calls bots, and what they remember. Who they are, what they say and when they tidy up is Orca's. The page they have with
// them is Orca's too, and every change of it is told here, to be kept in full. What was said in their conversations is Orca's book to keep, and theirs to
// remember: it is read there and told to their memory whenever that is needed next.
import { keepBefore, type Fact, type Is, type Known, type Memories, type Place, type Tool } from '@daoris/character'
import { botHomeFolder, EVENT_ONLY_SCHEDULE, isStarterSoul, isTheirRun, linesOf, parseBotMemoryFacts, setMemoryHears, setNight, talksOf, tuiAgentDisplayName, type Bot, type BotItem, type BotWorker, type Doer, type MemoryAuthor, type Room, type RoomMessage } from '@daoris/refs/orca'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { companionIn, isInRoom, workspaceOf, type Orca } from './orca.ts'
import type { openSettings } from './settings.ts'

/** What the person says of one. Null takes something away. `face` is a square picture on this computer. */
export type Said = { name?: string; nature?: string; maker?: string; model?: string | null; effort?: string | null; permissions?: string | null; face?: string }
/** Who goes over a night of theirs, where that is not themselves, and who holds what was made of it against its sources: nobody, or somebody else. */
export type Nights = { by?: Doer | undefined; check?: false | Doer | undefined }
/** What a conversation is about, and whether what is said there is kept. Nothing where nobody can say any more what the person wanted of it. */
export type WorkOf = (sessionId: string) => { project?: string | undefined; isKept: boolean } | undefined

/** Whose doing a change of the page was, as it is kept with it. */
const BY: Record<MemoryAuthor['kind'], string> = { chat: 'they themselves', kept: 'they themselves', bot: 'they themselves', owner: 'the person', undo: 'taken back', 'tidy-up': 'a night' }
const factsOf = (page: string): Fact[] => parseBotMemoryFacts(page).map(({ text, date, source: from }) => ({ text, date, from }))
const factsIn = (lines: readonly { line: string }[]): Fact[] => lines.flatMap(({ line }) => factsOf(line))
const lineOf = ({ text, date }: Fact): string => `- ${date ? `${date} ` : ''}${text}`
/** What has no place on a page. */
const isApart = (is: Is) => is === 'matter' || is === 'feeling' || is === 'lived'
const ownerOf = (companion: string) => `companion/${companion}` as const
/** Much of a page is left for what comes, where one is written for somebody who remembers more than fits. */
const PAGE = { lines: 60, characters: 6_000 }
/** What is due on a day is looked for so often. */
const LOOKS = 60_000

/** Before Orca is started: a night can be due right away, and it is told of what is remembered before it goes over it. */
export function openCompanions({ memories, settings, orca, workOf }: { memories: Memories; settings: ReturnType<typeof openSettings>; orca(): Orca; workOf: WorkOf }) {
  const failed = (error: unknown) => console.error('what a companion remembers was not kept', error)
  const bots = (): Bot[] => orca().runtime.parts.bots.bots.list()
  const pageOf = async (folder: string): Promise<Fact[]> => factsOf(await readFile(join(folder, 'MEMORY.md'), 'utf8').catch(() => ''))

  /** Up to when each conversation was heard since the start, once nobody was at it any more. */
  const heard = new Map<string, number>(), hearing = new Map<string, Promise<void>>()
  /** Has them remember what was said since they last did, and what is over of what they had under way. One time after the other: nothing is heard twice. */
  function hear(bot: Bot): Promise<void> {
    const next = (hearing.get(bot.id) ?? Promise.resolve()).then(() => Promise.all([hearTalks(bot), hearWork(bot)])).then(() => {}, failed)
    hearing.set(bot.id, next)
    return next
  }
  async function hearTalks(bot: Bot): Promise<void> {
    const { runtime } = orca(), owner = ownerOf(bot.id)
    for (const { sessionId, title, createdAt, spokenAt } of talksOf(runtime, bot)) {
      if ((heard.get(sessionId) ?? -1) >= spokenAt) continue
      const about = workOf(sessionId)
      if (!about) continue
      // Of a project where nothing is to be kept she knows that she worked on it, and on what. What was said there is not hers to keep.
      if (!about.isKept) {
        // Until it has a name it goes by the first words there, and those are the person's.
        if (!title || (await linesOf(runtime, sessionId, 0)).lines.some(({ by, text }) => by === 'person' && isBegunBy(text, title))) continue
        await memories.lived(owner, { id: `talk/${sessionId}`, at: new Date(createdAt), text: title, talk: sessionId, project: about.project })
        heard.set(sessionId, spokenAt)
        continue
      }
      const since = (await memories.heard(owner, sessionId))?.getTime() ?? 0, room = isInRoom(sessionId) ? await roomOf(bot, sessionId) : undefined, { lines, isOver } = room ?? (await linesOf(runtime, sessionId, since))
      if (lines.length) await memories.hears(owner, { id: sessionId, title: room?.title ?? title ?? undefined, project: about.project, lines: lines.map(({ at, ...line }) => ({ ...line, at: new Date(at) })) })
      if (isOver) heard.set(sessionId, spokenAt)
    }
  }
  /** What was said in the room that this conversation of theirs is in, by whom. */
  async function roomOf(bot: Bot, sessionId: string): Promise<(Awaited<ReturnType<typeof linesOf>> & { title: string }) | undefined> {
    const { groups } = (await orca().call('bots.groups.list')) as { groups: Room[] }
    for (const { id: groupId, name: title, members, threads = [] } of groups) for (const { threadId, all } of [{ threadId: undefined, all: members }, ...threads.map(({ id, members }) => ({ threadId: id, all: members }))]) {
      if (!all.some((one) => one.sessionId === sessionId)) continue
      const { messages } = (await orca().call('bots.groups.read', { groupId, ...(threadId && { threadId }), includeReplies: true })) as { messages: RoomMessage[] }
      const lines = messages.flatMap(({ id, author, text, createdAt, turns }) => [
        { id, at: createdAt, by: author.kind === 'owner' ? ('person' as const) : author.id === bot.id ? ('self' as const) : { name: author.name }, text },
        ...turns.flatMap(({ operationId, botId, botName, reply, endedAt = createdAt }) => (reply ? [{ id: `turn/${operationId}`, at: endedAt, by: botId === bot.id ? ('self' as const) : { name: botName }, text: reply, to: id }] : []))
      ])
      return { title, lines, isOver: messages.every(({ turns }) => turns.every(({ reply, error }) => reply !== undefined || !!error)) }
    }
    return { title: '', lines: [], isOver: true }
  }
  /** What they had under way and is over is what they went through: what it was, how it came out, and of what somebody else did for them what they asked for and
   *  what came back. */
  async function hearWork(bot: Bot): Promise<void> {
    const owner = ownerOf(bot.id), until = (await memories.noted<number>(owner, 'work')) ?? 0
    const [{ items }, { activity }] = (await Promise.all([orca().call('bots.items.owner.list', { botId: bot.id, everyone: true }), orca().call('bots.activity', { botId: bot.id })])) as [{ items: BotItem[] }, { activity: { workers: { worker?: BotWorker }[]; completed: { worker?: BotWorker }[] } }]
    const nameOf = (worktree: string | undefined) => (worktree ? orca().store.getRepo(worktree.split('::')[0]!)?.displayName : undefined)
    const done = items.flatMap(({ uid, title, closedAt, closeNote, status, doneMeans, chat }) => (closedAt && closedAt > until ? [{ id: `item/${uid}`, at: closedAt, text: said(title, closeNote), talk: chat.id, project: workOf(chat.id)?.project, outcome: status, wanted: doneMeans ?? undefined }] : []))
    const back = [...activity.workers, ...activity.completed].flatMap(({ worker }) => (worker?.settledAt && worker.settledAt > until ? [{ id: `handed/${worker.dispatchId}`, at: worker.settledAt, text: said(worker.title, worker.summary), project: nameOf(worker.worktreeId), outcome: worker.state, with: tuiAgentDisplayName(worker.agent) ?? worker.agent }] : []))
    const all = [...done, ...back].sort((one, other) => one.at - other.at)
    for (const { at, ...one } of all) await memories.lived(owner, { ...one, at: new Date(at) })
    if (all.length) await memories.note(owner, 'work', all.at(-1)!.at)
  }

  /** What the person is putting right just now, by companion. The page only tells which line went and which came. */
  const corrects = new Map<string, { id: number; why?: string | undefined }>()
  setMemoryHears((id, by, { added, removed }) => {
    // A night says itself what became of each, and that something only left the page.
    if (by.kind === 'tidy-up') return
    const correct = by.kind === 'owner' ? corrects.get(id) : undefined, bot = bots().find((one) => one.id === id)
    // What was said as it was changed says where it is from, so that comes first.
    void Promise.resolve(bot && by.sessionId !== undefined ? hear(bot) : undefined).then(() => memories.changed(ownerOf(id), { added: factsIn(added), removed: factsIn(removed), by: BY[by.kind], corrects: correct, talk: by.sessionId })).catch(failed)
  })
  setNight(async (folder, { memory, today, fresh, clean }) => {
    const bot = bots().find((one) => botHomeFolder(one) === folder)
    if (!bot) throw new Error('a night was due for somebody who is not there')
    await hear(bot)
    const { by, check } = settings.now.nights[bot.id] ?? {}, own: Doer = { agent: bot.agent, model: bot.launch?.model, effort: bot.launch?.options?.effort }, checker = check || by, page = factsOf(memory)
    const night = await memories.night(ownerOf(bot.id), { page, today, fresh, check: check !== false, by: namesOf(by ?? own) })
    return {
      async next(reply) {
        const next = await night.next(reply)
        return next && { question: await clean(next.question), by: next.by === 'doer' ? by : checker }
      },
      async read(leaves) {
        const { comes, gone, replaced, keep } = await night.read(leaves(page.length))
        // All else on the page stays as it stands there, and what is new comes first.
        const lines = memory.split(/\r?\n/), said = new Map(parseBotMemoryFacts(memory).map(({ line, text }) => [line, text])), [first = lines.length] = said.keys()
        const stays = (from: number, to?: number) => lines.slice(from, to).filter((_, at) => !gone.has(said.get(from + at) ?? ''))
        return {
          page: [...stays(0, first), ...comes.map(lineOf), ...stays(first)].join('\n'), replaced: lines.filter((_, at) => replaced.has(said.get(at) ?? '')),
          keep: ({ added, removed }) => keep({ added: factsIn(added), removed: factsIn(removed) })
        }
      }
    }
  })

  /** The application each was begun in, by conversation, where that was not the window. */
  async function begunIn({ folderWorkspaceId }: Bot): Promise<Record<string, string>> {
    const { folderWorkspace } = await orca().call('folderWorkspace.show', { folderWorkspaceId })
    return Object.fromEntries(((folderWorkspace?.externalConversations ?? []) as { source: string; sessionId: string }[]).map(({ source, sessionId }) => [sessionId, source]))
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
  async function holding(companion: string, id: number): Promise<{ is: Is; text: string; isOnPage: boolean }> {
    const { is, text } = (await memories.history(ownerOf(companion))).find((one) => one.id === id && one.until === undefined) ?? {}
    if (is === undefined || text === undefined) throw new Error('that does not hold any more')
    return { is, text, isOnPage: (await pageOf(botHomeFolder(named(companion)))).some((one) => one.text === text) }
  }
  /** Writes the page of somebody who remembers things and has none yet: what is always told first, and then the latest, as much as leaves room. */
  async function writePage(companion: string): Promise<void> {
    const file = join(botHomeFolder(named(companion)), 'MEMORY.md'), page = await readFile(file, 'utf8').catch(() => '# Memory\n')
    if (factsOf(page).length) return
    const held = (await memories.history(ownerOf(companion))).filter(({ until, is }) => until === undefined && !isApart(is)).toReversed().sort((one, other) => Number(other.always) - Number(one.always))
    let room = PAGE.characters
    const lines = held.slice(0, PAGE.lines).map(({ text, date }) => lineOf({ text: text.replace(/\s*\n\s*/g, ' '), date })).filter((line) => (room -= line.length) >= 0)
    await writeFile(`${file}.new`, `${page.trimEnd()}\n\n${lines.join('\n')}\n`)
    await rename(`${file}.new`, file)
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
  /** What was to be come back to on a day is brought up by themselves, in the conversation the person always has with them, as any other time of theirs is kept. */
  async function bringUp(): Promise<void> {
    for (const bot of bots()) if (!bot.paused) await memories.dueToday(ownerOf(bot.id), async (due) => {
      const prompt = `Today is the day to come back to this, which is not settled yet:\n${due.map(({ id, text }) => `- [${id}] ${text}`).join('\n')}\n\nBring it up with the person now, in a sentence or two and in their language, as somebody who has thought of it by themselves. Where you can go on with it without them, do. Once you hear that it is settled, end it by its number with \`memory_end\`.`
      await orca().call('automation.create', { name: due[0]!.text.slice(0, 60), prompt, agentId: bot.agent, bot: { botId: bot.id, runsIn: 'chat', resultsTo: 'chat' }, ...EVENT_ONLY_SCHEDULE, once: { by: Date.now() + 5_000 } })
    }).catch(failed)
  }
  /** What each has been told by itself in the context they are in, by conversation. */
  const told = new Map<string, { context: string; ids: ReadonlySet<number> }>()

  return {
    /** Sees to all there are, and to whoever comes, also one that another of them proposed. Gives back how to stop. */
    async welcome(): Promise<() => void> {
      await welcome()
      const looks = setInterval(() => void bringUp().catch(failed), LOOKS).unref()
      void bringUp().catch(failed)
      const leave = orca().follow('runtime.clientEvents.subscribe', {}, ({ type, kinds }) => { if (type === 'botsChanged' && (!kinds || kinds.includes('bot'))) void welcome() })
      return () => { clearInterval(looks); leave() }
    },
    /** Settles once whoever is there has been given what everybody begins with. */
    welcomed: welcome,
    /** Everybody there is, as the person knows them. */
    list: () =>
      Promise.all(bots().map(async (bot) => {
        const soul = await readFile(soulOf(bot), 'utf8').catch(() => ''), { chats } = await orca().call('bots.chats', { botId: bot.id, all: true }), elsewhere = await begunIn(bot), { id, name, agent: maker, launch, permissionMode: permissions, avatar, lookAround, notifications } = bot
        return {
          /** Nothing is begun by them while they rest: they look around at nothing, tidy nothing up and keep no times. */
          rests: !!bot.paused, tools: !!bot.hostMcpServers, skills: bot.skillProjects ?? [], isQuiet: !!notifications && !Object.values(notifications).some(Boolean), lookAround, made: bot.acceptedOffers ?? [],
          id, name, maker, model: launch?.model, effort: launch?.options?.effort, permissions, nature: isStarterSoul(soul) ? '' : soul.replace(/^# .*\n+/, '').trim(),
          face: avatar?.startsWith('data:') || (avatar && isAbsolute(avatar)) ? avatar : undefined, workspace: workspaceOf(bot), folder: botHomeFolder(bot), chat: bot.chatSessionId ?? undefined,
          /** Those that somebody had with them. A night is none. */
          chats: (chats as { id: string }[]).map(({ id }) => id),
          nights: settings.now.nights[id] ?? {}, /** The file they came with, where they have their memory there. */ memory: settings.now.memories[id]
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
    async change({ id, nights, ...said }: Said & { id: string; nights?: Nights }): Promise<void> {
      const { name, maker, model, effort, permissions } = said, bot = named(id), isOther = maker !== undefined && maker !== bot.agent
      const launch = model === undefined && effort === undefined && !isOther ? undefined : launchOf(model === undefined && !isOther ? bot.launch?.model : model, effort === undefined && !isOther ? bot.launch?.options?.effort : effort)
      const updates = { ...(name === undefined ? {} : { name }), ...(isOther ? { agent: maker } : {}), ...(launch === undefined ? {} : { launch }), ...(permissions === undefined ? {} : { permissionMode: permissions }) }
      if (nights) settings.change({ nights: { ...settings.now.nights, [id]: nights } })
      if (Object.keys(updates).length) await orca().call('bots.update', { botId: id, updates })
      await shape(named(id), said)
    },
    /** What a companion remembers that matters to these words, and is neither on the page they have with them nor was told to them in this context. */
    async brings(bot: Bot, words: string, { sessionId, context }: { sessionId: string; context: string }): Promise<string | undefined> {
      if (!words.trim() || isTheirRun(orca().runtime, sessionId)) return undefined
      await hear(bot)
      const last = told.get(sessionId), knows = last?.context === context ? last.ids : undefined, { text, ids } = (await memories.brings(ownerOf(bot.id), words, { page: await pageOf(botHomeFolder(bot)), knows, talk: sessionId }).catch(failed)) ?? { text: '', ids: [] }
      if (ids.length) told.set(sessionId, { context, ids: new Set([...(knows ?? []), ...ids]) })
      return text || undefined
    },
    /** With which a companion goes through what they remember by themselves. */
    toolsIn(sessionId: string): Tool[] {
      const bot = companionIn(orca(), sessionId)
      if (!bot || isTheirRun(orca().runtime, sessionId)) return []
      return memories.ownTools(ownerOf(bot.id), () => pageOf(botHomeFolder(bot)), sessionId).map((tool) => ({ ...tool, run: async (given) => { await hear(bot); return tool.run(given) } }))
    },
    /** All that somebody remembers and remembered. What was said is not in it: see `lines`. */
    remembers: async ({ companion }: { companion: string }) => {
      const bot = named(companion), page = new Set((await pageOf(botHomeFolder(bot))).map(({ text }) => text))
      await hear(bot)
      return { memories: (await memories.history(ownerOf(companion))).map((one) => ({ ...one, isOnPage: one.until === undefined && page.has(one.text) })) }
    },
    /** The very words that something they remember came of. */
    lines: ({ companion, ids }: { companion: string; ids: readonly number[] }) => memories.lines(ownerOf(companion), ids),
    /** The person has them remember something, on their page from then on, in place of what they name. What is not settled, was felt or was gone through is on no
     *  page, and stays what it is. */
    async keep({ companion, text, why, replaces: id }: { companion: string; text: string; why?: string; replaces?: number }): Promise<void> {
      const fact = id === undefined ? undefined : await holding(companion, id)
      if (fact && isApart(fact.is)) return void (fact.text === text || (await memories.reword(ownerOf(companion), id!, { text, why, by: BY.owner })))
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
      await memories.end(ownerOf(companion), id, why || 'the person')
      if (isOnPage) await orca().call('bots.memory.forget', { botId: companion, fact: text })
    },
    /** The person takes back that something was taken back. What a page has goes there once more, as if they had just written it. */
    async restore({ companion, id }: { companion: string; id: number }): Promise<void> {
      const one = (await memories.history(ownerOf(companion))).find((one) => one.id === id)
      if (one && (!isApart(one.is) || one.replacedBy !== undefined || !(await memories.restore(ownerOf(companion), id)))) await orca().call('bots.memory.edit', { botId: companion, text: one.text })
    },
    /** A guess of theirs is right. */
    confirm: ({ companion, id }: { companion: string; id: number }): Promise<void> => memories.confirm(ownerOf(companion), id),

    /** The nights there were, the latest first, with what each made. */
    nights: async ({ companion }: { companion: string }) => ({ nights: (await memories.nights(ownerOf(companion))).slice(0, 30) }),
    /** Takes a night back: what it made is gone, what it had put to an end holds again, and its lines go off the page. `isPageBack` is not so where the page was
     *  changed there since. */
    async undoNight({ companion, night }: { companion: string; night: number }): Promise<{ isPageBack: boolean }> {
      const owner = ownerOf(companion), one = (await memories.nights(owner)).find(({ id }) => id === night)
      if (!one || !(await memories.undoNight(owner, night))) throw new Error('that night was taken back already')
      if (!one.paged) return { isPageBack: true }
      const { rows } = (await orca().call('bots.memory.history', { botId: companion })) as { rows: { id: string; at: number; by: MemoryAuthor }[] }
      // The page is written a moment before the night is.
      const row = rows.filter(({ at, by }) => by.kind === 'tidy-up' && at <= one.at + 1000 && at > one.at - 120_000).sort((one, other) => other.at - one.at)[0]
      if (!row) return { isPageBack: true }
      return { isPageBack: await orca().call('bots.memory.undo', { botId: companion, id: row.id }).then(({ undone }: { undone: unknown }) => !!undone, () => false) }
    },

    /** Whose memories a file has, for the person to say which one is this companion's. Nothing is written to it. */
    memoryNames: async ({ file }: { file: string }) => ({ names: await memories.namesIn(file) }),
    /** Has them go on with a memory that was there before, where it is, under the numbers it has. What they remember until now stays where it was, and is theirs
     *  again once `place` is null. The file is copied as it stands before it is written to, and it is said where to. */
    async haveMemory({ companion, place }: { companion: string; place: Place | null }): Promise<{ copy?: string | undefined }> {
      const bot = named(companion), { [companion]: _, ...others } = settings.now.memories
      if (place && !(await memories.namesIn(place.file)).some(({ task, engine }) => task === place.task && engine === (place.engine ?? 'memory'))) throw new Error('nobody has that name in this file')
      const copy = place ? await keepBefore(place.file) : undefined
      await hearing.get(companion)
      settings.change({ memories: place ? { ...others, [companion]: place } : others })
      for (const { sessionId } of talksOf(orca().runtime, bot)) heard.delete(sessionId), told.delete(sessionId)
      if (place) await writePage(companion)
      return { copy }
    },
    writePage,
    forget: async (companion: string): Promise<void> => {
      await memories.forget(ownerOf(companion))
      const { [companion]: _, ...places } = settings.now.memories, { [companion]: __, ...nights } = settings.now.nights
      settings.change({ memories: places, nights })
    },
    /** Where they work from, for what they make where no project is chosen. */
    homeOf: (companion: string) => botHomeFolder(named(companion))
  }
}
export type Companions = ReturnType<typeof openCompanions>
export type { Known }

/** What it was, and what was said to its end. */
const said = (title: string, end: string | null | undefined) => (end?.trim() ? `${title.trim()} — ${end.trim().replace(/\s+/g, ' ').slice(0, 800)}` : title.trim())
/** Whether these are the words that a text begins with, as a title cuts them short. */
const isBegunBy = (text: string, title: string) => { const plain = (words: string) => words.replace(/\s+/g, ' ').trim(), begun = plain(title).replace(/(…|\.\.\.)$/, ''); return begun.length > 0 && plain(text).startsWith(begun) }
const namesOf = ({ agent, model }: Doer) => [tuiAgentDisplayName(agent) ?? agent, model].filter(Boolean).join(' ')
