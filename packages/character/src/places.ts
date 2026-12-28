// Where each memory is: under a name in the file of all, or in a file that was there before, which goes on being whoever's it was. Of such a file nothing is changed
// but under the one name that was chosen in it, it is marked with nothing, and none is made where there is none any more.
import { graphMemory, kindWeighted, lookupLens, sequenceLinking, sqliteStores, threadLinking } from 'lyntai'
import { feelingLenses } from 'lyntai/feelings'
import { matterBook } from 'lyntai/matters'
import { existsSync, renameSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { memoryOf, type Memory, type Opened } from './memory.ts'
import { openRows } from './rows.ts'

/** Whose memory it is. */
export type Owner = `companion/${string}` | `project/${string}`
/** A file that was there before, and the names it has: whose memory it is, the person, and whoever remembers it. */
export type Place = { file: string; task: string; engine?: string | undefined; person?: string | undefined; self?: string | undefined }
/** Whose memories are in a file, by the names it has for them, how many there are, and who said how many of them. */
export type Named = { engine: string; task: string; entries: number; by: { name: string; entries: number }[] }

export const PERSON = 'the person', SELF = 'they themselves', NIGHT = 'a night'

/** The version of what lyntai writes that a file of ours has, as we note it there: an earlier one cannot open it any more once it was opened by this one. */
const WRITES = 4
const columnsOf = (db: DatabaseSync, table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(({ name }) => name)
/** Whether this version would bring a file up to date as it opens it, by what is in it. */
const isOfToday = (db: DatabaseSync): boolean => !columnsOf(db, 'lyntai_memory_node').includes('entry_kind') && columnsOf(db, 'lyntai_memory_note').length > 0 && columnsOf(db, 'lyntai_version_info').length > 0
/** Copies a file as it stands before it is opened by this version for the first time, and gives back where to. One that was there before goes by what is in it and not by
 *  our mark, and `always` where it was only just chosen. What was copied before is never written over. */
export async function keepBefore(file: string, { isOurs = true, always = false }: { isOurs?: boolean; always?: boolean } = {}): Promise<string | undefined> {
  if (!existsSync(file)) return undefined
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    if ((isOurs ? (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version >= WRITES : isOfToday(db)) && !always) return undefined
    let copy = `${file}.before`
    for (let nth = 1; existsSync(copy); nth++) copy = `${file}.before-0.3${nth > 1 ? `-${nth}` : ''}`
    rmSync(`${copy}.new`, { force: true })
    // In one step: whoever writes to it meanwhile would have it begin anew each time.
    await backup(db, `${copy}.new`, { rate: 2 ** 31 - 1 })
    renameSync(`${copy}.new`, copy)
    return copy
  } finally {
    db.close()
  }
}

/** Nothing is written to the file. */
export async function namesIn(file: string): Promise<Named[]> {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const columns = columnsOf(db, 'lyntai_memory_node'), isTold = `n.engine NOT LIKE '%/own'${columns.includes('standing') ? " AND (n.standing IS NULL OR n.standing = 'beside')" : ''}`
    if (!columns.length) return []
    const who = columnsOf(db, 'lyntai_memory_node_meta').length ? (db.prepare(`SELECT n.engine, n.task_key AS task, m.value AS name, count(DISTINCT n.id) AS entries FROM lyntai_memory_node n JOIN lyntai_memory_node_meta m ON m.node_id = n.id AND m.key IN ('said.by', 'moment.by', 'by') WHERE ${isTold} GROUP BY 1, 2, 3 ORDER BY 4 DESC, 3`).all() as { engine: string; task: string; name: string; entries: number }[]) : []
    return (db.prepare(`SELECT n.engine, n.task_key AS task, count(*) AS entries FROM lyntai_memory_node n WHERE ${isTold} GROUP BY 1, 2 ORDER BY 3 DESC`).all() as { engine: string; task: string; entries: number }[])
      .map(({ engine, task, entries }) => ({ engine, task, entries, by: who.filter((one) => one.engine === engine && one.task === task).slice(0, 20).map(({ name, entries }) => ({ name, entries })) }))
  } finally {
    db.close()
  }
}

/** Whose word something is, whatever a file calls them, and what to call them there. Somebody else can have any name, also one that we have for the two
 *  or that a model is told of them. */
export type Sides = { sideOf(by: string | undefined): string; nameOf(side: string): string; otherOf(name: string): string }
const sidesOf = ({ person, self }: Pick<Place, 'person' | 'self'> = {}): Sides => ({
  sideOf: (by = '') => (by === person ? PERSON : by === self ? SELF : by),
  nameOf: (side) => (side === PERSON ? (person ?? PERSON) : side === SELF ? (self ?? SELF) : side),
  otherOf: (name) => ([PERSON, SELF, NIGHT, 'me', 'you', person, self].includes(name) ? `${name} (somebody else)` : name)
})
type InTurn = <T>(step: () => Promise<T>) => Promise<T>
export type Its = Sides & { memory: Memory; /** One after the other, for all who have a memory in the same file: several changes that belong together can be under way in it. */ inTurn: InTurn }
function turns(): InTurn {
  let last: Promise<unknown> = Promise.resolve()
  return (step) => { const done = last.then(step); last = done.catch(() => {}); return done }
}

/** The ties by which one thing is followed from its beginning to its end: what was said in the same conversation, and what came of something. Two of them are of the samples of lyntai's forerunner. */
const STORY = ['precedes-in-thread', 'follows-in-thread', 'comes-from', 'led-to', 'left-open-by', 'settles']
function openFile(file: string, name: string, now: () => Date): Opened {
  const db = new DatabaseSync(file, { timeout: 5000 })
  try {
    // So others can read it while it is written to.
    if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
    const { graph } = sqliteStores(db, { now }), rows = openRows(db, name), [lens, looksBack] = Object.entries(feelingLenses)[0]!
    const engine = graphMemory(name, graph, { authoritativeReserve: 0, logReviews: false }, {
      now, seeds: rows.seeds, linking: [sequenceLinking(), threadLinking({ key: 'talk' })],
      // What is near only by its words is looked for by the index alone, so that much can be.
      lenses: { near: { ...lookupLens, seeds: ({ name }) => name === 'words' }, [lens]: { ...looksBack, traversal: kindWeighted(Object.fromEntries(STORY.map((kind) => [kind, 1])), { otherKinds: 0 }) } }
    })
    return { db, graph, engine, rows, book: matterBook(engine, { now }), now }
  } catch (error) {
    db.close()
    throw error
  }
}

/** `taskOf` is the name that lyntai has in our own file for whose it is, and `placeOf` where it is instead. */
export function openPlaces(file: string, { taskOf, placeOf, now }: { taskOf(owner: Owner): string; placeOf(owner: Owner): Place | undefined; now(): Date }) {
  /** By where they are, each with what is open of it by the name of its entries. */
  const files = new Map<string, { inTurn: InTurn; under: Map<string, Opened> }>()
  function opened(file: string, engine = 'memory', isNew = false): { inTurn: InTurn; there: Opened } {
    const path = process.platform === 'win32' ? resolve(file).toLowerCase() : resolve(file), { inTurn, under } = files.get(path) ?? { inTurn: turns(), under: new Map<string, Opened>() }
    if (!under.has(engine) && !isNew && !existsSync(file)) throw new Error(`the file with what they remember is not there any more: ${file}`)
    const there = under.get(engine) ?? openFile(file, engine, now)
    files.set(path, { inTurn, under: under.set(engine, there) })
    return { inTurn, there }
  }
  const own = opened(file, undefined, true)
  own.there.db.exec(`PRAGMA user_version = ${WRITES}`)
  /** Their name in our own file, also while they remember in another one. */
  const home = (owner: Owner): Its => ({ ...sidesOf(), memory: memoryOf(own.there, taskOf(owner)), inTurn: own.inTurn })
  return {
    home,
    of(owner: Owner): Its {
      const place = placeOf(owner)
      if (!place) return home(owner)
      const { inTurn, there } = opened(place.file, place.engine)
      return { ...sidesOf(place), memory: memoryOf(there, place.task), inTurn }
    },
    async close(): Promise<void> { for (const { inTurn, under } of files.values()) await inTurn(async () => { for (const { db } of under.values()) db.close() }) }
  }
}

/** A memory of its own for as long as something takes. */
export async function forNow<T>(work: (memory: Memory) => Promise<T>): Promise<T> {
  const there = openFile(':memory:', 'memory', () => new Date())
  try {
    return await work(memoryOf(there, 'all'))
  } finally {
    there.db.close()
  }
}
