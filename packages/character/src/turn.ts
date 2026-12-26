import type { Clock, Draft, Id, Kernel, Message, Question } from '@daoris/kernel'
import { get, isPerson, nameOf, roleOf, seatsIn, waitsFor, type RunsOn } from './cast.ts'
import { introduce } from './introduce.ts'
import { Stopped, type Answer, type Asked, type Before, type Colleague, type Hands, type Line, type Memory, type Owner, type Reply, type RunTurn, type Turn } from './outside.ts'

/** How long an agent may give no sign, with none of its commands running, before what others asked it goes to the next. One
 *  that thinks hard can be silent for minutes. After longer than this, whoever waits is better served by the person. */
export const SILENCE = 10 * 60_000

export interface Said {
  /** Empty where somebody finished without a word. */
  text: string
  /** Whom the words are for. Left out, the person's are for everybody there, and anybody else's call on nobody. */
  to?: readonly Id[] | undefined
  /** What the person put with the words, by its path. */
  files?: readonly string[] | undefined
  /** The words say why a turn came to nothing. */
  failed?: true | undefined
  /** They are as far as it had got when the person stopped it. */
  stopped?: true
  /** It said this before it had words that came in the middle of its turn, and goes on with those. */
  goesOn?: true | undefined
  /** The person's words the one who was stopped had not got yet, by their numbers. It gets them with the next that call on it. */
  unheard?: readonly number[]
  /** Another maker's agent took over here, and this is what the maker's side says of it. There are no words then. */
  handed?: unknown
}

export interface Workplace {
  kernel: Kernel
  clock: Clock
  run: RunTurn
  memory: Memory
  runsOn(seat: Id): RunsOn
  /** The questions nobody had answered yet when Daoris started. Whoever asked them never heard the answer. */
  leftOpen: ReadonlySet<number>
  /** Who has something to answer, or is at it. */
  atWork: Set<Id>
  /** Somebody has dealt with all there was. */
  rested(seat: Id): void
  /** When Daoris started. What an agent had begun by itself before that was cut off. */
  started: number
  closing: AbortSignal
}

export interface RunningTurn {
  /** The message it is answering. */
  readonly call: number
  /** Settles once what came of it is written. */
  readonly over: Promise<void>
  /** More calls on the seat. The person's words go into the turn. */
  hear(): void
  /** The person stopped it with the message of this number. */
  stop(by: number): void
}

export function isSaidTo(kernel: Kernel, seat: Id, { kind, from, body }: Message): boolean {
  if (kind !== 'said') return false
  const { to } = body as Said
  return to ? to.includes(seat) : isPerson(kernel, from)
}

/** A seat calls on itself once its agent has gone to work without having been called on. */
export const BEGINS = 'begins'
export interface Begins { begun: string }

const alike = (one: Asked, other: Asked): boolean => JSON.stringify([one.text, one.detail]) === JSON.stringify([other.text, other.detail])
/** Whether it is what one asked a colleague, and not something the maker's side wants decided before it goes on. */
const isAside = ({ message }: Question): boolean => !('options' in (message.body as object) || 'detail' in (message.body as object))

/** `knows` knows their own words. */
function lineOf(kernel: Kernel, { kind, from, body, refused }: Message, knows?: Id): Line | undefined {
  const { text, to, files, stopped, failed } = body as Said
  const note = stopped ? '(stopped by the person)' : failed ? '(failed)' : ''
  if (kind !== 'said' || refused !== undefined || !note && !text && !files || !note && from === knows) return undefined
  return { from: nameOf(kernel, from), text: [text, note].filter(Boolean).join(' '), ...to && { to: to.map(id => nameOf(kernel, id)) }, ...files && { files } }
}

/** What was asked, and what came back. */
function linesOf(kernel: Kernel, { message, put, ending }: Question): Line[] {
  const { text, options } = message.body as Asked
  const lines: Line[] = [{ from: nameOf(kernel, message.from), text, to: [nameOf(kernel, put[0]!.about)] }]
  if (ending?.kind !== 'answer') return lines
  const answer = ending.body as Answer
  const chosen = options?.find(({ id }) => id === answer.choice)?.label
  return [...lines, { from: nameOf(kernel, ending.from), text: [chosen, answer.text].filter(Boolean).join('. ') }]
}

/** What the agent of a seat has heard, asked and been asked, for one of another maker that takes over. `brought` it gets beside this. */
export function beforeOf(kernel: Kernel, seat: Id, told = get(kernel, 'seat', seat).session?.told ?? 0, brought: readonly number[] = []): Before {
  const { room, out = [] } = get(kernel, 'seat', seat)
  const said = kernel.messages(room).filter(({ seq, from }) => (seq <= told || from === seat) && !brought.includes(seq)).map(message => ({ at: message.at, line: lineOf(kernel, message) }))
  const exchanged = seatsIn(kernel, room).flatMap(({ id }) => kernel.questions({ from: id }))
    .filter(one => isAside(one) && one.ending?.kind === 'answer' && [one.message.from, one.put[0]!.about].includes(seat) && !out.includes(one.seq))
    .flatMap(one => linesOf(kernel, one).map((line, nth) => ({ at: (nth ? one.ending! : one.message).at, line })))
  return {
    lines: [...said, ...exchanged].flatMap(({ at, line }) => line ? { at, ...line } : []).sort((one, other) => one.at - other.at),
    out: out.map(seq => kernel.question(seq)).filter(({ ending }) => !ending).flatMap(one => linesOf(kernel, one)),
  }
}

/** Deals with the first of `calls`. Where that is the person's word, with all they have said by then, and with what they say
 *  meanwhile; a colleague's question is answered alone. The answer to what the seat asked in a turn before calls on it too, and comes
 *  along with whatever else does. Whatever it has dealt with it takes out of `calls`. `cutOff` is the message that was being
 *  answered when Daoris was closed.
 *
 *  Two things are kept apart for each of the person's words. Whether the agent has it: until then it is told again, whatever
 *  happened (`session.told`). And whether the room has the answer, a failure or a stop included: until then the word calls on
 *  the seat again after a restart (what the seat has committed). */
export function beginTurn(seat: Id, calls: Message[], cutOff: number | undefined, { kernel, clock, run, memory, runsOn, leftOpen, started, closing }: Workplace): RunningTurn {
  const me = kernel.consumer(seat)
  const mine = get(kernel, 'seat', seat), { room, companion, session } = mine
  const { project: projectId } = get(kernel, 'room', room)
  const project = projectId === undefined ? undefined : get(kernel, 'project', projectId)
  const role = roleOf(kernel, mine)
  const question = calls[0]!.asks === undefined ? undefined : kernel.question(calls[0]!.asks)
  const { begun } = calls[0]!.kind === BEGINS ? calls[0]!.body as Begins : {} as Partial<Begins>
  const opening = question || begun !== undefined || !words().length ? [calls[0]!] : words()
  const opener = opening.at(-1)!
  let call = opening[0]!
  /** The last it has been given to answer. */
  let given = opener
  let sessionId = session?.id
  /** The agent has all of the room up to this message. */
  let told = session?.told ?? 0
  /** As of when it was told what is remembered, and as of when this turn tells it, where it does. */
  let knows = session?.knows, telling: number | undefined
  /** Whose agent has the words of this turn, once one has. Until then they are for whomever the person wants. */
  let by = begun !== undefined || call.seq <= told ? role.maker : undefined
  const resumed = cutOff === call.seq || (begun !== undefined ? call.at < started : !question && call.ends === undefined && call.seq <= told)
  const missed = resumed ? asked().filter(({ seq }) => leftOpen.has(seq)) : []
  /** The questions whose answers come along with this turn, and those whose answers the agent has. */
  const brought: number[] = []
  const heard = new Set<number>()
  /** How many answers the agent stands still for. */
  let awaiting = 0
  const stopping = new AbortController()
  const ending = AbortSignal.any([closing, stopping.signal])
  let stoppedBy = 0
  let take: ((lines: readonly Line[]) => Promise<void>) | undefined
  let taking = false
  let taken = Promise.resolve()
  let sign = { at: clock.now(), busy: false }
  let cancelCheck = clock.wake(sign.at + SILENCE, check)

  dealtWith(opening)
  kernel.describe(seat, { turn: call.seq })
  return { get call() { return call.seq }, over: work(), hear, stop }

  function words(): Message[] {
    return calls.filter(({ kind, asks }) => kind === 'said' && asks === undefined)
  }

  function dealtWith(messages: readonly Message[]): void {
    calls.splice(0, calls.length, ...calls.filter(message => !messages.includes(message)))
  }

  function asked(): Question[] {
    return kernel.questions({ from: seat, after: call.seq }).filter(({ message }) => message.re === call.seq)
  }

  /** Another maker's agent has the seat by now, and begins once the one that has these words is done. */
  function isGivenOn(): boolean {
    return by !== undefined && runsOn(seat).maker !== by
  }

  async function work(): Promise<void> {
    let conclude: () => void
    try {
      const reply = await run(await prepare(), hands())
      conclude = () => stoppedBy ? stopHere(reply.text ?? '') : tell(reply)
    } catch (error) {
      closing.throwIfAborted()
      const why = error instanceof Error ? error.message : String(error)
      conclude = () => stoppedBy ? stopHere(error instanceof Stopped ? '' : why) : giveUp({ text: why, failed: true })
    } finally {
      cancelCheck()
    }
    take = undefined
    await taken
    kernel.atomically(() => {
      // Stopped so that another maker's agent can begin, it leaves to that one what it had asked.
      const isDropped = stoppedBy > 0 && !isGivenOn()
      for (const one of kernel.questions({ from: seat, open: true })) if (isDropped || !isAside(one)) me.withdraw(one.seq)
      conclude()
      keep()
      dealtWith(calls.filter(({ ends }) => ends !== undefined && heard.has(ends)))
    })
  }

  function out(): readonly number[] {
    return get(kernel, 'seat', seat).out ?? []
  }

  /** An answer is not among what a reader reads, so there is no place to keep for one. */
  function keep(): void {
    me.commit(...[opener, given].filter(({ ends }) => ends === undefined))
    const still = out().filter(seq => !heard.has(seq) && kernel.question(seq).ending?.kind !== 'withdrawn')
    if (still.length < out().length) kernel.describe(seat, { out: still })
  }

  async function prepare(): Promise<Turn> {
    const asks = question?.message.body as Asked | undefined
    const about = asks?.text ?? opening.map(({ body }) => (body as Said).text).join('\n')
    const owners: Owner[] = [
      ...companion === undefined ? [] : [{ companion }],
      ...projectId === undefined || (project?.memory ?? 'daoris') !== 'daoris' ? [] : [{ project: projectId }],
    ]
    const isAlone = question !== undefined || begun !== undefined, had = isAlone ? told : Math.min(told, call.seq - 1)
    const unheard = resumed && call.seq <= told ? newsAfter(told).map(({ line }) => line) : undefined
    // One that has its words already may go on without being told anything.
    if (!unheard) telling = clock.now()
    const remembered = await Promise.all(owners.map(owner => memory.find(owner, about, knows)))
    const news = begun !== undefined && !resumed ? [] : newsAfter(had), lines = news.map(({ line }) => line)
    // What it asked in this very turn comes after the words it asked about.
    const own = resumed ? asked() : []
    const answers = isAlone ? [] : out().filter(seq => !own.some(one => one.seq === seq)).map(seq => kernel.question(seq)).filter(({ ending }) => ending?.kind === 'answer')
    brought.push(...answers.map(({ seq }) => seq))
    dealtWith(answers.map(({ ending }) => calls.find(({ seq }) => seq === ending!.seq)).filter(one => one !== undefined))
    const back = answers.flatMap(one => linesOf(kernel, one))
    return {
      seat,
      room,
      folder: project?.folder,
      runsOn: () => runsOn(seat),
      session: sessionId,
      instructions: introduce({
        role, project, colleagues: colleagues(), companion: companion === undefined ? undefined : get(kernel, 'companion', companion),
      }),
      // What this turn brings with it is no part of it, however often it is asked for.
      before: () => beforeOf(kernel, seat, had, news.map(({ seq }) => seq)),
      remembered: remembered.flat(),
      colleagues: colleagues(),
      // What it is to answer comes last.
      lines: [...opener.ends === undefined ? [...back, ...lines] : [...lines, ...back], ...await settledSince(own)],
      question: asks && { from: nameOf(kernel, question!.message.from), ...asks },
      begun,
      resumed,
      unheard,
      signal: ending,
    }
  }

  function colleagues(): Colleague[] {
    return seatsIn(kernel, room).filter(({ id }) => id !== seat)
  }

  /** What was said in the room after a message, through the last that is given. A session knows its own words, but not what
   *  the room was told of a stop or a failure, without which it would take up again what the person has stopped. Whoever took over
   *  from another maker's agent had that with all the rest from before. */
  function newsAfter(seq: number, through = given.seq): { seq: number; line: Line }[] {
    const since = kernel.messages(room).findLast(({ from, body }) => from === seat && (body as Said).handed !== undefined)?.seq ?? 0
    return kernel.messages(room, seq).filter(message => message.seq <= through && !(message.from === seat && message.seq < since)).flatMap(message => {
      const line = lineOf(kernel, message, sessionId === undefined ? undefined : seat)
      return line ? { seq: message.seq, line } : []
    })
  }

  async function settledSince(own: readonly Question[]): Promise<Line[]> {
    const lines: Line[] = []
    for (const one of own) {
      const settled = await me.ended(one.seq, ending)
      if (settled.kind === 'withdrawn') continue
      brought.push(one.seq)
      lines.push(...linesOf(kernel, { ...one, ending: settled }))
    }
    return lines
  }

  function hasAll(through: number): void {
    told = Math.max(told, through)
    if (sessionId !== undefined) kernel.describe(seat, { session: { id: sessionId, told, knows } })
  }

  function hear(): void {
    if (!taking) taken = takeIn()
  }

  /** One batch at a time, the next once the agent has the one before, so that nothing is told twice or overtaken. */
  async function takeIn(): Promise<void> {
    taking = true
    try {
      for (let next = words(); take && next.length && !isGivenOn(); next = words()) {
        const last = next.at(-1)!
        await take(newsAfter(told, last.seq).map(({ line }) => line))
        given = last
        dealtWith(next)
        hasAll(last.seq)
      }
    } catch {
      take = undefined
    } finally {
      taking = false
    }
  }

  function stop(by: number): void {
    stoppedBy = by
    stopping.abort(new Stopped('the person stopped it'))
  }

  function check(): void {
    const now = clock.now()
    if (sign.busy || awaiting) sign.at = now
    else if (now - sign.at >= SILENCE) {
      for (const { seq } of kernel.questions({ to: seat, open: true })) me.pass(seq, { text: 'There has been no sign of life for 10 minutes.' })
      sign.at = now
    }
    cancelCheck = clock.wake(sign.at + SILENCE, check)
  }

  function hands(): Hands {
    return {
      session(id, maker) {
        sessionId = id
        by = maker
        knows = telling ?? knows
        kernel.atomically(() => {
          const { handing } = get(kernel, 'seat', seat)
          if (handing?.to === maker) say({ text: '', handed: handing.what })
          if (handing) kernel.describe(seat, { handing: undefined })
          hasAll(given.seq)
        })
        for (const seq of brought) heard.add(seq)
      },
      sign(busy) { sign = { at: clock.now(), busy } },
      listen(to) {
        if (question) return
        take = to
        hear()
      },
      answered(text, failed) {
        kernel.atomically(() => {
          if (text !== undefined) say({ text, failed })
          keep()
          call = words()[0] ?? call
          kernel.describe(seat, { turn: call.seq })
        })
      },
      says: (text, goesOn) => say({ text, goesOn }),
      async ask(colleague, text, patience) {
        const known = ({ seq, put: [first], message, ending: end }: Question) => first!.about === colleague && (message.body as Asked).text === text && end?.kind !== 'withdrawn' && (message.re === call.seq || out().includes(seq))
        let at = kernel.questions({ from: seat }).findLast(known)?.seq
        if (at === undefined) {
          if (waitsFor(kernel, colleague, seat)) throw new Error(`${nameOf(kernel, colleague)} is waiting for your answer`)
          at = kernel.atomically(() => {
            const { seq } = me.ask({ kind: 'question', about: colleague, body: { text }, re: call.seq })
            kernel.describe(seat, { out: [...out(), seq] })
            return seq
          })
        }
        try {
          const answer = await answerTo(at, patience)
          heard.add(at)
          return answer
        } catch (error) {
          if (patience?.aborted && !ending.aborted) return undefined
          throw error
        }
      },
      async raise(wanted, signal) {
        const at = missed.findIndex(({ message }) => alike(message.body as Asked, wanted))
        const settled = at < 0 ? undefined : kernel.question(missed.splice(at, 1)[0]!.seq).ending
        return settled?.kind === 'answer' ? settled.body as Answer : await put({ kind: 'question', body: wanted }, signal)
      },
      async remember({ text, whose, always = false, replaces }) {
        return await memory.keep({
          owner: ownerOf(whose), text, always, replaces, by: nameOf(kernel, seat), heardFrom: nameOf(kernel, given.from), source: given.seq,
        })
      },
      handing: (to, what) => kernel.describe(seat, { handing: { to, what } }),
    }
  }

  function ownerOf(whose: 'mine' | 'project'): Owner {
    if (whose === 'mine') {
      if (companion === undefined) throw new Error('nobody in particular has no memories of their own')
      return { companion }
    }
    if (projectId === undefined) throw new Error('this room belongs to no project')
    if (project?.memory === 'documents') throw new Error('this project keeps what it learns in its folder: write it in AGENTS.md or docs there')
    if (project?.memory === 'none') throw new Error('this project keeps no memories')
    return { project: projectId }
  }

  async function answerTo(seq: number, signal?: AbortSignal): Promise<Answer> {
    awaiting++
    try {
      return (await me.ended(seq, signal ? AbortSignal.any([ending, signal]) : ending)).body as Answer
    } finally {
      awaiting--
    }
  }

  async function put(draft: Draft, signal?: AbortSignal): Promise<Answer> {
    const { seq } = me.ask({ ...draft, re: call.seq })
    try {
      return await answerTo(seq, signal)
    } catch (error) {
      if (!closing.aborted && !kernel.question(seq).ending) me.withdraw(seq)
      throw error
    }
  }

  function say(said: Said): void {
    me.publish({ kind: 'said', about: room, re: call.seq, body: said })
  }

  function tell({ text, choice }: Reply): void {
    if (text === undefined) return
    if (!question) return say({ text })
    if (kernel.question(question.seq).ending) return
    const { options } = question.message.body as Asked
    if (options && !options.some(({ id, lasting }) => id === choice && !lasting)) giveUp({ text })
    else me.answer(question.seq, { text, choice } satisfies Answer)
  }

  /** Without an answer, a question goes on to the next. The room hears of anything else. */
  function giveUp(said: Said): void {
    if (!question) return say(said)
    const { ending: end, put: asks } = kernel.question(question.seq)
    if (!end && asks.at(-1)!.about === seat) me.pass(question.seq, said)
  }

  /** A stop holds for all the person had said by then, and for what had come back, so none of it calls on the seat any more. What the
   *  agent had not got is told with the next that does, and the room hears which of the person's words those are. Words for another
   *  maker's agent are not stopped with the one before. */
  function stopHere(text: string): void {
    const before = calls.filter(({ kind, seq, ends }) => ends !== undefined || kind === 'said' && seq < stoppedBy)
    if (isGivenOn()) return giveUp({ text, stopped: true })
    dealtWith(before)
    me.commit(...before.filter(({ ends }) => ends === undefined))
    const known = Math.max(told, session?.told ?? 0)
    const unheard = kernel.messages(room, known).filter(message => message.seq < stoppedBy && isSaidTo(kernel, seat, message)).map(({ seq }) => seq)
    giveUp({ text, stopped: true, ...!question && unheard.length && { unheard } })
    if (question && unheard.length) say({ text: '', stopped: true, unheard })
  }
}
