import { openKernel, systemClock, type Clock, type Consumer, type Id, type Kernel, type Message } from '@daoris/kernel'
import { randomUUID } from 'node:crypto'
import { get, nameOf, personIn, runsOn, seatsIn, type Choice, type Kinds, type Later, type Room, type RunsOn, type Usual } from './cast.ts'
import type { Answer, Asked, Before, Colleague, Memory, RunTurn } from './outside.ts'
import { roomRules } from './rules.ts'
import { tend } from './seat.ts'
import { beforeOf, BEGINS, type Begins, type Said } from './turn.ts'

export interface CharactersOptions {
  file: string
  run: RunTurn
  memory: Memory
  /** What somebody can run on where the person wants this. The maker's side knows of agents that a session cannot go to. */
  reaches?(wanted: RunsOn, seat: Id): RunsOn
  clock?: Clock
}

export interface Waiting extends Asked {
  readonly seq: number
  readonly from: Id
  readonly name: string
  /** What those asked before the person had to say. */
  readonly notes: readonly { readonly name: string; readonly text: string }[]
}

export type Defined = Pick<Kinds, 'companion' | 'role' | 'project'>

export interface Characters {
  readonly kernel: Kernel
  /** The person as a reader: a window reads what is said and asked through it. */
  readonly person: Consumer

  add<K extends keyof Defined>(is: K, what: Defined[K]): Id
  change<K extends keyof Kinds>(is: K, id: Id, changes: Partial<Kinds[K]>): void
  list<K extends keyof Defined | 'room'>(is: K): (Kinds[K] & { readonly id: Id })[]
  /** It is not to be had for anything new, and no project names it any more. */
  remove(is: keyof Defined, id: Id): void
  seats(room: Id): Colleague[]
  /** Whose agent does somebody's work with the next words, on what, and what it may do. */
  runsOn(seat: Id): RunsOn
  /** What everybody may do where neither the room nor the role says. */
  allow(permissions: unknown): void

  /** With whoever is named, or whoever the project usually has. */
  openRoom(room?: Room & { seats?: readonly (Partial<Usual> & { choice?: Choice | undefined })[] }): Id
  /** In the role named, their usual one there, or the project's first. Somebody there already changes to it. */
  bring(room: Id, who: Partial<Usual>): Id
  /** What another maker's agent would be told as it takes over here. */
  before(seat: Id): Before
  /** Whoever works in a role alone is this companion from now on. */
  become(seat: Id, companion: Id): void

  say(room: Id, text: string, to?: readonly Id[], files?: readonly string[]): Message
  /** To be said once those it is for are done with what they are at, one thing after another. Where one of them was stopped or failed
   *  meanwhile it goes on waiting until the person has said something else to them, or this. */
  sayLater(room: Id, words: Pick<Later, 'text' | 'to' | 'files'>): void
  /** Takes back what waits, for good or to put it another way. */
  takeBack(room: Id, id: string): Later | undefined
  /** Says what waits right away, to those at work too. */
  sayNow(room: Id, id: string): void
  /** The agent of a seat went to work without having been called on. From here on that is a turn as any other: it can be seen,
   *  spoken into and stopped, asks for leave, and is taken up again after a restart. `begun` comes back as `Turn.begun`. */
  begins(seat: Id, begun: string): void
  /** Ends the turn the seat is in, if it is in one, and nobody else's. */
  stop(seat: Id): void
  waiting(): Waiting[]
  answer(question: number, answer: Answer): void

  close(): Promise<void>
}

export function openCharacters({ file, run, memory, reaches = (wanted) => wanted, clock = systemClock }: CharactersOptions): Characters {
  const kernel: Kernel = openKernel({ file, clock, gate: roomRules(() => kernel) })
  const known = kernel.find({ is: 'person' })[0]
  const person = known ? kernel.consumer(known.id) : kernel.register({ is: 'person' })
  const closing = new AbortController()
  const leftOpen = new Set(kernel.questions({ open: true }).map(({ seq }) => seq))
  const tended = new Map<Id, Promise<void>>()
  const atWork = new Set<Id>()
  const started = clock.now()
  const runsOnNow = (seat: Id): RunsOn => reaches(runsOn(kernel, get(kernel, 'seat', seat)), seat)
  for (const { id } of kernel.find({ is: 'seat' })) start(id)

  function start(seat: Id): Id {
    if (!tended.has(seat)) tended.set(seat, tend(seat, { kernel, clock, run, memory, runsOn: runsOnNow, leftOpen, atWork, rested, started, closing: closing.signal }))
    return seat
  }

  const those = (room: Id, to?: readonly Id[]): readonly Id[] => to ?? seatsIn(kernel, room).map(({ id }) => id)
  function say(room: Id, text: string, to?: readonly Id[], files?: readonly string[]): Message {
    const absent = to?.find(id => kernel.identity(id).attributes.room !== room)
    if (absent !== undefined) throw new Error(`${absent} is not in the room`)
    for (const id of those(room, to)) atWork.add(id)
    return person.publish({ kind: 'said', about: room, body: { text, to, files } satisfies Said })
  }

  function takeBack(room: Id, id: string): Later | undefined {
    const { queue = [] } = get(kernel, 'room', room)
    kernel.describe(room, { queue: queue.filter(one => one.id !== id) })
    return queue.find(one => one.id === id)
  }

  function sayNow(room: Id, id: string): void {
    kernel.atomically(() => {
      const words = takeBack(room, id)
      if (words) say(room, words.text, words.to, words.files)
    })
  }

  function rested(seat: Id): void {
    const { room } = get(kernel, 'seat', seat)
    const { queue = [] } = get(kernel, 'room', room)
    if (!queue.length) return
    const said = kernel.messages(room).filter(({ kind, body }) => kind === 'said' && !(body as Said).handed)
    /** Whether it was stopped or failed since then, and has answered nobody after that. What it goes on with by itself is no answer. */
    const cutOff = (id: Id, since: number) => {
      const own = new Set(kernel.messages(id).map(({ seq }) => seq))
      const isCut = ({ body }: Message) => !!((body as Said).stopped || (body as Said).failed)
      const last = said.findLast(message => message.from === id && (isCut(message) || !own.has(message.re!)))
      return !!last && last.at >= since && isCut(last)
    }
    const next = queue.find(({ to, at }) => those(room, to).every(id => !atWork.has(id) && !cutOff(id, at)))
    if (next) sayNow(room, next.id)
  }

  function seat(room: Id, { companion, role, choice }: Partial<Usual> & { choice?: Choice | undefined }): Id {
    const { project: id } = get(kernel, 'room', room)
    const project = id === undefined ? undefined : get(kernel, 'project', id)
    const usual = project?.companions?.find(one => one.companion === companion)?.role ?? project?.roles?.[0]
    const as = role ?? usual
    if (as === undefined) throw new Error('say in which role')
    mustBeThere('role', as)
    if (companion !== undefined) mustBeThere('companion', companion)
    const there = companion === undefined ? undefined : kernel.find({ is: 'seat', room, companion })[0]
    if (there) {
      // Whose agent, on what, was chosen here for the role before. What somebody may do is theirs.
      const { role: before, choice: { permissions } = {} } = get(kernel, 'seat', there.id)
      kernel.describe(there.id, { role: as, ...before !== as && { choice: permissions === undefined ? undefined : { permissions } } })
      return there.id
    }
    const consumer = kernel.register({ is: 'seat', room, role: as, companion, choice })
    consumer.subscribe(room)
    return consumer.id
  }

  function mustBeThere(is: 'role' | 'companion', id: Id): void {
    const { name, removed } = get(kernel, is, id)
    if (removed) throw new Error(`${name} was removed`)
  }

  function mustKeepSomewhere({ memory: where, folder }: Kinds['project']): void {
    if (where === 'documents' && !folder) throw new Error('a project without a folder has no documents to keep its memories in')
  }

  return {
    kernel,
    person,
    add(is, what) {
      if (is === 'project') mustKeepSomewhere(what as Kinds['project'])
      return kernel.register({ is, ...what }).id
    },
    change(is, id, changes) {
      if (is === 'project') mustKeepSomewhere({ ...get(kernel, 'project', id), ...changes })
      get(kernel, is, id)
      kernel.describe(id, { ...changes })
    },
    list: is => kernel.find({ is }).map(({ id }) => ({ ...get(kernel, is, id), id })),
    remove(is, id) {
      get(kernel, is, id)
      kernel.atomically(() => {
        kernel.describe(id, { removed: true })
        for (const { id: project } of kernel.find({ is: 'project' })) {
          const { roles, companions } = get(kernel, 'project', project)
          if (is === 'role' && roles?.includes(id)) kernel.describe(project, { roles: roles.filter(one => one !== id) })
          if (companions?.some(one => one[is as 'role'] === id)) kernel.describe(project, { companions: companions.filter(one => one[is as 'role'] !== id) })
        }
      })
    },
    allow: permissions => kernel.describe(personIn(kernel).id, { permissions }),
    seats: room => seatsIn(kernel, room),
    runsOn: runsOnNow,
    openRoom({ seats, ...room } = {}) {
      const present = seats ?? (room.project === undefined ? [] : get(kernel, 'project', room.project).companions ?? [])
      const opened = kernel.atomically(() => {
        const { id } = kernel.register({ is: 'room', ...room })
        person.subscribe(id)
        return { id, seats: present.map(who => seat(id, who)) }
      })
      opened.seats.forEach(start)
      return opened.id
    },
    bring: (room, who) => start(kernel.atomically(() => seat(room, who))),
    before: seat => beforeOf(kernel, seat),
    become(id, companion) {
      const { room, companion: before } = get(kernel, 'seat', id)
      if (before !== undefined) throw new Error(`${nameOf(kernel, id)} is somebody already`)
      mustBeThere('companion', companion)
      if (kernel.find({ is: 'seat', room, companion }).length) throw new Error('they are in the room already')
      kernel.describe(id, { companion })
    },
    say,
    sayLater(room, words) {
      if (those(room, words.to).every(id => !atWork.has(id))) return void say(room, words.text, words.to, words.files)
      kernel.describe(room, { queue: [...get(kernel, 'room', room).queue ?? [], { ...words, id: randomUUID(), at: clock.now() }] })
    },
    takeBack,
    sayNow,
    begins(seat, begun) {
      atWork.add(seat)
      kernel.consumer(seat).publish({ kind: BEGINS, about: seat, body: { begun } satisfies Begins })
    },
    stop(seat) {
      const { turn } = get(kernel, 'seat', seat)
      if (turn !== undefined) person.publish({ kind: 'stop', about: seat, body: { call: turn } })
    },
    waiting: () => kernel.questions({ to: person.id, open: true }).map(({ seq, message, put }) => ({
      ...message.body as Asked,
      seq,
      from: message.from,
      name: nameOf(kernel, message.from),
      notes: put.slice(1).map(({ from, body }) => ({ name: nameOf(kernel, from), text: (body as { text: string }).text })),
    })),
    answer(question, answer) {
      const { options } = kernel.question(question).message.body as Asked
      if (answer.choice !== undefined && !options?.some(({ id }) => id === answer.choice)) throw new Error(`${answer.choice} was not offered`)
      person.answer(question, answer)
    },
    async close() {
      closing.abort()
      await Promise.all(tended.values())
      kernel.close()
    },
  }
}
