// A turn in a room, run in a conversation with an agent of the role's maker.
import { Stopped, type Answer as Settled, type Line, type Option, type Reply, type RunsOn, type RunTurn, type Turn } from '@daoris/character'
import { truncateWithoutSplittingSurrogatePair } from '@daoris/refs/deepseek-harness'
import {
  agentJournalSubmissionKey,
  agentSessionSendBodyFingerprint,
  getStructuredAgentSessionHost,
  NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE,
  providerContextFullFailure,
  readAgentSessionFailureFact,
  structuredAgentSessionRefusalLine,
  structuredAgentSessionSendBody,
  structuredAgentSessionSendTurn,
  structuredAgentSessionTurnFailure,
  structuredAgentSessionTurnFailureLine,
  structuredAgentSessionTurnReply,
  toolFilePath,
  withdrawUnsettledQueuedMessages,
  writeContinuationContext,
  type Approval,
  type ConversationEvent,
  type ConversationJournal,
  type Item,
  type PromptOption,
  type Question,
  type Submission,
  type TurnState
} from '@daoris/refs/orca'
import { readAgentPermissionNextMessageFrame } from '@daoris/refs/orca-tools'
import { mkdirSync } from 'node:fs'
import { copyFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { modeWith, NO_AUTO, type Conversations, type Equipment } from './conversations.ts'
import { handOver, type HandedOver } from './handover.ts'
import { didWork, isAsked, takeRows, type OwnTurns } from './own-turns.ts'
import { askedAbout, type Asked } from './questions.ts'
import { isOwnCall } from './own-tools.ts'
import { isAboutOwnTool, type openTools } from './tools.ts'

/** An agent told to stop gets this long to say that it has. */
const STOPPING = 10_000
/** The room's own tools make way for the person's words for no longer than this. */
const YIELDING = 5_000
/** Orca notes that it passes words on just before it does. By then they are there. */
const ARRIVING = 250
/** An agent that has something to say to it wakes this soon after something it left running was stopped. */
const WAKING = 1_500
/** What the room is told where the agent before does not end. A window says it in the person's language. */
export const STUCK = 'The agent before could not be ended, so the next one has not begun. Say something again to try once more.'
/** What it is told where no less can be given. */
export const TOO_LONG = 'There is more here than this model holds, also with what came before cut as short as it can be. Say less at once, or choose a model that holds more.'
/** A colleague who decides is given texts of up to this many characters whole. */
const READABLE = 20_000

/** What a window gets with a question for the person: whether words of their own are an answer to it too, or what leave is asked for. */
export type Detail = { kind: 'choice'; open: boolean } | ({ kind: 'leave' } & Leave)
type Leave = Asked & {
  /** Which of the options do not allow it. */
  refusals: string[]
  /** The file it is about, where it is about one. */
  file?: string | undefined
  tool?: string | undefined
  /** Why the agent may not do it without asking. */
  reason?: string | undefined
  /** What the maker shows of it, where the call is not certain. */
  shown?: string | null | undefined
}

/** Words for the agent, put as they have to be at the moment they go out. `given` is called when Orca passes them on, `reached` once an
 *  agent has them, and `missed` if none ever will. */
type Words = { text(): string | Promise<string>; lines: readonly Line[]; given?: (() => void) | undefined; reached(): void; missed(error: Error): void }
/** One message to the agent, and to whom it went, where that is not whoever was there. `root` is there for Orca's own words, which have the
 *  agent go on: the turn that a limit ended. `itself` is there for what nobody told it: the turn it began by itself. */
type Told = { clientMessageId: string; fingerprint: string; here: boolean; words?: Words; to?: string; root?: string; itself?: string }

type At = { room: number; seat: number; session: string }
export type Writing = At & { text: string }
/** The maker's accounts are used up. `until` says when one has room again, where that is known. */
export type Waiting = At & { waits: { maker: string; until: number | null } | null }
/** Has one that waits go on right away. */
export type GoOn = () => Promise<void>
/** Another maker's agent took over from the one before, and what it was given. */
export type TookOver = HandedOver & { from: string; to: string; model?: string | undefined }

type Rooms = {
  data: string
  conversations: Pick<Conversations, 'create' | 'equip' | 'ready' | 'send' | 'respond' | 'cancel' | 'cancelOutside' | 'subscribe' | 'goesOn' | 'onStatus' | 'accountOf' | 'follow' | 'takesPictures' | 'makerOf' | 'handedFrom' | 'keepFile' | 'startOver' | 'end' | 'measure' | 'holds' | 'withoutAuto'>
  tools: ReturnType<typeof openTools>
  own: Pick<OwnTurns, 'rowsOf' | 'untaken' | 'call' | 'take' | 'told' | 'attend'>
  /** A conversation is there for somebody's work, and its agent has no words yet. */
  opened(what: At): void
  writing(what: Writing): void
  waiting(what: Waiting, goOn?: GoOn): void
}

export function runTurns({ data, conversations, tools, own, opened, writing, waiting }: Rooms): RunTurn {
  return async (turn, hands) => {
    const itself = turn.resumed ? undefined : turn.begun
    // Whoever was at work there before has told of it with their own answer.
    if (itself !== undefined && (turn.session === undefined || !own.take(itself))) return {}
    const { runsOn } = turn
    /** How many tokens an agent that took over was given, and how many it was the last time that its model did not hold as many. */
    let given: number | undefined
    let failedAt: number | undefined
    /** The record of what came before, for it to look things up in. */
    let past: Promise<string> | undefined
    const equipment: Equipment = { tools: tools.tools, instructions: turn.instructions, runsOn, handOver: giveOver }
    const sessionId = turn.session ?? (await open(turn, runsOn(), equipment))
    conversations.equip(sessionId, equipment)
    if (turn.session === undefined) opened({ room: turn.room, seat: turn.seat, session: sessionId })
    // What an agent goes into by itself runs on what the conversation runs on.
    if (turn.session !== undefined && turn.begun === undefined) await conversations.follow(sessionId)
    /** Whose agent works there now, and whether the words are for another maker's. Orca has that one take over with them, as soon as the
     *  one there is done with all it has going. */
    const maker = () => conversations.makerOf(sessionId)!
    const isForNext = () => maker() !== runsOn().maker
    /** Those that the agent is shown. The rest it is told where to find. */
    const picturesIn = (lines: readonly Line[]) => (conversations.takesPictures(runsOn().maker) ? lines.flatMap(({ files = [] }) => files.filter((file) => PICTURE.test(file))) : [])
    const spoken = (lines: readonly Line[]): string => {
      const shown = new Set(picturesIn(lines))
      return lines
        .map(({ from, to, text, files = [] }) => [`${from}${to ? ` (to ${to.join(', ')})` : ''}: ${text}`, ...files.map((file) => (shown.has(file) ? `[Shown with this: ${basename(file)}]` : `[A file that came with this: ${file}]`))].join('\n'))
        .join('\n\n')
    }
    const items = new Map<string, Item>()
    const submissions = new Map<string, Submission>()
    const asking = new Map<string, AbortController>()
    /** What it was told and has not answered yet, in order. */
    const told: Told[] = []
    /** What its answer comes to so far, by the turns of its own it took. */
    const answer = new Map<string, string>()
    let soFar = ''
    /** The last of the person's words in a turn of its before which the room has all that it answered. */
    let toldTo: string | undefined
    /** Those of them that it began by itself. */
    const itsOwn = new Set<string>()
    /** What it does outside every turn ends without a word. */
    let lookAgain: NodeJS.Timeout | undefined
    /** The turn that a limit ended, where the agent goes on by itself. `itemId` is the last that came of it: the same turn, or a
     *  later one on an account that was not signed in. `judge` asks whether it still goes on, and `leave` stops looking for when. `on` is
     *  there once it was told to right away. */
    let limited: { root: string; itemId: string; judge(): void; leave(): void; on?: Told } | undefined
    /** What is told only once the agent is done with what a limit had kept it from. */
    let later: readonly Line[] = []
    /** What waits in Orca's queue and will not go out by itself, by its id. */
    let held: ReadonlySet<string> = new Set()
    /** Whether something the agent left running still goes on. */
    let beside = false
    let makesWay: NodeJS.Timeout | undefined
    /** While a message is being handed to Orca, or taken back from it, nothing can be said of where the turn stands. */
    let busy = 0
    /** What was handed to Orca last. */
    let line: Promise<unknown> = Promise.resolve()
    let ended = false
    /** Settles when the agent is to wait for a colleague no longer, since the person has something to say to it. */
    let spokenTo = Promise.withResolvers<void>()
    /** Lets in what the person said, if nothing keeps it any more. */
    let letIn: ((late?: boolean) => void) | undefined
    const { promise: shown, resolve: show } = Promise.withResolvers<void>()
    const { promise: over, resolve, reject } = Promise.withResolvers<Reply>()
    const { promise: aborted, resolve: abort } = Promise.withResolvers<void>()
    // It may be over before anything waits for it.
    over.catch(() => {})
    const end = (how: Reply | Error) => {
      ended = true
      if (how instanceof Error) reject(how)
      else resolve(how)
    }

    const unsubscribe = await conversations.subscribe(sessionId, take)
    const release = tools.lend(sessionId, { turn, hands, spokenTo: () => spokenTo.promise })
    const onAbort = () => {
      abort()
      if (!(turn.signal.reason instanceof Stopped)) return end(turn.signal.reason)
      const outside = lookAgain && told[0]?.itself
      const stopped = outside ? conversations.cancelOutside(sessionId, outside, [...asking.keys()].map((itemId) => items.get(itemId)!).filter(isAsked)) : conversations.cancel({ sessionId })
      stopped
        .then(() => (limited || outside ? end({ text: soFar }) : settle()))
        .catch((error) => console.error('stopping an agent failed', error))
      setTimeout(() => end({ text: soFar }), STOPPING).unref()
    }
    const leave = own.attend(sessionId)
    conversations.equip(sessionId, { changed: settle })
    try {
      // What Orca still holds of these words, since the agent was stopped or cut off before it had them, is told now and only
      // now. What somebody typed into the conversation itself stays where it is.
      const words = [...turn.lines.map((line) => spoken([line])), ...(turn.question ? [asked(turn.question)] : [])]
      if (turn.session !== undefined) await takeBack(({ body }) => words.some((one) => body.blocks.map(({ text }) => text).join('').includes(one)))
      turn.signal.throwIfAborted()
      turn.signal.addEventListener('abort', onAbort, { once: true })
      if (turn.unheard || itself !== undefined) await Promise.race([shown, over])
      if (itself !== undefined) {
        told.push(byItself(itself))
        listen()
        settle()
      } else if (isForNext() || !turn.unheard || !takeUp(turn.unheard)) begin()
      return await over
    } finally {
      ended = true
      clearTimeout(lookAgain)
      clearTimeout(makesWay)
      conversations.equip(sessionId, { changed: undefined })
      turn.signal.removeEventListener('abort', onAbort)
      for (const question of asking.values()) question.abort()
      letIn?.()
      for (const one of told) if (!one.here) one.words?.missed(new Error('the turn was over before the agent had this'))
      limited?.leave()
      unsubscribe()
      release()
      leave(items)
      if (!isForNext()) conversations.measure(sessionId, runsOn().model)
    }

    function begin(): void {
      void tell({
        // The record is named in the words, or Claude would ask leave to read it.
        text: async () => wordsFor(turn, spoken(turn.lines), isForNext() || conversations.handedFrom(sessionId) !== undefined ? await recordOf() : undefined),
        lines: turn.lines, reached, missed
      })
    }

    function recordOf(): Promise<string> {
      return (past ??= conversations.keepFile({ name: 'before.txt' }).then(({ path }) => path))
    }

    function reached(): void {
      hands.session(sessionId, maker())
      listen()
    }

    function listen(): void {
      hands.listen((lines) => (isForNext() ? Promise.reject(new Error('these words are for another maker\'s agent')) : new Promise((reached, missed) => speakInto(lines, reached, missed))))
    }

    /** Asked for once the one before is done and the next is there. */
    async function giveOver(journal: ConversationJournal): Promise<string> {
      const context = await journal.reads.continuationContext(), file = await recordOf(), { model } = runsOn()
      const { transcriptPath } = await writeContinuationContext({ context, journal, sessionId, wslDistro: null })
      if (transcriptPath) await copyFile(transcriptPath, file)
      const { text, about } = handOver({ before: turn.before(), items: context.items, excerpts: new Set(context.continued.map(({ itemId }) => itemId)), file, holds: conversations.holds(sessionId, model), failedAt: failedAt === Infinity ? undefined : failedAt })
      hands.handing(maker(), { from: conversations.handedFrom(sessionId) ?? maker(), to: maker(), model, ...about } satisfies TookOver)
      given = about.tokens
      return text
    }

    /** Whether a maker says that its model does not hold as much. Refused before any turn, Orca puts its own words in front of the maker's. */
    function isTooMuch(why: string, rows: readonly Item[] = [], turnItemId?: string): boolean {
      return [{ message: why }, { message: why.slice(why.indexOf(': ') + 2) }, ...rows.flatMap((row) => (row.turnScope?.turnItemId === turnItemId ? errorIn(row) : []))].some((error) => providerContextFullFailure(error))
    }

    /** The agent begins anew with these words, and with less of what came before for as long as there is less. What was refused can still be
     *  in its own record, so it is not enough to say less. */
    function giveLess(those: readonly Told[]): void {
      const before = failedAt
      failedAt = given ?? Infinity
      if (before !== undefined && failedAt >= before) return end(new Error(TOO_LONG))
      again(those, () => conversations.startOver(sessionId)).catch(stuck)
    }

    /** Takes back what nobody has yet and has it said anew, in the same order, as it has to be now. With `finish`, which ends the agent that
     *  was there, nobody has any of it. */
    async function again(those: readonly Told[], finish?: () => Promise<unknown>): Promise<void> {
      busy++
      try {
        const back = new Set((await takeBack(({ messageId }) => those.some(({ clientMessageId }) => clientMessageId === messageId))).map(({ messageId }) => messageId))
        await finish?.()
        const anew = those.filter(({ clientMessageId }) => finish || back.has(clientMessageId))
        // The rest is on its way by now.
        for (const one of those) one.to = target()
        if (finish) {
          told.length = 0
          answer.clear()
        } else for (const one of anew) told.splice(told.indexOf(one), 1)
        for (const { words } of anew) if (words) await tell(words)
      } finally {
        busy--
        settle()
      }
    }

    /** Whom words go to now, where that is not whoever is there. */
    function target(): string | undefined {
      return isForNext() ? JSON.stringify(runsOn()) : undefined
    }

    /** Orca waits for what the one before has to say once something it left running is over. Where all of that was stopped, some makers'
     *  agents have nothing to say, and it would wait for ever. */
    function isWaitedForInVain(): boolean {
      if (ended || turn.signal.aborted || busy || beside || !isForNext() || told[0]?.here !== false || placed(told[0]).kind !== 'unsent') return false
      const rows = [...items.values()].map(({ body }) => body)
      const since = Math.max(0, ...rows.map((body) => (body.kind !== 'turn' ? 0 : body.state === 'running' ? Infinity : (body.completedAt ?? 0))))
      const late = rows.flatMap((body) => (body.kind === 'message' ? body.blocks.filter(({ settledAt = 0 }) => settledAt > since) : []))
      return late.length > 0 && late.every(({ state }) => state === 'idle')
    }

    /** The words were not given to anybody. They go along with the next. */
    function stuck(error: unknown): void {
      console.error('an agent could not be ended', error)
      end(new Error(STUCK))
    }

    function missed(error: Error): void {
      if (!turn.signal.aborted) end(error)
    }

    /** After a restart Orca goes on by itself with what a limit had ended. Then the agent has the words and is told none of
     *  them again. */
    function takeUp(unheard: readonly Line[]): boolean {
      const rows = [...items.values()]
      const begin = rows.findLastIndex(({ body }) => body.kind === 'message' && body.role === 'user' && !isGoingOn(body))
      const turns = rows.slice(begin + 1).filter(({ body }) => body.kind === 'turn' && body.state !== 'running')
      const last = turns.at(-1)
      const root = turns.findLast(({ itemId }) => failureOf(rows, itemId) === LIMITED)
      if (!last || !root || (last !== root && failureOf(rows, last.itemId) !== SIGNED_OUT)) return false
      // Daoris was closed as Orca had just said so to it.
      const on = goneOn(last.itemId, root.itemId)
      if (on && !turnOf(placed(on))) return false
      for (const { itemId } of turns) answer.set(itemId, answerIn(rows, itemId))
      soFar = wholeOf(answer)
      later = unheard
      if (!later.length) reached()
      hold(root.itemId, last.itemId, structuredAgentSessionTurnFailureLine(rows, last.itemId) ?? `${maker()} could not finish`, failureOf(rows, last.itemId))
      settle()
      return true
    }

    function takeBack(matches: Parameters<typeof withdrawUnsettledQueuedMessages>[2]['matches']) {
      return withdrawUnsettledQueuedMessages(getStructuredAgentSessionHost()!, sessionId, { matches })
    }

    /** One message is with Orca before the next is looked at. This can take seconds, and the person can stop it meanwhile or think better of
     *  whom the words are for. So nothing that they can change is looked at before, and whether it is wanted at all only when nothing is waited
     *  for any more. */
    function inLine(hand: () => Promise<void>): Promise<void> {
      const done = Promise.race([line.then(() => conversations.ready(sessionId)), aborted]).then(hand)
      line = done.catch(() => {})
      return done
    }

    async function hand(text: string, pictures: readonly string[] = [], to?: RunsOn): Promise<Pick<Told, 'clientMessageId' | 'fingerprint'>> {
      const { clientMessageId } = await conversations.send({ sessionId, text, pictures, ...(to && { to }) })
      return { clientMessageId, fingerprint: agentSessionSendBodyFingerprint(sessionId, structuredAgentSessionSendBody(text, pictures.map((path) => ({ path })))) }
    }

    async function tell(words: Words): Promise<void> {
      busy++
      try {
        await inLine(async () => {
          const to = target(), text = await words.text(), pictures = picturesIn(words.lines)
          if (ended || turn.signal.aborted) throw new Error('the turn is over')
          told.push({ ...(await hand(text, pictures, runsOn())), here: false, words, ...(to && { to }) })
        })
      } catch (error) {
        words.missed(error as Error)
      } finally {
        busy--
        limited?.judge()
        settle()
      }
    }

    function placed(one: Told): ReturnType<typeof structuredAgentSessionSendTurn> {
      const turnRow = (rows: readonly Item[], which: (row: Item, turn: TurnState) => boolean) => rows.flatMap((row) => (row.body.kind === 'turn' && which(row, row.body) ? { itemId: row.itemId, turn: row.body as TurnState } : [])).at(-1)
      if (one.itself !== undefined) {
        const found = turnRow(own.rowsOf(items), ({ itemId }) => itemId === one.itself)
        return found ? { kind: 'turn', ...found } : { kind: 'none' }
      }
      const rows = [...items.values()]
      const at = structuredAgentSessionSendTurn({ items: rows, submissions: [...submissions.values()] }, one)
      if (at.kind !== 'shared' || at.turn) return at
      // Orca meant it for the turn that was running, and says no more than that. The agent may have taken it up in the next, which
      // is named after what the agent calls it.
      const sent = [...submissions.values()]
      const { providerItemId } = sent.findLast(({ queuedMessageId }) => queuedMessageId === one.clientMessageId) ?? submissions.get(one.clientMessageId) ?? {}
      return { ...at, turn: providerItemId ? turnRow(rows, (_, { userItemId }) => userItemId === providerItemId) : undefined }
    }

    function byItself(itself: string): Told {
      itsOwn.add(itself)
      return { clientMessageId: '', fingerprint: '', here: true, itself }
    }

    /** An agent does one thing after another, so what it goes into by itself meanwhile comes before the words it has not taken yet.
     *  A colleague gets the answer to their question and nothing else: for the rest the seat takes a turn after this one. */
    function takeOwn(): void {
      if (limited || !(turn.question || told.length)) return
      for (const itself of own.untaken(own.rowsOf(items))) {
        if (turn.question) {
          own.call(turn.seat, itself)
          continue
        }
        own.take(itself)
        const at = told.findIndex(({ here }) => !here)
        told.splice(at < 0 ? told.length : at, 0, byItself(itself))
      }
    }

    function turnOf(at: ReturnType<typeof placed>) {
      return at.kind === 'turn' ? at : at.kind === 'shared' ? at.turn : undefined
    }

    /** What Orca said to the agent to have it go on after that turn, once something came of it. */
    function goneOn(itemId: string, root: string): Told | undefined {
      const rows = [...items.values()]
      const since = rows.slice(rows.findIndex((row) => row.itemId === itemId) + 1 || rows.length)
      const words = new Set(since.flatMap(({ itemId, body }) => (isGoingOn(body) ? itemId : [])))
      return [...submissions.values()]
        .filter(({ clientMessageId }) => words.has(agentJournalSubmissionKey(clientMessageId)))
        .map(({ clientMessageId, payloadFingerprint }): Told => ({ clientMessageId, fingerprint: payloadFingerprint, here: true, root }))
        .find(cameOf)
    }

    /** Whether something came of a message, if only that nobody took it. */
    function cameOf(one: Told): boolean {
      return !!turnOf(placed(one)) || ['refused', 'none'].includes(placed(one).kind)
    }

    /** Whether the agent drops what it is doing to hear the person. Orca declares it of those it can only cancel. Claude it
     *  declares to be as Codex, whose words join the turn, yet it sends them to end the running step, and says so nowhere but
     *  where it sends them (`priority: 'now'` in its claude-structured-dispatch.ts). So Claude is named here. */
    function dropsItsWork(): boolean {
      const { adapter, agents } = getStructuredAgentSessionHost()!.deps
      return maker() === 'claude' || (adapter.steeringMode?.(sessionId) ?? agents.capabilities(maker())?.steering) === 'queue'
    }

    /** The agent waits for no colleague until what this gives back is called. */
    function letOff(): () => void {
      const now = spokenTo
      now.resolve()
      return () => {
        if (spokenTo === now) spokenTo = Promise.withResolvers()
      }
    }

    /** An agent that goes on with its work reads the words at its next step. They have to be there by then, so it is let off
     *  waiting for a colleague only once it has been given them, and until it has read them. One that drops its work takes what
     *  it dropped for refused, so there the room's own tools come to an end first. */
    function speakInto(lines: readonly Line[], reached: () => void, missed: (error: Error) => void): void {
      const text = () => spoken(lines)
      let waitAgain = () => {}
      if (!dropsItsWork()) {
        let timer: NodeJS.Timeout | undefined
        const then = <How extends unknown[]>(tell: (...how: How) => void) => (...how: How) => {
          clearTimeout(timer)
          waitAgain()
          tell(...how)
        }
        const given = () => {
          timer = setTimeout(() => {
            waitAgain = letOff()
            timer = setTimeout(waitAgain, YIELDING)
          }, ARRIVING)
        }
        return void tell({ text, lines, given, reached: then(reached), missed: then(missed) })
      }
      let forLeave = false
      const timer = setTimeout(() => letIn?.(true), YIELDING)
      letIn = (late = false) => {
        const rows = [...items.values()].map(({ body }) => body)
        const atWork = !ended && rows.some((body) => body.kind === 'tool-call' && body.state === 'running' && isOwnCall(body.name, body.input))
        if (atWork) {
          // Orca lets nothing in while the agent waits for leave, so that time does not count.
          const waited = forLeave
          forLeave = [...items.values()].some(isAsked)
          if (waited || forLeave) timer.refresh()
          if (forLeave || !late) return
        }
        clearTimeout(timer)
        letIn = undefined
        waitAgain()
        const cut = 'If this cuts off a question to a colleague or something you were remembering, nobody has refused it. Do it again.'
        void tell({ text: () => (atWork ? `${cut}\n\n${text()}` : text()), lines, reached, missed })
      }
      waitAgain = letOff()
      letIn()
    }

    /** The agent is done with all it had. What has not reached it is taken back and gets a turn of its own, unless Orca has let
     *  it go by now. So does what went into its turn too late to be read there. */
    async function pass(error?: Error): Promise<void> {
      if (!error && later.length && !turn.signal.aborted) {
        const lines = later
        later = []
        return tell({ text: () => spoken(lines), lines, reached, missed })
      }
      if (told.length) {
        busy++
        const back = await takeBack(({ messageId }) => told.some((one) => one.clientMessageId === messageId))
        busy--
        if (ended) return
        const gone = new Set([...held, ...back.map(({ messageId }) => messageId)])
        for (const one of [...told]) {
          if (one.here || !(gone.has(one.clientMessageId) || turn.signal.aborted || placed(one).kind === 'none')) continue
          told.splice(told.indexOf(one), 1)
          one.words?.missed(error ?? new Error('the turn was over before the agent had this'))
        }
      }
      const text = spokenOf()
      if (!told.length && !busy) return end(error ?? { text, choice: chosen([...answer.values()].at(-1) ?? '', turn.question?.options) })
      hands.answered(error?.message ?? text, error && true)
      answer.clear()
      soFar = ''
      settle()
    }

    /** An agent that only took note of something by itself has nothing to tell. */
    function spokenOf(): string | undefined {
      const isNothing = answer.size > 0 && [...answer].every(([itemId, words]) => !words && itsOwn.has(itemId) && !didWork(own.rowsOf(items), itemId))
      return isNothing ? undefined : wholeOf(answer)
    }

    /** Why the agent could not go on, and where it was not signed in, as whom the person has to sign in again. */
    function reasonOf(kind: string | undefined, line: string): string {
      const account = kind === SIGNED_OUT ? conversations.accountOf(sessionId) : undefined
      return account ? `Sign in to ${account} again: ${line}` : line
    }

    /** A limit ended the agent's turn, `root`. Orca goes on with it on the next account that has room, or when one has again, so
     *  it is not over, unless Orca says that it will not. The next account may not be signed in, and then Orca looks further:
     *  `itemId` is what came of that. */
    function hold(root: string, itemId: string, why: string, kind?: string): void {
      let said: number | null | undefined
      const say = (until: number | null) => {
        if (until !== said) waiting({ room: turn.room, seat: turn.seat, session: sessionId, waits: { maker: maker(), until: (said = until) } }, goOn)
      }
      let unfollow = () => {}
      const here: NonNullable<typeof limited> = (limited = {
        root,
        itemId,
        judge: () => void judge().catch(end),
        leave() {
          limited = undefined
          unfollow()
          if (said !== undefined) waiting({ room: turn.room, seat: turn.seat, session: sessionId, waits: null })
        }
      })
      /** In the words that Orca has it go on with. By then the person may have stopped it, wanted another maker's or said something else, which
       *  stands for it then. What they say from here on comes after it, as where Orca goes on by itself. */
      async function goOn(): Promise<void> {
        busy++
        try {
          await inLine(async () => {
            const isWanted = (await conversations.goesOn(sessionId, root)) === 'later'
            if (!isWanted || limited !== here || here.on || ended || turn.signal.aborted || isForNext()) return
            here.on = { ...(await hand(NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE)), here: true, root }
          })
        } finally {
          busy--
          here.judge()
          settle()
        }
      }
      async function judge(): Promise<void> {
        const goesOn = await conversations.goesOn(sessionId, root)
        if (limited !== here || here.on || ended || turn.signal.aborted || goesOn === 'now') return
        if (goesOn === 'later') return say(said ?? null)
        // Orca does not go on with it where the agent was told something since, and that stands for what the limit left
        // unanswered. While it is on its way nothing can be said yet: this is asked again once it is there.
        if (busy) return
        here.leave()
        if (told.length) return settle()
        const reason = reasonOf(kind, why)
        // Once this is told, nobody listens any more. Signed in to again, the account would have Orca go on all the same.
        await conversations.cancel({ sessionId }).catch((error) => console.error('an agent may go on by itself', error))
        if (turn.signal.aborted) return end({ text: soFar })
        await pass(new Error(reason))
      }
      unfollow = conversations.onStatus(({ sessionId: of, status, usageLimitContinue: wait }) => {
        if (of !== sessionId || limited !== here) return
        if (wait?.turnItemId !== root) {
          if (status !== 'idle') return
          if (said) say(null)
          return here.judge()
        }
        if (wait.state === 'scheduled') say(Math.min(wait.switchResetAt ?? Infinity, wait.continueAt ?? wait.resetsAt))
        else here.judge()
      })
      hands.sign(true)
      here.judge()
    }

    function take(event: ConversationEvent): void {
      if (event.type === 'end') return end(new Error('the conversation was closed'))
      takeRows(items, event)
      if ('page' in event) {
        submissions.clear()
        // Read once all of it is in.
        show()
      }
      const news = 'page' in event ? event.page : event.batch
      for (const submission of news.submissions) submissions.set(submission.clientMessageId, submission)
      if (event.backgroundTasks !== undefined) beside = event.backgroundTasks?.children?.some(({ settledAt }) => settledAt === undefined) ?? false
      if (event.queuedMessages !== undefined) {
        held = new Set(event.queuedMessages?.flatMap(({ messageId, state, paused, queuePaused }) => (state === 'returned' || paused || queuePaused ? messageId : [])))
      }
      hands.sign(limited !== undefined || [...items.values()].some(({ body }) => body.kind === 'tool-call' && body.state === 'running'))
      for (const item of news.items) {
        if (item.body.kind === 'approval' || item.body.kind === 'question') prompted(item, item.body)
      }
      // Somebody took the conversation back to before it, or it is only too long ago to be among the rows.
      if (limited && !items.has(limited.itemId)) limited.judge()
      letIn?.()
      settle()
    }

    /** Looks at the first of what the agent was told and has not dealt with: whether it has it, and what came of it. */
    function settle(): void {
      if (ended) return
      takeOwn()
      const given = new Set([...submissions.values()].flatMap(({ clientMessageId, queuedMessageId, handedOverAt }) => (handedOverAt ? [clientMessageId, queuedMessageId] : [])))
      for (const one of told) {
        if (!given.has(one.clientMessageId)) continue
        one.words?.given?.()
        if (one.words) one.words.given = undefined
      }
      const rows = own.rowsOf(items)
      const running = [...items.values()].some(({ body }) => body.kind === 'turn' && body.state === 'running')
      if (limited) {
        // The agent goes on with Orca's own words to it, or with something it was told meanwhile. Those stand for what the limit
        // left unanswered.
        const on = limited.on ?? goneOn(limited.itemId, limited.root)
        if (!(on && cameOf(on)) && !told.some((one) => turnOf(placed(one)))) return
        if (on) told.unshift(on)
        limited.leave()
      }
      const first = told[0]
      if (busy) return
      // Stopped before anybody had any of it.
      if (!first) return turn.signal.aborted ? end({ text: soFar }) : undefined
      // The person has thought better of whom they are for, or of what that one may do.
      const stale = told.filter((one) => !one.here && one.to !== target() && placed(one).kind === 'unsent')
      if (stale.length) return void again(stale).catch(end)
      if (isWaitedForInVain()) makesWay ??= setTimeout(() => {
        makesWay = undefined
        if (isWaitedForInVain()) again(told.filter(({ here }) => !here), () => conversations.end(sessionId)).catch(stuck)
      }, WAKING)
      const at = placed(first)
      const its = turnOf(at)
      const waits = at.kind === 'pending' || (at.kind === 'unsent' && !held.has(first.clientMessageId) && !turn.signal.aborted)
      const open = its ? its.turn.state === 'running' : waits || (at.kind === 'shared' && running)
      // What went into the same turn of the agent's. Once that is over, what is in its next has to wait until this answer is in
      // the room, or it would count as answered too.
      const together = its ? told.filter((one) => turnOf(placed(one))?.itemId === its.itemId) : at.kind === 'shared' ? [first] : []
      for (const one of open ? told.filter((one) => ['turn', 'shared'].includes(placed(one).kind)) : together) {
        if (!one.here) one.words?.reached()
        one.here = true
      }
      if (its) answer.set(its.itemId, answerIn(untoldOf(rows, its), its.itemId))
      const text = wholeOf(answer)
      if (text && text !== soFar) writing({ room: turn.room, seat: turn.seat, session: sessionId, text: (soFar = text) })
      clearTimeout(lookAgain)
      lookAgain = open && its && !items.has(its.itemId) ? setTimeout(settle, 500) : undefined
      if (open) return

      let why: string | undefined
      let kind: string | undefined
      told.splice(0, together.length)
      if (its) {
        own.told(its.itemId)
        // The words are for another maker's agent, who is to know of it.
        if (told.length && first.itself !== undefined && isForNext()) {
          const said = spokenOf()
          if (said) hands.says(said)
          answer.clear()
          soFar = ''
          return settle()
        }
        // It is not over while what it was called on for is to come: that is told together with what the agent did by itself before.
        if (told.some((one) => one.words?.reached === reached)) return settle()
        // Nor is it where it was ended only to take the words that come next.
        if (told.length && (its.turn.steered || isForNewMode(its.itemId))) {
          answer.delete(its.itemId)
          tellMeanwhile(untoldOf(rows, its), its.itemId)
          return settle()
        }
        const cut = its.turn.state !== 'completed' && !its.turn.steered
        if (cut || its.turn.outcome === 'failure') {
          why = structuredAgentSessionTurnFailureLine(rows, its.itemId) ?? `${maker()} ${cut ? 'was cut short' : 'could not finish'}`
          kind = failureOf(rows, its.itemId)
          if (first.words && !turn.signal.aborted && isTooMuch(why, rows, its.itemId)) return giveLess([...together, ...told])
          if (!turn.signal.aborted && kind === LIMITED) return hold(its.itemId, its.itemId, why)
          if (!turn.signal.aborted && kind === SIGNED_OUT && first.root) return hold(first.root, its.itemId, why, kind)
        }
      } else if (at.kind !== 'shared') {
        why = (at.kind === 'refused' && structuredAgentSessionRefusalLine(at.rejection, maker())) || `${maker()} did not take the message`
        kind = at.kind === 'refused' ? readAgentSessionFailureFact(at.rejection)?.kind : undefined
        if (!turn.signal.aborted && isTooMuch(why)) return giveLess([...told])
        if (!turn.signal.aborted && kind === NO_AUTO && modeWith(maker(), 'auto') === 'auto') return void again([...told], () => conversations.withoutAuto(sessionId)).catch(end)
        if (at.kind !== 'unsent') told.shift()!.words?.missed(new Error(why))
        if (!turn.signal.aborted && kind === SIGNED_OUT && first.root) return hold(first.root, agentJournalSubmissionKey(first.clientMessageId), why, kind)
      }
      pass(why === undefined || turn.signal.aborted ? undefined : new Error(reasonOf(kind, why))).catch(end)
    }

    /** The rows of a turn that the room has nothing of yet. What the agent had said when more words came into the turn is an answer of its
     *  own, and is told as soon as it goes on: until then it may still be writing it. */
    function untoldOf(rows: readonly Item[], { itemId, turn: { state } }: { itemId: string; turn: TurnState }): readonly Item[] {
      const isIts = ({ turnScope, agentId }: Item) => turnScope?.turnItemId === itemId && !agentId
      const isWords = (row: Item) => isIts(row) && row.body.kind === 'message' && row.body.role === 'user'
      for (;;) {
        const rest = rows.slice(rows.findIndex((row) => row.itemId === toldTo) + 1), at = rest.findIndex(isWords)
        if (at < 0 || (state === 'running' && !rest.slice(at).some((row) => isIts(row) && !isWords(row) && row.body.kind !== 'status'))) return rest
        toldTo = rest[at]!.itemId
        tellMeanwhile(rest.slice(0, at), itemId)
      }
    }

    /** What it said after its last step, in however many pieces, and where that is nothing the last it said. Where it is to decide it is
     *  the last piece alone, for that begins with what it chose. */
    function answerIn(rows: readonly Item[], turnItemId: string): string {
      const { prose, botProse } = structuredAgentSessionTurnReply(rows, turnItemId)
      return turn.question?.options ? prose : botProse || prose
    }

    /** What it only says on the way to its next step is no answer, as Orca has it. */
    function tellMeanwhile(rows: readonly Item[], turnItemId: string): void {
      const { botProse } = structuredAgentSessionTurnReply(rows, turnItemId)
      if (botProse) hands.says(botProse, true)
      soFar = ''
    }

    /** Whether what the agent may do was changed in the middle of that turn. Orca ends it then as the next words come, which are for one
     *  that goes by the new mode. */
    function isForNewMode(turnItemId: string): boolean {
      return [...items.values()].some(({ body, turnScope }) => body.kind === 'status' && turnScope?.turnItemId === turnItemId && readAgentPermissionNextMessageFrame(body.providerFrame))
    }

    function prompted(item: Item, body: Approval | Question): void {
      if (body.resolution.state !== 'pending') return asking.get(item.itemId)?.abort()
      if (asking.has(item.itemId)) return
      const withdrawn = new AbortController()
      asking.set(item.itemId, withdrawn)
      const settled = body.kind === 'approval' ? approve({ ...item, body }, withdrawn.signal) : choose(body, withdrawn.signal)
      settled
        .then((fields) => conversations.respond(body.kind, { sessionId, itemId: item.itemId, expectedRevision: items.get(item.itemId)!.revision, ...fields }))
        .catch((error) => {
          if (!withdrawn.signal.aborted && !turn.signal.aborted) console.error('an answer did not reach the agent', error)
        })
    }

    async function approve(item: Item & { body: Approval }, signal: AbortSignal) {
      const { title, toolName, description, decisionReason: reason, detail: shown, options, personOnly, declineFeedback } = item.body
      const once = (intent: PromptOption['intent']) => options.find((option) => option.intent === intent)?.id
      // What these tools may do is decided where they are carried out.
      if (!personOnly && isAboutOwnTool(item, items.values())) return { optionId: once('allow_once') }
      const call = askedAbout(item, items.values())
      const what = call.command ?? description
      const refusals = options.filter(({ intent }) => !intent?.startsWith('allow')).map(({ id }) => id)
      const only = call.certain ? call.calls[0] : undefined
      const leave: Detail = { kind: 'leave', tool: toolName ?? only?.name, reason, ...call, file: toolFilePath(only?.input) ?? undefined, ...(call.certain ? {} : { shown }), refusals }
      const { choice, text } = await hands.raise(
        {
          text: what === undefined || what === title ? title : `${title} ${what}`,
          detail: leave,
          mark: item.itemId,
          options: options.map(({ id, label, intent }) => ({ id, label, ...(intent === 'allow_once' || intent === 'reject_once' ? {} : { lasting: true as const }) })),
          personOnly
        },
        signal
      )
      // Words instead of a choice are no permission.
      const optionId = choice ?? once('reject_once')
      return { optionId, ...(text && declineFeedback && optionId === once('reject_once') ? { feedback: text } : {}) }
    }

    async function choose({ question, questions, options, freeTextQuestionId }: Question, signal: AbortSignal) {
      const asked = questions ?? [{ id: 'q1', question, options, freeTextQuestionId }]
      const answers = []
      for (const one of asked) {
        const detail: Detail = { kind: 'choice', open: Boolean(one.freeTextQuestionId) }
        const wanted = { text: one.question, detail, ...(one.options.length ? { options: one.options.map(({ id, label }) => ({ id, label })) } : {}) }
        let settled: Settled
        // Where the agent takes only what it offered, words of one's own are no answer to it.
        do settled = await hands.raise(wanted, signal)
        while (settled.choice === undefined && !(settled.text && one.freeTextQuestionId))
        answers.push({ questionId: one.id, ...(settled.choice === undefined ? { optionIds: [], other: settled.text } : { optionIds: [settled.choice] }) })
      }
      return { answers }
    }
  }

  async function open({ folder, room }: Turn, { maker: agent, model, effort, permissions }: RunsOn, equipment: Equipment): Promise<string> {
    const workspace = folder ?? roomFolder(data, room)
    mkdirSync(workspace, { recursive: true })
    const { sessionId } = await conversations.create({ agent, workspace, model, effort, permission: modeWith(agent, permissions) }, equipment)
    return sessionId
  }
}

/** What an agent can be shown. Anything else it opens itself. */
const PICTURE = /\.(png|jpe?g|gif|webp)$/i

/** Where the work of a room goes that belongs to no project, or to one without a folder. */
export const roomFolder = (data: string, room: number): string => join(data, 'rooms', String(room))

/** The two reasons why Orca goes on with an agent on another account. */
const LIMITED = 'usageLimitReached'
const SIGNED_OUT = 'notSignedIn'
/** What its maker said as it failed, in the maker's own frame. */
function errorIn({ body }: Item): { code?: unknown; message?: unknown; status?: unknown }[] {
  if (body.kind !== 'status' || !body.providerFrame?.payload) return []
  try {
    const { error, result, api_error_status: status } = JSON.parse(body.providerFrame.payload.head), info = error?.codexErrorInfo
    return [{ status, message: error?.message ?? result, code: typeof info === 'object' && info ? Object.keys(info)[0] : info }]
  } catch {
    return []
  }
}
const failureOf = (rows: readonly Item[], turnItemId: string): string | undefined => structuredAgentSessionTurnFailure(rows, turnItemId)?.kind
/** Whether it is what Orca says to an agent to have it go on after that. */
const isGoingOn = (body: Item['body']): boolean => body.kind === 'message' && body.blocks[0]?.text === NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE

const wholeOf = (answer: Iterable<readonly [unknown, string]>): string => [...answer].map(([, words]) => words).filter(Boolean).join('\n\n')

function wordsFor({ remembered, resumed, begun, question }: Turn, spoken: string, past?: string): string {
  return [
    past && `[The record of what came before, to look things up in: ${past}]`,
    resumed && `Daoris was closed in the middle of ${begun === undefined ? 'what follows' : 'what you were doing by yourself'}. Go on where you stopped, and do nothing again that is done.`,
    list('What you remember now, each with its number:', remembered.filter(({ gone }) => !gone)),
    list('Taken back or put another way since you were last told. None of it holds any more:', remembered.filter(({ gone }) => gone)),
    spoken,
    question && asked(question)
  ].filter(Boolean).join('\n\n')
}

const list = (title: string, those: Turn['remembered']) => those.length > 0 && [title, ...those.map(({ id, text }) => `[${id}] ${text}`)].join('\n')

function asked({ from, text, options, detail }: NonNullable<Turn['question']>): string {
  const words = `${from} asks you: ${text}`
  if (!options) return words
  const open = options.filter(({ lasting }) => !lasting).map(({ label }) => label)
  const decide = `This is yours to decide. Begin with a line that is nothing but one of these: ${open.join(' / ')}. Then say why. If the person should decide it, say why without such a line.`
  const about = detail as Detail | undefined
  return [words, ...(about?.kind === 'leave' ? inFull(about) : []), decide].join('\n\n')
}

/** All that leave is asked for, in words. A text too long to read is cut where it stands, and says so. */
function inFull({ reason, certain, calls, shown }: Leave): string[] {
  const readable = (_: string, value: unknown) =>
    typeof value === 'string' && value.length > READABLE
      ? `${truncateWithoutSplittingSurrogatePair(value, READABLE)}\n[Cut here, after ${READABLE} of ${value.length} characters. The person is shown all of it: if the rest matters, leave it to them.]`
      : value
  return [
    reason && `Why it has to ask: ${reason}`,
    shown && String(readable('', shown)),
    !certain && calls.length > 0 && 'Its maker does not say which call this is about. These are under way:',
    ...calls.map(({ name, input }) => `${name} ${JSON.stringify(input, readable, 2)}`)
  ].filter((part): part is string => Boolean(part))
}

/** The option the first line names, and only if it says nothing else. */
function chosen(text: string, options: readonly Option[] | undefined): string | undefined {
  const plain = (words: string) => words.replace(/[*_`"'.。:：]/g, '').trim().toLowerCase()
  const first = plain(text.trim().split('\n', 1)[0]!)
  return options?.find(({ id, label }) => plain(label) === first || plain(id) === first)?.id
}
