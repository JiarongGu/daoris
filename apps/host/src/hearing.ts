// What a companion hears of their own conversations and work, for them to remember. All of it is Orca's book to keep. It is read there whenever they are to know what
// was said, each thing once: how far a conversation was heard is noted by conversation, wherever they had their memory then. What was said while nothing was to be kept
// is passed over for good, and what is gone from a conversation is gone from what they heard of it.
import type { Memories, Work as Named } from '@daoris/character'
import { edgeOf, linesOf, sentOff, talksOf, tuiAgentDisplayName, wholeReply, type Bot, type BotItem, type Room, type RoomMessage, type SaidLine, type SaidSince } from '@daoris/refs/orca'
import { isInRoom, type Orca } from './orca.ts'

/** Which project work is on, and whether anything of it is to be kept. */
export type Work = Named & { isKept: boolean }
/** What a conversation is about. Nothing where nobody can say any more what the person wanted of it. */
export type WorkOf = (sessionId: string) => Work | undefined
export const ownerOf = (companion: string) => `companion/${companion}` as const

/** How far a conversation was heard. `edge` is how its last turn stood then, and `through` the time up to which all of it is over. `known` are the lines since then that were
 *  heard, or were `passed` over because nothing was to be kept. `story` is the name it goes under in the memory, and '' where it began while nothing was to be kept: Orca names it
 *  by what was said first. `room` is the one it was said in. */
type Heard = { edge: string; through: number; known: string[]; passed?: string[]; story?: string; room?: string }
/** The same of what was done: `going` are those sent off to work who were still at it, and `passed` what was under way while nothing was to be kept. */
type Done = { until: number; known: string[]; going: string[]; passed?: string[] }
/** A room, or one that was begun anew in it. */
type Place = { key: string; groupId: string; threadId?: string; title: string; sessions: string[] }

/** `isLost` where nobody is there to remember it, and `withAsked` the conversation of which what is still being answered is wanted as well, or all of them. */
type How = { isLost?: boolean; withAsked?: string | true }

/** So much of an answer a room tells. */
const TOLD = 4000

type Parts = {
  memories: Memories
  orca(): Orca
  workOf: WorkOf
  /** The project a copy of a repository, or its folder, belongs to. */
  workAt(workspace: string): Work | undefined
  /** They answered the person there, and what was brought to them before that has been heard. */
  answered(sessionId: string, at: number): void
}
export function openHearing({ memories, orca, workOf, workAt, answered }: Parts) {
  const all = new Map<string, Promise<Map<string, Heard>>>(), going = new Map<string, Promise<unknown>>()

  const heardOf = (bot: Bot) => all.get(bot.id) ?? all.set(bot.id, memories.allNoted<Heard>(ownerOf(bot.id), 'heard/')).get(bot.id)!
  async function placesOf(): Promise<Place[]> {
    const { groups } = (await orca().call('bots.groups.list')) as { groups: Room[] }
    return groups.flatMap(({ id: groupId, name: title, members, threads = [] }) => [
      { key: groupId, groupId, title, sessions: members.map(({ sessionId }) => sessionId) }, ...threads.map(({ id: threadId, members }) => ({ key: threadId, groupId, threadId, title, sessions: members.map(({ sessionId }) => sessionId) }))
    ])
  }
  /** What was said in a room since then, page by page. */
  async function saidIn({ groupId, threadId }: Place, bot: Bot, since: number): Promise<SaidSince> {
    const at = { groupId, ...(threadId && { threadId }) }, lines: SaidLine[] = [], there: string[] = [], asked: string[] = [], whoIs = (id: string, name: string) => (id === bot.id ? ('self' as const) : { name })
    let open: number | undefined
    for (let beforeSequence: number | undefined; ; ) {
      const { messages, hasEarlier } = (await orca().call('bots.groups.read', { ...at, ...(beforeSequence !== undefined && { beforeSequence }) })) as { messages: RoomMessage[]; hasEarlier: boolean }
      for (const { id, author, text, createdAt, turns, serves, automationRun, memorySource, command } of messages) {
        there.push(id)
        if (!command && text.trim() && !(author.kind === 'owner' && (automationRun || memorySource))) lines.push({ id, at: createdAt, by: author.kind === 'owner' ? 'person' : whoIs(author.id, author.name), text })
        for (const { operationId, botId, botName, sessionId, reply, outcome = 'success', error, revoked, placed, endedAt = createdAt } of turns) {
          const line = `turn/${operationId}`
          // Orca saves how a turn ended a moment after the conversation is at rest, and until then it is not over. Of those from before it did, the conversation tells.
          if (reply === undefined && !error && !revoked && (placed || edgeOf(sessionId).startsWith('open'))) {
            open = Math.min(open ?? createdAt, createdAt)
            if (botId === bot.id) asked.push(id)
          }
          // One that was broken off was not said to its end.
          if (!reply || error || outcome !== 'success') continue
          there.push(line)
          const whole = reply.length < TOLD ? reply : wholeReply((await orca().call('bots.groups.turnRows', { ...at, operationId })).items)
          // One that came late stands on a line of its own without words, which says what it answers.
          lines.push({ id: line, at: endedAt, by: whoIs(botId, botName), text: whole ?? reply, to: text.trim() ? id : (serves?.id ?? id) })
        }
      }
      const [first] = messages
      if (!hasEarlier || !first || first.createdAt < since) break
      beforeSequence = first.sequence
    }
    return { lines: lines.filter((line) => line.at >= since).sort((one, other) => one.at - other.at), there, asked, ...(open !== undefined && { open }) }
  }

  /** What they were asked and have not answered yet is remembered with the answer, so that nothing they look for meanwhile finds the very question. `withAsked` has it be remembered now, there or everywhere.
   *  With `isLost` nothing is told to their memory, and all until now is passed over. */
  async function hearTalk(bot: Bot, heard: Map<string, Heard>, { sessionId, title }: { sessionId: string; title: string | null }, room: Place | undefined, { isLost, withAsked }: How): Promise<void> {
    const owner = ownerOf(bot.id), was = heard.get(sessionId), edge = edgeOf(...(room?.sessions ?? [sessionId]))
    // There can be hundreds, and nearly always something was said in none but one.
    if (was ? was.edge === edge : !edge.replaceAll(',', '')) return
    const about = workOf(sessionId)
    if (!about) return
    const read = (since: number) => (room ? saidIn(room, bot, since) : linesOf(orca().runtime, sessionId, since)), told = ({ at, ...line }: SaidLine) => ({ ...line, at: new Date(at) })
    let said = await read(was?.through ?? 0), story = was?.story
    // The last that was heard is not there any more: somebody went back to before it.
    const isBack = !!was?.known.some((id) => !said.there.includes(id))
    if (isBack) {
      said = await read(0)
      if (!isLost) await memories.unhears(owner, sessionId, said.lines.map(told))
    }
    const known = new Set(was?.known), passed = new Set(was?.passed), waits = new Set(isLost || withAsked === true || withAsked === sessionId ? [] : said.asked.filter((id) => !known.has(id)))
    const news = said.lines.filter(({ id, at }) => !known.has(id) && !waits.has(id) && !(isBack && at <= was!.through))
    // An answer goes with what it answers: that was said while nothing was to be kept, though it is over only now.
    const isKept = ({ to }: SaidLine) => about.isKept && !isLost && !(to !== undefined && passed.has(to)), keeps = news.filter(isKept)
    for (const line of news) if (!keeps.includes(line)) passed.add(line.id)
    let name: string | undefined
    if (passed.size) story ??= ''
    if (keeps.length) name = await memories.hears(owner, { id: sessionId, title: room?.title ?? title ?? undefined, story, project: about.project, folder: about.folder, lines: keeps.map(told) })
    story ??= name
    if (news.length && !about.isKept && !isLost) await memories.worked(owner, { project: about.project, folder: about.folder }, news.map(({ at }) => new Date(at)))
    for (const { by, at, told } of news) if (by === 'self' && told === undefined) answered(sessionId, at)

    const last = Math.max(isBack ? 0 : (was?.through ?? 0), ...said.lines.map(({ at }) => at)), through = Math.min(said.open ?? last, last), since = said.lines.flatMap(({ id, at }) => (at >= through && !waits.has(id) ? id : []))
    // While somebody is at it there can be more any time.
    const now: Heard = { edge: said.open === undefined ? edge : 'open', through, known: since, ...(since.some((id) => passed.has(id)) && { passed: since.filter((id) => passed.has(id)) }), ...(story !== undefined && { story }), ...(room && { room: room.key }) }
    await memories.note(owner, `heard/${sessionId}`, now)
    heard.set(sessionId, now)
  }

  /** What they had under way and is over is what they went through: what it was, how it came out, and of what somebody else did for them what they asked for and
   *  what came back. */
  async function hearWork(bot: Bot, sessionIds: readonly string[], isLost: boolean): Promise<void> {
    const owner = ownerOf(bot.id), was = (await memories.noted<Done>(owner, 'done')) ?? { until: 0, known: [], going: [] }, items: BotItem[] = [], passed = new Set(was.passed), shut = (id: string, about: Work | undefined) => { if (about && !about.isKept) passed.add(id) }
    for (let closedCursor: string | undefined; ; ) {
      const page = (await orca().call('bots.items.owner.list', { botId: bot.id, everyone: true, ...(closedCursor && { closedCursor, closedOnly: true }) })) as { items: BotItem[]; nextClosedCursor?: string }, closed = page.items.filter(({ closedAt }) => closedAt)
      items.push(...closed)
      for (const { uid, chat, closedAt } of page.items) if (!closedAt) shut(`item/${uid}`, workOf(chat.id))
      closedCursor = page.nextClosedCursor
      if (!closedCursor || (closed.at(-1)?.lastActivityAt ?? 0) < was.until) break
    }
    const sent = sessionIds.length || was.going.length ? await sentOff(orca().runtime, sessionIds, was.until, was.going) : []
    const over = [
      ...items.map(({ uid, title, closedAt, closeNote, status, doneMeans, chat }) => ({ id: `item/${uid}`, at: closedAt!, about: workOf(chat.id), more: { text: ending(title, closeNote), talk: chat.id, outcome: status, wanted: doneMeans ?? undefined } })),
      ...sent.flatMap(({ worker: { dispatchId, title, summary, state, agent, worktreeId, settledAt }, from }) => {
        // Where they were sent from and where they worked can be of two projects, and nothing is kept where it is not to be of either.
        const works = [worktreeId ? workAt(worktreeId) : undefined, from === undefined ? undefined : workOf(from)], about = works.find((one) => one && !one.isKept) ?? works.find((one) => one?.project) ?? works.find((one) => one)
        if (settledAt === null) shut(`handed/${dispatchId}`, about)
        return settledAt === null ? [] : [{ id: `handed/${dispatchId}`, at: settledAt, about, more: { text: ending(title, summary), outcome: state, with: tuiAgentDisplayName(agent) ?? agent } }]
      })
    ].filter(({ id, at }) => (at >= was.until && !was.known.includes(id)) || was.going.includes(id.replace(/^handed\//, ''))).sort((one, other) => one.at - other.at)
    // What was begun while nothing was to be kept has its name from then.
    if (!isLost) await eachOf(over, async ({ id, at, about, more }) => {
      if (about?.isKept && !passed.has(id)) await memories.lived(owner, { id, at: new Date(at), project: about.project, folder: about.folder, ...more })
      else if (about) await memories.worked(owner, about, [new Date(at)])
    })
    const until = Math.max(was.until, ...over.map(({ at }) => at)), going = sent.flatMap(({ worker }) => (worker.settledAt === null ? worker.dispatchId : []))
    const now: Done = { until, known: [...(until === was.until ? was.known : []), ...over.flatMap(({ id, at }) => (at === until ? id : []))], going, ...(passed.size > 0 && { passed: [...passed].filter((id) => !over.some((one) => one.id === id)) }) }
    if (JSON.stringify(now) !== JSON.stringify(was)) await memories.note(owner, 'done', now)
  }

  async function hearAll(bot: Bot, how: How): Promise<void> {
    const heard = await heardOf(bot), talks = talksOf(orca().runtime, bot), there = new Set(talks.map(({ sessionId }) => sessionId))
    const places = talks.some(({ sessionId }) => isInRoom(sessionId)) || [...heard.values()].some(({ room }) => room) ? await placesOf() : []
    await eachOf([
      ...talks.map((talk) => async () => {
        const room = isInRoom(talk.sessionId) ? places.find(({ sessions }) => sessions.includes(talk.sessionId)) : undefined
        if (room || !isInRoom(talk.sessionId)) await hearTalk(bot, heard, talk, room, how)
      }),
      ...[...heard].map(([id, { room }]) => async () => {
        if (room ? places.some(({ key }) => key === room) : there.has(id)) return
        if (!how.isLost) await memories.unhears(ownerOf(bot.id), id)
        await memories.note(ownerOf(bot.id), `heard/${id}`)
        heard.delete(id)
      }),
      () => hearWork(bot, [...there], !!how.isLost)
    ], (one) => one())
  }

  /** Has them remember what was said since they last did, and what is over of what they had under way. One time after the other: nothing is heard twice. Rejects where it
   *  could not all be kept, and then the next time goes on from there. */
  function hear(bot: Bot, how: How = {}): Promise<void> {
    const next = (going.get(bot.id) ?? Promise.resolve()).then(() => hearAll(bot, how))
    going.set(bot.id, next.catch(() => {}))
    return next
  }
  return { hear, forget: (companion: string) => { all.delete(companion) } }
}

/** One after the other. One that comes to nothing keeps none of the others from it, and is told of in the end. */
async function eachOf<T>(all: readonly T[], work: (one: T) => Promise<void>): Promise<void> {
  const wrong: unknown[] = []
  for (const one of all) await work(one).catch((error) => { wrong.push(error) })
  if (wrong.length) throw wrong.length === 1 ? wrong[0] : new AggregateError(wrong, wrong.map(String).join('; '))
}

/** What it was, and what was said to its end. */
const ending = (title: string, end: string | null | undefined) => (end?.trim() ? `${title.trim()} — ${end.trim().replace(/\s+/g, ' ').slice(0, 800)}` : title.trim())
