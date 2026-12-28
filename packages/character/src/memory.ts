// What one of them remembers, entry by entry, over lyntai's graph: what there is, what has these words, and how something is written, put right, put to an end and put back. Lyntai knows an entry
// by its words and says nothing more of it than what is noted beside them, so who said it, when, and of what sort it is are noted there, under the names below.
import { contentKey, flatten, type Grade, type GraphMemory, type GraphNode, type LocalGraph, type MemoryItem, type MemoryRef, type Metadata, type Reach } from 'lyntai'
import type { MatterBook } from 'lyntai/matters'
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Rows, Which } from './rows.ts'
import { termsOf } from './sure.ts'

/** What every entry can say of itself. The earlier lyntai had these for itself, below `said.`, and a sample of its forerunner below `moment.`. */
const NAMES = ['kind', 'by', 'at', 'source', 'story', 'note'] as const
type Says = { [Name in Exclude<(typeof NAMES)[number], 'at'>]?: string | undefined } & { /** When it was said or happened. */ at?: Date | undefined }
export type Entry = Says & {
  id: number; scope: string; content: string; headline: string; grade: Grade; revision: number; degree: number; occurrence?: string | undefined
  /** All else that is noted of it. */
  metadata: Readonly<Record<string, string>>
  /** The very same with what it says of itself, under the names it has there. */
  noted: Metadata
  /** Whether a dream made it out of others. */
  derived: boolean
  written: Date; validity: { from?: Date | undefined; end?: Date | undefined; supersededBy?: number | undefined; endedReason?: string | undefined }
  recheck?: string | undefined; confirmed?: Date | undefined
  /** What it was made of or came from, and what else it can be found by. */
  from: number[]; foundBy: string[]
}
/** One that was found: how much of the words it has, and the way to it where it was come to from another. */
export type Found = Entry & { score: number; reach?: Reach | undefined; relations?: MemoryItem['relations'] }
export type Write = Says & Pick<Entry, 'scope' | 'content'> & Partial<Pick<Entry, 'grade' | 'recheck' | 'occurrence' | 'metadata' | 'from'>> & {
  /** Since when it holds, where that is not to be left open. */
  holdsFrom?: Date | undefined
  /** What it takes the place of, and why. */
  replaces?: readonly number[] | undefined; why?: string | undefined
}

/** The day by the clock of the computer. */
export const dayOf = (at: Date): string => [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
/** When it was said. Where nobody says, that is when it was written down. */
export const whenOf = ({ at, written }: Pick<Entry, 'at' | 'written'>): Date => at ?? written
export const inTime = <Item extends Pick<Entry, 'id' | 'at' | 'written'>>(all: readonly Item[]): Item[] => all.toSorted((one, other) => whenOf(one).getTime() - whenOf(other).getTime() || one.id - other.id)
const isHeld = ({ validity: { from, end } }: Pick<Entry, 'validity'>, now: Date): boolean => (!from || from <= now) && (!end || end > now)
/** So many are looked through for what is wanted among them. */
const DEEP = 1000
/** As long as lyntai takes it to tell one entry from another in the same words. */
const keyed = (text: string): string => (text.length <= 200 ? text : contentKey(text))

const dateIn = (text: string | undefined): Date | undefined => { const date = text === undefined ? undefined : new Date(text); return date && !Number.isNaN(date.getTime()) ? date : undefined }
function entryOf({ id, scope, content, headline, grade, revision = 0, degree, occurrence, metadata: noted = {}, createdAt: written, validFrom, validTo, supersededAt, supersededBy, endedReason, recheck, confirmedAt }: GraphNode, from: number[], wordings: string[]): Entry {
  const says = (name: string) => noted[`said.${name}`] ?? noted[`moment.${name}`] ?? noted[name], kind = noted.kind
  const metadata = Object.fromEntries(Object.entries(noted).filter(([name]) => !/^(said|moment|legacy)\./.test(name) && !(NAMES as readonly string[]).includes(name)))
  return {
    id, scope, content, headline, grade, revision, degree, occurrence, noted, metadata, kind, by: says('by'), at: dateIn(says('at')), source: says('source'), story: says('story'), note: says('note'), derived: kind === 'dream' || noted['said.derived'] === '1',
    written, validity: { from: validFrom, end: validTo && supersededAt ? (validTo < supersededAt ? validTo : supersededAt) : (validTo ?? supersededAt), supersededBy, endedReason }, recheck, confirmed: confirmedAt, from, foundBy: kind === 'lived' && metadata.project ? [...wordings, metadata.project] : wordings
  }
}
/** What was noted, with these things said otherwise. What is undefined is said no longer. */
function restated(noted: Metadata, says: Readonly<Record<string, string | undefined>>): Record<string, string> {
  const all: Record<string, string> = { ...noted }
  for (const [name, value] of Object.entries(says)) {
    for (const key of [`said.${name}`, `moment.${name}`, name]) delete all[key]
    if (value !== undefined) all[name] = value
  }
  return all
}

/** A file that is open, with what is in it under one name. */
export type Opened = { db: DatabaseSync; graph: LocalGraph; engine: GraphMemory; rows: Rows; book: MatterBook; now(): Date }
export type Memory = ReturnType<typeof memoryOf>
export function memoryOf({ db, graph, engine, rows, book, now }: Opened, task: string) {
  const ref = (id: number): MemoryRef => ({ engine: engine.name, id: String(id) }), idOf = (one: MemoryRef | undefined): number => Number(one!.id)
  /** In the order they happened. */
  function entries({ ids, ...which }: Which & { ids?: Iterable<number> | undefined } = {}, where: (one: Entry) => boolean = () => true): Entry[] {
    const nodes = [...new Set(ids ?? rows.ids(task, which))].flatMap((id) => { const node = graph.get(engine.name, id); return node?.taskKey === task ? [node] : [] })
    const own = nodes.map(({ id }) => id), from = Map.groupBy(rows.ties(own, 'comes-from'), (tie) => tie.from), wordings = Map.groupBy(rows.wordings(task, own), ({ id }) => id)
    return inTime(nodes.map((node) => entryOf(node, from.get(node.id)?.map(({ to }) => to) ?? [], wordings.get(node.id)?.map(({ text }) => text) ?? [])).filter(where))
  }
  const one = (id: number): Entry | undefined => entries({ ids: [id] })[0], holds = (entry: Entry) => isHeld(entry, now())

  /** Whether something that a dream made does not stand any more, for what it was made of is over since. */
  function isLoose({ derived, from, written }: Entry): boolean {
    if (!derived) return false
    const sources = entries({ ids: from })
    return !sources.length || sources.some(({ validity: { end } }) => !!end && end > written && end <= now())
  }
  /** What a page of lyntai's tells, in its order and with all that is known of each. */
  function told(items: readonly MemoryItem[], where: (one: Entry) => boolean = () => true): Found[] {
    const all = new Map(entries({ ids: items.map(({ reference }) => idOf(reference)) }, where).map((entry) => [entry.id, entry]))
    return items.flatMap(({ reference, score = 0, reach, relations }) => { const entry = all.get(idOf(reference)); return entry && !(holds(entry) && isLoose(entry)) ? [{ ...entry, score, reach, relations }] : [] })
  }
  /** What has these words, the best first. Lyntai has no way to be told what is not wanted, so it is asked for more until there are enough that are. By itself it learns nothing of it. */
  async function recall(query: string, { limit, where, lens = 'lookup', ...how }: { limit: number; where?: ((one: Entry) => boolean) | undefined; scope?: string | undefined; lens?: string | undefined | null; validity?: 'history' | undefined }): Promise<Found[]> {
    for (let most = limit; ; most *= 4) {
      const { items } = await engine.recall({ taskKey: task, query, limit: most, ...(lens && { lens }), ...how }), found = told(items, where)
      if (found.length >= limit || items.length < most || most >= DEEP) return found.slice(0, limit)
    }
  }
  /** The same of all but what was only said. That is looked for apart: a day of talk has the same words many times over, and would leave no room for what came of it. */
  async function recallKept(query: string, { limit, where = () => true, ...how }: { limit: number; where?: ((one: Entry) => boolean) | undefined; validity?: 'history' | undefined }): Promise<Found[]> {
    const found: Found[] = [], terms = [...termsOf(query)]
    for (const scope of rows.scopes(task)) if (scope !== 'said') found.push(...(await recall(query, { limit, scope, where: (one) => one.kind !== 'said' && where(one), ...how })))
    // The earlier lyntai kept what was dreamt among the very words it was made of. It is little beside so many, and is gone through by itself.
    for (const one of entries({ scope: 'said', not: 'said' }, (one) => (how.validity === 'history' || (holds(one) && !isLoose(one))) && where(one))) { const own = termsOf(one.content), score = terms.filter((term) => own.has(term)).length / terms.length; if (score > 0) found.push({ ...one, score }) }
    return found.sort((one, other) => other.score - one.score).slice(0, limit)
  }

  /** Several changes at once: all of them are made, or none. Whoever changes a file has it to themselves meanwhile. */
  async function change<T>(work: () => Promise<T>): Promise<T> {
    if (db.isTransaction) return work()
    db.exec('BEGIN IMMEDIATE')
    try {
      const done = await work()
      db.exec('COMMIT')
      return done
    } catch (error) {
      // A disk that is full has ended it already.
      if (db.isTransaction) db.exec('ROLLBACK')
      throw error
    }
  }
  const tie = (from: number, to: number, kind: string, back = kind, connects = true): void => graph.linkMany(engine.name, [{ from, to, kind, connects, accumulate: false }, { from: to, to: from, kind: back, connects, accumulate: false }])
  /** Which entry in these words is meant: the one that holds, and where there is none, one of its own. What was put to an end stays so, whatever is said again. */
  function occurrenceOf({ scope, content, kind, recheck }: Write): string | undefined {
    const same = entries({ scope, content }), there = recheck === undefined && same.find((one) => one.kind === kind && one.recheck === undefined && holds(one))
    return there ? there.occurrence : same.some(({ occurrence }) => occurrence === undefined) ? randomUUID() : undefined
  }
  async function write({ scope, content, grade, recheck, occurrence, metadata = {}, from = [], holdsFrom, replaces = [], why, at, ...says }: Write): Promise<number> {
    const isMade = says.kind === 'dream', noted = restated(metadata, { ...says, at: at?.toISOString() })
    const successor = { taskKey: task, scope, content, occurrence: occurrence === undefined ? occurrenceOf({ scope, content, kind: says.kind, recheck }) : keyed(occurrence), ...(grade && { grade }), ...(recheck !== undefined && { recheck }), ...(holdsFrom && { validFrom: holdsFrom }), metadata: noted }
    let id: number
    if (replaces.length && why) {
      const done = await engine.supersede({ successor, reason: why, predecessors: replaces.map((id) => ({ entry: ref(id), expectedRevision: String(one(id)?.revision) })) })
      if (!done.applied) throw new Error('what this was to take the place of does not hold any more')
      id = idOf(done.successor)
    } else id = idOf((await engine.remember({ ...successor, supersedes: replaces.map(ref) })).reference)
    for (const source of from) if (source !== id) tie(id, source, 'comes-from', 'led-to', !isMade)
    return id
  }
  /** Says something else of one than what was noted. Its words stay. */
  const amend = async ({ scope, content, occurrence, noted }: Entry, says: Readonly<Record<string, string | undefined>>, grade?: Grade): Promise<void> => void (await engine.remember({ taskKey: task, scope, content, ...(occurrence !== undefined && { occurrence }), ...(grade && { grade }), metadata: restated(noted, says) }))
  /** Holds no longer, and `by` took its place where that is given. Nothing happens where it did not any more. */
  const end = async (id: number, reason: string, by?: number): Promise<boolean> => (await engine.end(task, ref(id), { reason, at: now(), ...(by !== undefined && { successor: ref(by) }) })).outcome === 'ended'
  /** What was put to an end holds again, as another entry that is the same in all else and takes the place of that one: lyntai has none come back. Of what a dream made only the one is left. */
  async function again({ id, scope, content, grade, recheck, noted, from, kind, occurrence, at, written, confirmed, derived }: Entry): Promise<number> {
    const says = restated(noted, { at: (at ?? written).toISOString(), ...(kind === 'lived' && { event: noted.event ?? occurrence }) }), made = idOf((await engine.remember({ taskKey: task, scope, content, grade, ...(recheck !== undefined && { recheck }), occurrence: randomUUID(), metadata: says, supersedes: derived ? [] : [ref(id)] })).reference)
    if (confirmed) await engine.confirm(task, ref(made), { outcome: 'held', at: confirmed })
    for (const source of from) tie(made, source, 'comes-from', 'led-to', !derived)
    if (derived) graph.delete(engine.name, [id])
    return made
  }
  /** Lets go of these, with their words and with all that dreams made of them. What such a dream had taken the place of holds again. */
  async function drop(ids: Iterable<number>): Promise<void> {
    const gone = new Set(ids)
    for (let next = [...gone]; next.length; ) {
      next = entries({ ids: rows.ties(next, 'comes-from', { into: true }).map(({ from }) => from) }, ({ id, derived }) => derived && !gone.has(id)).map(({ id }) => id)
      for (const id of next) gone.add(id)
    }
    if (!gone.size) return
    const before = entries({ ids: rows.replacedBy(gone) }, ({ id, derived }) => derived && !gone.has(id))
    graph.delete(engine.name, [...gone])
    // One that would not stand any more is made anew by a night, or not at all.
    for (const one of before) if (isLoose(one)) graph.delete(engine.name, [one.id]); else await again(one)
    rows.tidy()
  }

  return {
    task, engine, book, ref, entries, one, holds, isLoose, told, recall, recallKept, change, tie, write, amend, end, again, drop,
    ties: rows.ties, untie: rows.untie,
    /** These with all that they took the place of, or that took theirs. */
    versions(ids: Iterable<number>): Entry[] {
      const all = new Set(ids)
      for (let next = [...all]; next.length; ) {
        next = [...entries({ ids: next }).flatMap(({ validity }) => validity.supersededBy ?? []), ...rows.replacedBy(next)].filter((id) => !all.has(id))
        for (const id of next) all.add(id)
      }
      return entries({ ids: all })
    },
    /** What this took the place of, the last first, and not what it only came back from. */
    earlier({ id, content }: Entry): Entry[] {
      const all: Entry[] = [], seen = new Set([id])
      for (let next = [id]; next.length; ) {
        const before = entries({ ids: rows.replacedBy(next).filter((id) => !seen.has(id)) }).toReversed()
        next = before.map(({ id }) => (seen.add(id), id))
        all.push(...before)
      }
      return all.filter((one) => one.content !== content)
    },
    confirm: (id: number, at = now()) => engine.confirm(task, ref(id), { outcome: 'held', at }),
    notes: <T>(begins: string): { name: string; value: T }[] => rows.notes(task, begins).map(({ name, value }) => ({ name, value: JSON.parse(value) as T })),
    note: (name: string, value?: unknown): void => rows.note(task, name, value === undefined ? undefined : JSON.stringify(value)),
    /** All of them, for good. Says how many there were. */
    async forget(): Promise<number> {
      const { length } = rows.ids(task)
      await engine.forget(task)
      graph.forget(`${engine.name}/own`, task, undefined)
      return length
    }
  }
}

/** One of them on a line of its own, with whose it is, its day and what is known of it beside. */
export function lineOf(memory: Memory, one: Entry & Pick<Partial<Found>, 'reach'>, { by, remark }: { by?: string | undefined; remark?: string | undefined } = {}): string {
  const { id, content, note, reach, derived, from, validity: { end, supersededBy, endedReason } } = one, [before] = memory.earlier(one), why = (reason: string | undefined) => (reason ? `: ${reason}` : '')
  const notes = [
    note, reach && `by way of [${reach.from.id}]: ${reach.kind}`, derived && `made of ${from.map((id) => `[${id}]`).join(', ')}, and nobody's own words`, end && `until ${dayOf(end)}${supersededBy === undefined ? '' : ', then replaced'}${why(endedReason)}`,
    before?.validity.end && `until ${dayOf(before.validity.end)} it was "${before.content}"${why(before.validity.endedReason)}`, remark
  ].filter(Boolean)
  return flatten(`- [${id}] ${by ? `${by}, ` : ''}${dayOf(whenOf(one))}: ${content}${notes.length ? ` (${notes.join('; ')})` : ''}`)
}
