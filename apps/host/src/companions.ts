// The companions, whom Orca calls bots, and what they remember. Who they are, what they say and when they tidy up is Orca's. The page they have with
// them is Orca's too, and every change of it is told here, to be kept in full. What was said in their conversations is heard in ./hearing.ts, whenever they are to
// know of it next.
import { keepBefore, NIGHT, PERSON, SELF, type Fact, type Is, type Known, type Memories, type Place, type Tool } from '@daoris/character'
import { atWork, botHomeFolder, botMemoryChange, cameOf, EVENT_ONLY_SCHEDULE, isStarterSoul, isTheirRun, parseBotMemoryFacts, setMemoryHears, setNight, talksOf, tuiAgentDisplayName, type Automation, type Bot, type Doer, type MemoryAuthor, type MemoryChange, type PageLine } from '@daoris/refs/orca'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { openHearing, ownerOf, type Work, type WorkOf } from './hearing.ts'
import { companionIn, isInRoom, workspaceOf, type Orca } from './orca.ts'
import type { openSettings } from './settings.ts'

/** What the person says of one. Null takes something away. `face` is a square picture on this computer. */
export type Said = { name?: string; nature?: string; maker?: string; model?: string | null; effort?: string | null; permissions?: string | null; face?: string }
/** Who goes over a night of theirs, where that is not themselves, and who holds what was made of it against its sources: nobody, or somebody else. */
export type Nights = { by?: Doer | undefined; check?: false | Doer | undefined }

/** Whose doing a change of the page was, as it is kept with it. */
const BY: Record<MemoryAuthor['kind'], string> = { chat: SELF, kept: SELF, bot: SELF, owner: PERSON, undo: 'taken back', 'tidy-up': NIGHT }
const factsOf = (page: string): Fact[] => parseBotMemoryFacts(page).map(({ text, date, source: from }) => ({ text, date, from }))
const factsIn = (lines: readonly { line: string }[]): Fact[] => lines.flatMap(({ line }) => factsOf(line))
/** As Orca writes one, with whose word it is where that is not the person's. */
const lineOf = ({ text, date, from }: Fact): string => `- ${date ? `${date} ` : ''}${text}${from ? ` · from: ${from.replace(/[·\s]+/g, ' ')}` : ''}`
/** The lines of a page that say something, as they stand there. */
const linesIn = (page: string): string[] => { const all = page.split(/\r?\n/); return parseBotMemoryFacts(page).map(({ line }) => all[line]!) }
/** As Orca puts words on a page. */
const onOneLine = (text: string): string => text.trim().replace(/\s*[\r\n]\s*/g, ' ')
/** What has no place on a page. */
const isApart = (is: Is) => is === 'matter' || is === 'feeling' || is === 'lived'
/** Much of a page is left for what comes, where one is written for somebody who remembers more than fits. */
const PAGE = { lines: 60, characters: 6_000 }
/** What is due on a day is looked for so often, and not tried again before so long where it came to nothing. */
const LOOKS = 60_000, AGAIN = 3_600_000
/** So long after a turn is over the page can still be told of as changed by it. */
const JUST = 5_000
/** By which a file is known where the page that belongs to it is kept. */
const keyOf = (place: Place | undefined) => (place ? `${place.engine ?? 'memory'}|${place.file}|${place.task}` : 'own')

type Parts = {
  memories: Memories
  settings: ReturnType<typeof openSettings>
  orca(): Orca
  workOf: WorkOf
  workAt(workspace: string): Work | undefined
  /** The projects where nothing is to be kept now, by the name their folder goes under. */
  shut(): readonly string[]
}
/** Before Orca is started: a night can be due right away, and it is told of what is remembered before it goes over it. */
export function openCompanions({ memories, settings, orca, workOf, workAt, shut }: Parts) {
  const failed = (error: unknown) => console.error('what a companion remembers was not kept', error)
  const bots = (): Bot[] => orca().runtime.parts.bots.bots.list()
  const readPage = (bot: Bot): Promise<string> => readFile(join(botHomeFolder(bot), 'MEMORY.md'), 'utf8').catch(() => '')
  const pageOf = async (bot: Bot): Promise<Fact[]> => factsOf(await readPage(bot))
  const named = (id: string): Bot => {
    const bot = bots().find((one) => one.id === id)
    if (!bot) throw new Error('that companion is not there any more')
    return bot
  }
  /** The file with their memory, where that is one of its own and is not where it was. */
  const isGone = (id: string): boolean => { const place = settings.now.memories[id]; return !!place && !existsSync(place.file) }

  /** What was brought to somebody to be brought up with the person, by the conversation it was brought up in. It counts as brought up once they have answered there. */
  const carried = new Map<string, { companion: string; at: number; ids: readonly number[] }>()
  const { hear, ...hearing } = openHearing({
    memories, orca, workOf, workAt,
    answered(sessionId, at) {
      const due = carried.get(sessionId)
      if (!due || at < due.at) return
      carried.delete(sessionId)
      void memories.raised(ownerOf(due.companion), due.ids).catch(failed)
    }
  })
  const listen = (bot: Bot): Promise<void> => hear(bot).catch(failed)

  /** Changes of the page that are ours: the memory knows of them already, or is not to. */
  const ours = new WeakSet<MemoryAuthor>()
  /** Orca has each change of the page go through this, and would put back at the end of a turn whatever went otherwise. */
  function changePage(bot: Bot, make: (page: string) => MemoryChange): Promise<MemoryChange> {
    const by: MemoryAuthor = { kind: 'kept', sessionId: '' }
    ours.add(by)
    return orca().runtime.parts.bots.bots.memory.change(bot.id, botHomeFolder(bot), by, make)
  }
  /** Has the page hold these lines and no others. What is no line of it stays. */
  const setPage = (bot: Bot, lines: readonly string[]) => changePage(bot, (page) => {
    const facts = new Set(parseBotMemoryFacts(page).map(({ line }) => line)), rest = page.split(/\r?\n/).filter((_, at) => !facts.has(at)).join('\n').trimEnd()
    return botMemoryChange(page, `${rest || '# Memory'}\n\n${lines.join('\n')}\n`)
  })
  /** What the person changes on the page is kept in the memory as well, or neither: `page` changes the one and `keep` the other. */
  const caught = new Map<string, MemoryChange[]>(), inHand = new Map<string, Promise<unknown>>()
  function both(bot: Bot, page: () => Promise<unknown>, keep: (made: { added: Fact[]; removed: Fact[] }) => Promise<unknown>): Promise<void> {
    const done = (inHand.get(bot.id) ?? Promise.resolve()).then(async () => {
      const made: MemoryChange[] = []
      caught.set(bot.id, made)
      try {
        await page().finally(() => caught.delete(bot.id))
        const once = (lines: readonly PageLine[]) => [...new Map(factsIn(lines).map((one) => [one.text, one])).values()]
        await keep({ added: once(made.flatMap(({ added }) => added)), removed: once(made.flatMap(({ removed }) => removed)) })
      } catch (error) {
        for (const { added, removed } of made.toReversed()) await changePage(bot, () => ({ added: removed, removed: added }))
        throw new Error(`it could not be kept, and all is as it was: ${error instanceof Error ? error.message : error}`, { cause: error })
      }
    })
    inHand.set(bot.id, done.catch(() => {}))
    return done
  }
  /** The person writes this on the page, in place of `was` where that is given. It is their own word from then on, whoever's it was before. */
  async function write(bot: Bot, text: string, was?: string): Promise<void> {
    await orca().call('bots.memory.edit', { botId: bot.id, text, ...(was !== undefined && { fact: was }) })
    let own: MemoryChange | undefined
    await changePage(bot, (page) => {
      const lines = page.split(/\r?\n/), one = parseBotMemoryFacts(page).find((one) => one.source && one.text === onOneLine(text))
      own = one && { added: [{ line: lineOf(one), after: lines.slice(0, one.line).findLast((line) => line.trim()) ?? null }], removed: [{ line: lines[one.line]!, after: null }] }
      return own ?? { added: [], removed: [] }
    })
    if (own) caught.get(bot.id)?.push(own)
  }
  setMemoryHears((id, by, change) => {
    // A night says itself what became of each, and that something only left the page.
    if (by.kind === 'tidy-up' || ours.has(by)) return
    const mine = by.kind === 'owner' ? caught.get(id) : undefined, bot = bots().find((one) => one.id === id)
    if (mine) mine.push(change)
    else if (bot) void heed(bot, by, change).catch(failed)
  })
  async function heed(bot: Bot, by: MemoryAuthor, { added, removed }: MemoryChange): Promise<void> {
    // Where Orca cannot tell in which conversation it was, it was one of those they are at work in.
    const talks = by.sessionId ? [by.sessionId] : by.kind === 'chat' ? atWork(orca().runtime, bot, Date.now() - JUST) : [], works = talks.map(workOf), talk = talks.length === 1 ? talks[0] : undefined, work = talk === undefined ? undefined : works[0]
    // At work where nothing is to be kept nothing comes to the page either. Orca puts back in the same way what a turn may not take off it.
    if (works.some((one) => one && !one.isKept) && by.kind !== 'kept' && added.length) return void (await changePage(bot, () => ({ added: removed, removed: added })))
    // What was said as it was changed says where it is from, so that comes first.
    if (talk) await listen(bot)
    await memories.changed(ownerOf(bot.id), { added: factsIn(added), removed: factsIn(removed), by: BY[by.kind], source: by.source ?? undefined, talk, folder: work?.folder })
  }
  setNight(async (folder, { memory, today, fresh, notes, clean }) => {
    const bot = bots().find((one) => botHomeFolder(one) === folder)
    if (!bot) throw new Error('a night was due for somebody who is not there')
    const place = keyOf(settings.now.memories[bot.id]), mustBeThere = () => { if (keyOf(settings.now.memories[bot.id]) !== place) throw new Error('they remember in another file by now, and this night was for the one before') }
    await listen(bot)
    const { by, check } = settings.now.nights[bot.id] ?? {}, own: Doer = { agent: bot.agent, model: bot.launch?.model, effort: bot.launch?.options?.effort }, checker = check || by, page = factsOf(memory)
    const night = await memories.night(ownerOf(bot.id), { page, today, fresh, notes, check: check !== false, by: namesOf(by ?? own) })
    return {
      async next(reply) {
        const next = await night.next(reply)
        return next && { question: await clean(next.question), by: next.by === 'doer' ? by : checker }
      },
      async read(leaves) {
        mustBeThere()
        const { comes, gone, replaced, keep } = await night.read(leaves(page.length))
        // All else on the page stays as it stands there, and what is new comes first.
        const lines = memory.split(/\r?\n/), said = new Map(parseBotMemoryFacts(memory).map(({ line, text }) => [line, text])), [first = lines.length] = said.keys()
        const stays = (from: number, to?: number) => lines.slice(from, to).filter((_, at) => !gone.has(said.get(from + at) ?? ''))
        return {
          page: [...stays(0, first), ...comes.map(lineOf), ...stays(first)].join('\n'), replaced: lines.filter((_, at) => replaced.has(said.get(at) ?? '')),
          async keep({ added, removed }) {
            mustBeThere()
            await keep({ added: factsIn(added), removed: factsIn(removed) })
          }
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
  /** What Orca has no name for: who they are is in a file of theirs, which they can change themselves, and a picture goes in by itself. */
  async function shape(bot: Bot, { name = bot.name, nature, face }: Said): Promise<void> {
    if (nature !== undefined) await writeFile(soulOf(bot), `# ${name}\n\n${nature.trim()}\n`)
    if (face) await orca().call('bots.avatar.upload', { botId: bot.id, png: (await readFile(face)).toString('base64') })
  }
  /** One that still holds, and whether it is on the page. */
  async function holding(companion: string, id: number): Promise<{ is: Is; text: string; isOnPage: boolean }> {
    const { is, text } = (await memories.history(ownerOf(companion))).find((one) => one.id === id && one.until === undefined) ?? {}
    if (is === undefined || text === undefined) throw new Error('that does not hold any more')
    return { is, text, isOnPage: (await pageOf(named(companion))).some((one) => one.text === text) }
  }
  /** What belongs on the page of somebody who remembers more than fits: what is always told first, and then the latest, as much as leaves room. */
  async function pageFrom(companion: string): Promise<string[]> {
    const held = (await memories.history(ownerOf(companion))).filter(({ until, is, isShut }) => until === undefined && !isApart(is) && !isShut).toReversed().sort((one, other) => Number(other.always) - Number(one.always))
    let room = PAGE.characters
    return held.slice(0, PAGE.lines).map(({ text, date, from }) => lineOf({ text: text.replace(/\s*\n\s*/g, ' '), date, from })).filter((line) => (room -= line.length) >= 0)
  }
  /** Writes the page of somebody who remembers things and has none yet. */
  async function writePage(companion: string): Promise<void> {
    const bot = named(companion)
    if (!(await pageOf(bot)).length) await setPage(bot, await pageFrom(companion))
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

  /** What is being brought up, and since when. Without `automation` it came to nothing then. */
  type Raising = { automation?: string; ids: number[]; at: number }
  /** What was to be come back to on a day is brought up by themselves, in the conversation the person always has with them, as any other time of theirs is kept. It counts
   *  as brought up once they have said it there. */
  async function bringUp(bot: Bot): Promise<void> {
    const owner = ownerOf(bot.id), was = await memories.noted<Raising>(owner, 'raising'), kept = async () => ((await orca().call('automation.list')).automations as Automation[]).filter((one) => one.bot?.botId === bot.id)
    if (was?.automation) {
      const how = bot.chatSessionId ? await cameOf(orca().runtime, bot.chatSessionId, was.automation, was.at) : undefined
      if (how === 'going' || (!how && (await kept()).some(({ id }) => id === was.automation))) return
      if (how === 'done') await memories.raised(owner, was.ids)
      await memories.note(owner, 'raising', how === 'done' ? undefined : { ids: [], at: Date.now() } satisfies Raising)
      return
    }
    if (bot.paused || (was && Date.now() - was.at < AGAIN)) return
    const due = await memories.dueToday(owner)
    if (!due.length) return
    const prompt = `Today is the day to come back to this, which is not settled yet:\n${due.map(({ id, text }) => `- [${id}] ${text}`).join('\n')}\n\nBring it up with the person now, in a sentence or two and in their language, as somebody who has thought of it by themselves. Where you can go on with it without them, do. Once you hear that it is settled, end it by its number with \`memory_end\`.`
    const at = Date.now(), there = (await kept()).find((one) => one.once && one.prompt === prompt)
    const { id } = there ?? (await orca().call('automation.create', { name: due[0]!.text.slice(0, 60), prompt, agentId: bot.agent, bot: { botId: bot.id, runsIn: 'chat', resultsTo: 'chat' }, ...EVENT_ONLY_SCHEDULE, once: { by: at + 5_000 } })).automation
    await memories.note(owner, 'raising', { automation: id, ids: due.map(({ id }) => id), at: there?.createdAt ?? at } satisfies Raising)
  }
  let looking = Promise.resolve()
  const look = () => (looking = looking.then(async () => { for (const bot of bots()) if (!isGone(bot.id)) await bringUp(bot).catch(failed) }).catch(failed))

  /** What came up at work in a project goes off the page while nothing of it is to be kept, and back to where it stood once it is. That she worked there stays, with the days. */
  async function setAside(bot: Bot, folder: string, project: string, isShut: boolean): Promise<void> {
    const owner = ownerOf(bot.id), name = `aside/${folder}`, aside = (await memories.noted<PageLine[]>(owner, name)) ?? []
    if (isShut) {
      const { texts, days } = await memories.ofWork(owner, folder)
      await memories.worked(owner, { project, folder }, days)
      const { removed } = await changePage(bot, (page) => { const gone = parseBotMemoryFacts(page).filter(({ text }) => texts.includes(text)).map(({ line }) => line); return botMemoryChange(page, page.split(/\r?\n/).filter((_, at) => !gone.includes(at)).join('\n')) })
      if (removed.length) await memories.note(owner, name, [...aside, ...removed])
    } else if (aside.length) {
      const holds = new Set((await memories.history(owner)).flatMap(({ text, until }) => (until ? [] : text)))
      await changePage(bot, () => ({ added: aside.filter((one) => factsIn([one]).some(({ text }) => holds.has(text))), removed: [] }))
      await memories.note(owner, name)
    }
  }

  async function moveTo(companion: string, place: Place | null): Promise<{ copy?: string | undefined }> {
    const bot = named(companion), owner = ownerOf(companion), { [companion]: was, ...others } = settings.now.memories, isOther = keyOf(was) !== keyOf(place ?? undefined)
    if (place && !(await memories.namesIn(place.file)).some(({ task, engine }) => task === place.task && engine === (place.engine ?? 'memory'))) throw new Error('nobody has that name in this file')
    const copy = place && isOther ? await keepBefore(place.file, { isOurs: false, always: true }) : undefined, have = (one: Place | undefined) => settings.change({ memories: one ? { ...others, [companion]: one } : others })
    if (isOther) {
      await hear(bot).catch(() => hear(bot, { isLost: true }))
      await memories.note(owner, `page/${keyOf(was)}`, linesIn(await readPage(bot)))
    }
    have(place ?? undefined)
    if (isOther) try {
      const page = await memories.noted<string[]>(owner, `page/${keyOf(place ?? undefined)}`), all = await memories.history(owner), holds = new Set(all.flatMap(({ text, until }) => (until ? [] : text)))
      // Somebody else can have put an end to something in that file meanwhile.
      const over = new Set(all.flatMap(({ text, until }) => (until && !holds.has(text) ? text : [])))
      await setPage(bot, page?.filter((line) => !factsOf(line).some(({ text }) => over.has(text))) ?? (await pageFrom(companion)))
    } catch (error) {
      have(was)
      throw error
    }
    for (const { sessionId } of talksOf(orca().runtime, bot)) told.delete(sessionId)
    return { copy }
  }
  /** One after the other goes to another memory: two can want the very same file. */
  let moving: Promise<unknown> = Promise.resolve()
  /** Who last spoke to them in each conversation, where that was not the person, by the name their word is marked with. */
  const speaks = new Map<string, string | undefined>()
  /** What each has been told by itself in the context they are in, by conversation. What was said there before `since` is not in it any more. */
  const told = new Map<string, { context: string; ids: ReadonlySet<number>; since?: Date | undefined; isGone?: boolean }>()

  return {
    /** Sees to all there are, and to whoever comes, also one that another of them proposed. Gives back how to stop. */
    async welcome(): Promise<() => void> {
      await welcome()
      const looks = setInterval(() => void look(), LOOKS).unref()
      void look()
      const leave = orca().follow('runtime.clientEvents.subscribe', {}, ({ type, kinds }) => { if (type === 'botsChanged' && (!kinds || kinds.includes('bot'))) void welcome() })
      return () => { clearInterval(looks); leave() }
    },
    /** Settles once whoever is there has been given what everybody begins with. */
    welcomed: welcome,
    /** Everybody there is, as the person knows them. */
    list: () =>
      Promise.all(bots().map(async (bot, _, all) => {
        const soul = await readFile(soulOf(bot), 'utf8').catch(() => ''), { chats } = await orca().call('bots.chats', { botId: bot.id, all: true }), elsewhere = await begunIn(bot), { id, name, agent: maker, launch, permissionMode: permissions, avatar, lookAround, notifications } = bot, memory = settings.now.memories[id]
        return {
          /** Nothing is begun by them while they rest: they look around at nothing, tidy nothing up and keep no times. */
          rests: !!bot.paused, tools: !!bot.hostMcpServers, skills: bot.skillProjects ?? [], isQuiet: !!notifications && !Object.values(notifications).some(Boolean), lookAround, made: bot.acceptedOffers ?? [],
          id, name, maker, model: launch?.model, effort: launch?.options?.effort, permissions, nature: isStarterSoul(soul) ? '' : soul.replace(/^# .*\n+/, '').trim(),
          face: avatar?.startsWith('data:') || (avatar && isAbsolute(avatar)) ? avatar : undefined, workspace: workspaceOf(bot), folder: botHomeFolder(bot), chat: bot.chatSessionId ?? undefined,
          /** Those that somebody had with them. A night is none. */
          chats: (chats as { id: string }[]).map(({ id }) => id),
          /** In which application each of those was begun that was begun elsewhere. */
          elsewhere,
          nights: settings.now.nights[id] ?? {},
          /** The file they came with, where they have their memory there, whether it is where it was, and who else has the very same. */
          memory, isMemoryGone: isGone(id), sharesMemoryWith: memory ? all.flatMap((other) => (other.id !== id && keyOf(settings.now.memories[other.id]) === keyOf(memory) ? other.name : [])) : []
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
    /** What a companion remembers that matters to these words, and is neither on the page they have with them nor was told to them in this context. What waits to be brought
     *  up comes where the person themself speaks to them alone. `asker` is who speaks where that is somebody else, from their phone. */
    async brings(bot: Bot, words: string, { sessionId, context, isTheirs, asker }: { sessionId: string; context: string; isTheirs: boolean; asker?: string | undefined }): Promise<string | undefined> {
      speaks.set(sessionId, asker)
      if (!words.trim() || isTheirRun(orca().runtime, sessionId)) return undefined
      const last = told.get(sessionId), isAnew = last?.context !== context, before = { context, ids: (isAnew ? undefined : last?.ids) ?? new Set<number>(), since: last && isAnew ? new Date() : last?.since }
      if (isGone(bot.id)) {
        told.set(sessionId, { ...before, isGone: true })
        return !isAnew && last?.isGone ? undefined : 'What you remember beside MEMORY.md cannot be read now: the file it is in is not where it was. Say so where it matters, and make up nothing.'
      }
      told.set(sessionId, before)
      await listen(bot)
      const found = await memories.brings(ownerOf(bot.id), words, { page: await pageOf(bot), knows: before.ids, talk: sessionId, since: before.since, isTheirs: isTheirs && !isInRoom(sessionId), asker }).catch(failed)
      if (!found) return undefined
      if (found.ids.length) told.set(sessionId, { ...before, ids: new Set([...before.ids, ...found.ids]) })
      if (found.due.length) carried.set(sessionId, { companion: bot.id, at: Date.now(), ids: found.due })
      return found.text || undefined
    },
    /** With which a companion goes through what they remember by themselves. */
    toolsIn(sessionId: string): Tool[] {
      const bot = companionIn(orca(), sessionId)
      if (!bot || isTheirRun(orca().runtime, sessionId) || isGone(bot.id)) return []
      const { isKept = false, ...work } = workOf(sessionId) ?? {}
      return memories.ownTools(ownerOf(bot.id), () => pageOf(bot), { talk: sessionId, work, isKept, asker: () => speaks.get(sessionId) }).map((tool) => ({ ...tool, run: async (given) => { await listen(bot); return tool.run(given) } }))
    },
    /** All that somebody remembers and remembered. What was said is not in it: see `lines`. */
    remembers: async ({ companion }: { companion: string }) => {
      const bot = named(companion), page = new Set((await pageOf(bot)).map(({ text }) => text))
      if (!isGone(companion)) await listen(bot)
      return { memories: (await memories.history(ownerOf(companion))).map((one) => ({ ...one, isOnPage: one.until === undefined && page.has(one.text) })) }
    },
    /** The very words that something they remember came of. */
    lines: ({ companion, ids }: { companion: string; ids: readonly number[] }) => memories.lines(ownerOf(companion), ids),
    /** The person has them remember something, on their page from then on, in place of what they name. What is not settled, was felt or was gone through is on no
     *  page, and stays what it is. */
    async keep({ companion, text, why, replaces: id }: { companion: string; text: string; why?: string; replaces?: number }): Promise<void> {
      const owner = ownerOf(companion), fact = id === undefined ? undefined : await holding(companion, id)
      if (fact && isApart(fact.is)) return void (fact.text === text || (await memories.reword(owner, id!, { text, why, by: PERSON })))
      await both(named(companion), () => write(named(companion), text, fact?.isOnPage ? fact.text : undefined), (made) =>
        // Nothing comes to the page where the words stand there already. Then they are the person's own from now on.
        made.added.length ? memories.changed(owner, { ...made, by: PERSON, corrects: id === undefined ? undefined : { id, why } }) : memories.learn(owner, { text: onOneLine(text), why, by: PERSON, replaces: id === undefined || fact!.text === onOneLine(text) ? [] : [id] }))
    },
    /** The person takes one back. It stays in what was. */
    async takeBack({ companion, id, why }: { companion: string; id: number; why?: string }): Promise<void> {
      const { text, isOnPage } = await holding(companion, id)
      await both(named(companion), async () => { if (isOnPage) await orca().call('bots.memory.forget', { botId: companion, fact: text }) }, () => memories.end(ownerOf(companion), id, why || PERSON))
    },
    /** The person takes back that something was taken back. What a page has goes there once more, as if they had just written it. */
    async restore({ companion, id }: { companion: string; id: number }): Promise<void> {
      const owner = ownerOf(companion), one = (await memories.history(owner)).find((one) => one.id === id)
      if (one && (!isApart(one.is) || one.replacedBy !== undefined || !(await memories.restore(owner, id)))) await both(named(companion), () => write(named(companion), one.text), (made) => (made.added.length ? memories.changed(owner, { ...made, by: PERSON }) : memories.learn(owner, { text: one.text, by: PERSON })))
    },
    /** A guess of theirs is right. */
    confirm: ({ companion, id }: { companion: string; id: number }): Promise<void> => memories.confirm(ownerOf(companion), id),

    /** The nights there were, the latest first, with what each made. */
    nights: async ({ companion }: { companion: string }) => ({ nights: isGone(companion) ? [] : (await memories.nights(ownerOf(companion))).slice(0, 30) }),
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

    /** Whose memories a file has, for the person to say which one is this companion's, and who it has said what. Nothing is written to it. */
    memoryNames: async ({ file }: { file: string }) => ({ names: await memories.namesIn(file) }),
    /** Has them go on with a memory that was there before, where it is, under the numbers it has. What was said until now is remembered where it was, and theirs again once
     *  `place` is null: nothing of the one comes to the other. Each has its own page. The file is copied as it stands before it is written to, and it is said where to. */
    haveMemory({ companion, place }: { companion: string; place: Place | null }): Promise<{ copy?: string | undefined }> {
      const done = moving.then(() => moveTo(companion, place))
      moving = done.catch(() => {})
      return done
    },
    /** The person says something else of a project, or which one a conversation is about. All that was said until now goes by what they wanted until now, so it is heard
     *  before. Nothing is said to have changed where it could not be, for what was to be kept nowhere would come in afterwards. */
    async around<T>(change: () => T, { folder, project }: { folder: string; project: string } | { folder?: undefined; project?: undefined } = {}): Promise<T> {
      const was = shut(), isShut = () => folder !== undefined && shut().includes(folder), wasShut = isShut()
      for (const bot of bots()) await hear(bot).catch((error) => { failed(error); return was.length ? hear(bot, { isLost: true }) : undefined })
      const done = change()
      if (folder !== undefined && isShut() !== wasShut) {
        const left = (await Promise.allSettled(bots().map((bot) => setAside(bot, folder, project, !wasShut)))).find((one) => one.status === 'rejected')
        if (left) throw left.reason
      }
      return done
    },
    writePage,
    forget: async (companion: string): Promise<void> => {
      await memories.forget(ownerOf(companion))
      hearing.forget(companion)
      const { [companion]: _, ...places } = settings.now.memories, { [companion]: __, ...nights } = settings.now.nights
      settings.change({ memories: places, nights })
    },
    /** Where they work from, for what they make where no project is chosen. */
    homeOf: (companion: string) => botHomeFolder(named(companion))
  }
}
export type Companions = ReturnType<typeof openCompanions>
export type { Known }

const namesOf = ({ agent, model }: Doer) => [tuiAgentDisplayName(agent) ?? agent, model].filter(Boolean).join(' ')
