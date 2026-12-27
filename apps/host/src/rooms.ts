// The kernel and the character system in this process, and what a window can say to them.
import { openCharacters, runsOn, type Answer, type Asked, type Choice, type Companion, type Defined, type Kinds, type Later, type Owner, type Room, type RunTurn, type Said, type Seat, type Usual } from '@daoris/character'
import type { Message } from '@daoris/kernel'
import { accessRank, type PermissionMode } from '@daoris/refs/orca'
import { join } from 'node:path'
import type { Notify } from './actions.ts'
import { modeWith, UNSAID, type Conversations } from './conversations.ts'
import { handOver } from './handover.ts'
import { openMemory } from './memory.ts'
import { followOwnTurns } from './own-turns.ts'
import { openTools } from './tools.ts'
import { roomFolder, runTurns, type Detail, type GoOn, type TookOver, type Waiting } from './turns.ts'

const line = ({ seq, at, from, re, body }: Message) => ({ seq, at, from, re, ...(body as Omit<Said, 'handed'> & { handed?: TookOver }) })
export type Line = ReturnType<typeof line>
/** Null takes something away. Left out, it stays as it is. */
type Changes<What> = { [Name in keyof What]?: What[Name] | null } & { id: number }
const given = <What>(changes: object) => Object.fromEntries(Object.entries(changes).map(([name, value]) => [name, value ?? undefined])) as Partial<What>

export type SeatInRoom = {
  id: number
  name: string
  role: number
  companion?: number | undefined
  /** What the person chose for it here, in place of what the role says. */
  choice?: Choice | undefined
  /** The conversation its work is in, for whoever wants to see all of it, and whose agent does the work there now. Another maker's
   *  takes over with the next words, once that one is done with all it has going. */
  session?: string | undefined
  maker?: string | undefined
  /** Another maker's was wanted, but never asks, and this conversation still has to. Whoever is there goes on. */
  stays?: true | undefined
  /** Since when it has been at work. */
  since?: number | undefined
  waits?: Waiting['waits'] | undefined
}
/** What a list shows of a room without opening it: how it began, the last that was said, who is at work in it, and where. */
export type RoomInList = Room & { id: number; folder: string; seats: SeatInRoom[]; first?: Line | undefined; last?: Line | undefined }
/** What one in a room asked another there, and until when it was with them. `passed` where they left it to the person, and `leave`
 *  where it was about a step that needs it, which `mark` names in the conversation of whoever asked. */
export type Exchange = { seq: number; at: number; from: number; to: number; text: string; leave?: Leave | undefined; mark?: string | undefined; answer?: string | undefined; passed?: true | undefined; until?: number | undefined }
type Leave = Pick<Extract<Detail, { kind: 'leave' }>, 'tool' | 'command' | 'file'>

export function openRooms({ data, conversations, notify }: { data: string; conversations: Conversations; notify: Notify }) {
  const memory = openMemory(join(data, 'memory.db'))
  const tools = openTools(data)
  /** Who waits for an account with room, how each is had go on right away, and who is at work since when, by seat. */
  const waits = new Map<number, Waiting['waits']>()
  const goOn = new Map<number, GoOn>()
  const since = new Map<number, number>()
  /** The conversations that were opened for somebody whose agent has no words yet, by seat. */
  const opened = new Map<number, string>()
  /** Who has been told to try again and is not done waiting yet. */
  const trying = new Map<number, PromiseWithResolvers<void>>()
  /** Who went on for having been told to, and has not run out again. */
  const tried = new Set<number>()
  /** One that waits for its account to have room has nothing going, and another maker's agent need not wait with it. */
  const makeWay = (id: number, session: string) => void (waits.has(id) && characters.runsOn(id).maker !== conversations.makerOf(session) && characters.stop(id))
  const own = followOwnTurns({
    conversations,
    seatOf: (sessionId) => kernel.find({ is: 'seat' }).find(({ id }) => seat(id).session?.id === sessionId)?.id,
    begins: (...what) => characters.begins(...what)
  })
  const turns = runTurns({
    data,
    conversations,
    tools,
    own,
    opened: ({ seat, session }) => opened.set(seat, session),
    writing: (what) => notify('room.writing', what),
    waiting(what, now) {
      if (what.waits) {
        waits.set(what.seat, what.waits)
        tried.delete(what.seat)
        if (now) goOn.set(what.seat, now)
      } else {
        waits.delete(what.seat)
        trying.get(what.seat)?.resolve()
        // Whoever has it try again may know of room that nobody has read of yet.
        if (trying.delete(what.seat)) {
          tried.add(what.seat)
          conversations.accounts.refresh().catch((error) => console.error('the limits could not be read again', error))
        }
      }
      notify('room.waits', what)
      changed(what.room)
      // The other can have been chosen while this one was still at work, or on its way to go on.
      makeWay(what.seat, what.session)
    }
  })
  const run: RunTurn = async (turn, hands) => {
    since.set(turn.seat, Date.now())
    changed(turn.room)
    // Which conversation its work is in is no message in the room. A window follows the work from here on.
    const session = (id: string, maker: string) => {
      hands.session(id, maker)
      changed(turn.room)
      void entitle(turn.room, id)
    }
    try {
      const answer = await turns(turn, { ...hands, session })
      if (tried.has(turn.seat) && !turn.signal.aborted) conversations.hasRoom(seat(turn.seat).session!.id)
      return answer
    } finally {
      since.delete(turn.seat)
      tried.delete(turn.seat)
      opened.delete(turn.seat)
      changed(turn.room)
    }
  }
  const entitled = new Set<number>()
  /** Until this is done, and where nobody can say, a room goes by how it began. */
  async function entitle(id: number, session: string): Promise<void> {
    const about = characters.list('room').find((room) => room.id === id), { first } = ends.get(id) ?? {}
    if (!first?.text || about?.name || about?.title || entitled.has(id)) return
    entitled.add(id)
    const title = await conversations.titleOf(session, first.text).catch((error) => console.error('a room got no title', error))
    if (!title || closing.signal.aborted) return
    characters.change('room', id, { title })
    changed(id)
  }
  const characters = openCharacters({
    file: join(data, 'daoris.db'), run, memory,
    reaches(wanted, id) {
      const session = seat(id).session?.id ?? opened.get(id)
      return session === undefined ? wanted : conversations.reachable(wanted, session)
    }
  })
  const { kernel, person } = characters
  const seat = (id: number) => kernel.identity(id).attributes as unknown as Seat
  own.follow()
  // Whoever speaks to one of them first, its agent is started with a room's tools and may do what it may there.
  for (const { id } of kernel.find({ is: 'seat' })) {
    const { session } = seat(id)
    if (!session) continue
    conversations.equip(session.id, { tools: tools.tools, runsOn: () => characters.runsOn(id) })
    void conversations.allow(session.id).catch((error) => console.error('what one of them may do is not as the person has it yet', error))
  }
  const everybodyMay = () => kernel.identity(person.id).attributes.permissions as PermissionMode | undefined

  const seats = (room: number): SeatInRoom[] =>
    characters.seats(room).map(({ id, name }) => {
      const { role, companion, choice, session } = seat(id)
      const stays = runsOn(kernel, seat(id)).maker !== characters.runsOn(id).maker || undefined
      return { id, name, role, companion, choice, session: session?.id, maker: session && conversations.makerOf(session.id), stays, since: since.get(id), waits: waits.get(id) }
    })
  const ends = new Map<number, Pick<RoomInList, 'first' | 'last'>>()
  const inList = (room: Room & { id: number }): RoomInList => ({
    ...room,
    folder: characters.list('project').find(({ id }) => id === room.project)?.folder ?? roomFolder(data, room.id),
    seats: seats(room.id),
    ...ends.get(room.id)
  })
  function changed(id: number): void {
    const room = characters.list('room').find((one) => one.id === id)
    if (room) notify('room.changed', inList(room))
  }

  /** The room a message is of. */
  const roomOf = ({ about, from }: Message): number | undefined =>
    [about, from].flatMap((id) => {
      const { is, room } = id ? kernel.identity(id).attributes : {}
      return is === 'room' ? id : is === 'seat' ? (room as number) : []
    })[0]
  let read = 0
  /** Reads on from where it was, and says in which rooms there is something new. */
  function readOn(): Set<number> {
    const rooms = new Set<number>()
    for (const message of kernel.messages(undefined, read)) {
      read = message.seq
      const room = roomOf(message)
      if (room === undefined || message.refused !== undefined) continue
      rooms.add(room)
      // That another maker's agent took over is only told of on the way to an answer.
      if (message.kind === 'said' && !(message.body as Said).handed) ends.set(room, { first: ends.get(room)?.first ?? line(message), last: line(message) })
    }
    return rooms
  }
  readOn()

  let waiting = JSON.stringify(characters.waiting())
  const unwatch = kernel.watch(() => {
    readOn().forEach(changed)
    const now = characters.waiting()
    if (JSON.stringify(now) === waiting) return
    waiting = JSON.stringify(now)
    notify('person.waiting', { waiting: now })
  })
  const closing = new AbortController()
  const told = (async () => {
    for (;;) {
      const message = await person.next(closing.signal)
      if (message.kind === 'said') notify('room.said', { room: message.about, message: line(message) })
      person.commit(message)
    }
  })().catch((error) => {
    if (!closing.signal.aborted) throw error
  })

  /** What those in a room asked one another, leave for a step included. */
  const asked = (room: number): Exchange[] =>
    characters
      .seats(room)
      .flatMap(({ id }) => kernel.questions({ from: id }))
      .filter(({ put }) => put[0]!.about !== person.id)
      .map(({ seq, message: { at, from, body }, put, ending }): Exchange => {
        const { text, options, detail, mark } = body as Asked & { detail?: Detail }
        const [{ about: to }, passed] = put as [Message, Message?]
        const { choice, text: words } = (passed ? (passed.body ?? {}) : ending?.kind === 'answer' ? ending.body : {}) as Answer
        // A colleague's words begin with what they chose.
        const answer = words || options?.find(({ id }) => id === choice)?.label
        const leave = detail?.kind === 'leave' ? { tool: detail.tool, command: detail.command, file: detail.file } : undefined
        return { seq, at, from, to, text, leave, mark, ...(answer ? { answer } : {}), ...(passed ? { passed: true } : {}), until: (passed ?? ending)?.at }
      })
      .sort((one, other) => one.seq - other.seq)

  /** Has somebody go by what the person says of them now. */
  async function hold(id: number): Promise<void> {
    const session = seat(id).session?.id ?? opened.get(id)
    if (!session) return
    // Nobody else is stopped for what they may do from now on, one that never asks no more than the others: that is for the person to say.
    makeWay(id, session)
    await conversations.follow(session)
    // One that never asks could not have it for as long as it had to ask.
    makeWay(id, session)
  }
  /** Whatever comes of it with one, it holds for all the others. */
  const holdAll = async (which: object) => {
    for (const how of await Promise.allSettled(kernel.find({ is: 'seat', ...which }).map(({ id }) => hold(id)))) if (how.status === 'rejected') console.error('what the person said does not hold yet', how.reason)
  }

  const add = <Is extends keyof Defined>(is: Is) => (what: Defined[Is]) => ({ id: characters.add(is, what) })
  const change = <Is extends keyof Defined>(is: Is) => async ({ id, ...wanted }: Changes<Defined[Is]>) => {
    characters.change(is, id, given<Kinds[Is]>(wanted))
    if (is === 'role') await holdAll({ role: id })
  }
  const remove = (is: keyof Defined) => ({ id }: { id: number }) => characters.remove(is, id)

  return {
    actions: {
      'companion.add': add('companion'),
      'companion.change': change('companion'),
      'companion.remove': remove('companion'),
      /** Whoever works in a role alone gets a name and stays: from here on they are this new companion. */
      'companion.become'({ seat: id, ...who }: Companion & { seat: number }) {
        const made = characters.add('companion', who)
        characters.become(id, made)
        changed(seat(id).room)
        return { id: made }
      },
      'role.add': add('role'),
      'role.change': change('role'),
      'role.remove': remove('role'),
      'project.add': add('project'),
      'project.change': change('project'),
      'project.remove': remove('project'),
      /** What everybody may do, of whatever maker, where neither the room nor the role says. */
      async 'person.allow'({ permissions }: { permissions: PermissionMode }) {
        characters.allow(permissions)
        await holdAll({})
      },
      'cast.list': () => ({
        person: person.id,
        permissions: everybodyMay() ?? UNSAID,
        /** Or it is so because they have said nothing. */
        permissionsChosen: everybodyMay() !== undefined,
        companions: characters.list('companion'),
        roles: characters.list('role'),
        projects: characters.list('project'),
        rooms: characters.list('room').map(inList)
      }),
      'room.open'(room: Room & { seats?: (Partial<Usual> & { choice?: Choice })[] }) {
        const id = characters.openRoom(room)
        changed(id)
        return { id, seats: seats(id) }
      },
      'room.change'({ id, ...changes }: Changes<Room>) {
        characters.change('room', id, given(changes))
        changed(id)
      },
      /** What the person chose here for everybody who is there holds for whoever comes later too, where that one might do more. */
      async 'room.bring'({ room, ...who }: Partial<Usual> & { room: number }) {
        const there = characters.seats(room).map(({ id }) => id)
        const chosen = there.map((id) => seat(id).choice?.permissions as PermissionMode | undefined)
        const brought = characters.bring(room, who)
        if (!there.includes(brought) && chosen.every((mode) => mode !== undefined)) {
          const usual = (characters.runsOn(brought).permissions as PermissionMode | undefined) ?? UNSAID
          const [least = usual] = chosen.toSorted((one, other) => accessRank(one) - accessRank(other))
          if (accessRank(least) < accessRank(usual)) characters.change('seat', brought, { choice: { permissions: least } })
        }
        changed(room)
        await hold(brought)
        return { seat: brought }
      },
      /** All that is chosen for one of them here from now on. It goes on in the conversation it has, whichever maker's agent it is. */
      async 'room.choose'({ seat: id, ...choice }: Choice & { seat: number }) {
        characters.change('seat', id, { choice })
        await hold(id).finally(() => changed(seat(id).room))
      },
      /** What would go along if another maker's agent took over from somebody now: how much was said and done, about how many tokens that
       *  is, how many its model holds where that is known, and what it would be let do. */
      async 'room.handing'({ seat: id, maker, model }: { seat: number; maker: string; model?: string }) {
        const { session } = seat(id)
        const { said, steps, shortened, left, tokens, holds, out } = handOver({
          before: characters.before(id), items: session ? (await conversations.keptOf(session.id)).items : [], file: '', holds: session && conversations.holds(session.id, model, maker)
        }).about
        return { said, steps, shortened: shortened.length + left, tokens, holds, out, permission: modeWith(maker, characters.runsOn(id).permissions) }
      },
      'room.read': ({ room }: { room: number }) => ({
        seats: seats(room),
        said: kernel.messages(room).filter(({ kind, refused }) => kind === 'said' && !refused).map(line),
        asked: asked(room)
      }),
      /** With `later`, once those it is for are done with what they are at. */
      'room.say'({ room, text, to, files, later }: { room: number; text: string; to?: number[]; files?: string[]; later?: boolean }) {
        if (!later) return { seq: characters.say(room, text, to, files).seq }
        characters.sayLater(room, { text, to, files })
        changed(room)
        return {}
      },
      'room.takeBack'({ room, id }: { room: number; id: string }): { was?: Later | undefined } {
        const was = characters.takeBack(room, id)
        changed(room)
        return { was }
      },
      'room.sayNow'({ room, id }: { room: number; id: string }) {
        characters.sayNow(room, id)
        changed(room)
      },
      'room.stop': ({ seat }: { seat: number }) => characters.stop(seat),
      /** Has one that waits for an account with room go on right away, and answers once it does. Still used up, it waits again. Asked for more
       *  than once meanwhile, it is told once. */
      async 'room.tryAgain'({ seat: id }: { seat: number }) {
        if (!waits.has(id)) throw new Error('nobody waits there for an account to have room')
        const before = trying.get(id), now = before ?? Promise.withResolvers<void>()
        if (!before) {
          trying.set(id, now)
          goOn.get(id)!().catch((error) => {
            trying.delete(id)
            now.reject(error)
          })
        }
        await now.promise
      },
      'person.waiting': () => ({ waiting: characters.waiting() }),
      'person.answer': ({ question, ...answer }: { question: number } & Answer) => characters.answer(question, answer),
      /** Each with the words it came from, where those were said in a room. */
      async 'memory.history'(owner: Owner) {
        const memories = await memory.history(owner), wanted = new Set(memories.map(({ message }) => Number(message)))
        const from = new Map(kernel.messages().flatMap((message) => (wanted.has(message.seq) ? [[String(message.seq), { room: roomOf(message), by: message.from, text: (message.body as Said).text }] as const] : [])))
        return { memories: memories.map((one) => ({ ...one, from: from.get(one.message) })) }
      },
      /** The person has somebody keep something, as they say it. `message` is what it came from, and `replaces` what it corrects. */
      'memory.keep': async ({ text, always = true, message, replaces = [], why, ...owner }: Owner & { text: string; always?: boolean; message?: number; replaces?: number[]; why?: string }) =>
        memory.keep({ owner, text, always, replaces, why, by: 'the person', heardFrom: 'the person', source: message ?? 0 }),
      'memory.end': ({ id, why, ...owner }: Owner & { id: number; why?: string }) => memory.end(owner, id, why)
    },
    /** What the person lets everybody do, where they have said. */
    everybodyMay,
    /** Before the conversations close, so that a turn is left to be taken up again and not told as failed. */
    async close() {
      closing.abort()
      own.close()
      unwatch()
      await told
      await characters.close()
      tools.close()
      memory.close()
    }
  }
}
