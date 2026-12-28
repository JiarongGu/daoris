// Where each memory is: under a name in the file of all, or in a file that was there before, which goes on being whoever's it was. Of such a file nothing is changed
// but under the one name that was chosen in it, it is marked with nothing, and none is made where there is none any more.
import { graphMemory, sequenceLinking, sqliteStores, threadLinking } from 'lyntai'
import { feelingLenses, feelingWander } from 'lyntai/feelings'
import { matterBook } from 'lyntai/matters'
import { existsSync, renameSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { carry } from './earlier.ts'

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

/** A file that is open, with what is in it under one name. What was said in one conversation is one thread. */
function openFile(file: string, name: string, now: () => Date) {
  const db = new DatabaseSync(file, { timeout: 5000 })
  try {
    // So others can read it while it is written to.
    db.exec('PRAGMA journal_mode = WAL')
    const { graph, curated } = sqliteStores(db, { now }), parts = { now, linking: [sequenceLinking(), threadLinking({ key: 'talk' })], lenses: feelingLenses }, engine = graphMemory(name, graph, {}, parts)
    // Where something is looked up, what is told every time takes no places from what has the words.
    return { db, graph, curated, engine, search: graphMemory(name, graph, { authoritativeReserve: 0 }, parts), book: matterBook(engine, { now }), feelings: feelingWander(engine, { threadKey: 'talk' }) }
  } catch (error) {
    db.close()
    throw error
  }
}
type Opened = ReturnType<typeof openFile>
export type Its = Opened & Sides & { task: string; /** The same for all who have one memory. */ key: string }

/** What is noted of somebody beside all they remember, by a name for each. It is in lyntai's catalogue and switched off there, so nobody is told it. */
const NOTE = 'daoris.note'
export function notesOf({ curated, task: taskKey }: Pick<Its, 'curated' | 'task'>) {
  const rows = (scope?: string) => curated.list({ kind: NOTE, taskKey, ...(scope !== undefined && { scope }), limit: Number.MAX_SAFE_INTEGER })
  return {
    read: <T,>(name: string): T | undefined => { const [row] = rows(name); return row && (JSON.parse(row.content) as T) },
    /** All of them that begin so, by what comes after that. */
    all: <T,>(begins: string): Map<string, T> => new Map(rows().flatMap(({ scope = '', content }) => (scope.startsWith(begins) ? [[scope.slice(begins.length), JSON.parse(content) as T] as const] : []))),
    write(scope: string, value?: unknown): void {
      const [row] = rows(scope), content = JSON.stringify(value)
      if (value === undefined) { if (row) curated.remove(row.id) } else if (row) curated.update(row.id, { content })
      else curated.add({ kind: NOTE, content, enabled: false, taskKey, scope })
    }
  }
}

/** `taskOf` is the name that lyntai has in our own file for whose it is, and `placeOf` where it is instead. */
export function openPlaces(file: string, { taskOf, placeOf, now }: { taskOf(owner: Owner): string; placeOf(owner: Owner): Place | undefined; now(): Date }) {
  const files = new Map<string, Opened>(), carried = new Set<string>(), keyOf = (file: string, engine: string) => `${engine}|${process.platform === 'win32' ? resolve(file).toLowerCase() : resolve(file)}`
  function its(file: string, engine: string, task: string, sides: Sides, isNew = false): Its {
    const at = keyOf(file, engine), key = `${at}|${task}`
    if (!files.has(at) && !isNew && !existsSync(file)) throw new Error(`the file with what they remember is not there any more: ${file}`)
    const there = files.get(at) ?? openFile(file, engine, now), one = { ...there, ...sides, task, key }
    files.set(at, there)
    if (!carried.has(key)) carry(one)
    carried.add(key)
    return one
  }
  /** Their name in our own file, also while they remember in another one. */
  const home = (owner: Owner): Its => its(file, 'memory', taskOf(owner), sidesOf(), true)
  const { db } = openFile(file, 'memory', now)
  db.exec(`PRAGMA user_version = ${WRITES}`)
  db.close()
  return {
    home,
    of(owner: Owner): Its { const place = placeOf(owner); return place ? its(place.file, place.engine ?? 'memory', place.task, sidesOf(place)) : home(owner) },
    close(): void { for (const { db } of files.values()) db.close() }
  }
}
