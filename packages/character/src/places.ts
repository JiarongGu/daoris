// Where each memory is: under a name in the file of all, or in a file that was there before, which goes on being whoever's it was. Of such a file nothing is changed
// but under the one name that was chosen in it, it is marked with nothing, and none is made where there is none any more.
import { openMemory, type Memory } from 'lyntai'
import { openMatters, type Matters } from 'lyntai/matters'
import { existsSync, renameSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'

/** Whose memory it is. */
export type Owner = `companion/${string}` | `project/${string}`
/** A file that was there before, and the names it has: whose memory it is, the person, and whoever remembers it. */
export type Place = { file: string; task: string; engine?: string | undefined; person?: string | undefined; self?: string | undefined }
/** Whose memories are in a file, by the names it has for them, how many there are, and who said how many of them. */
export type Named = { engine: string; task: string; entries: number; by: { name: string; entries: number }[] }

export const PERSON = 'the person', SELF = 'they themselves', NIGHT = 'a night'

/** The version of lyntai that last wrote a file of ours, as we note it there: an earlier one cannot open it any more once it was opened by this one. */
const WRITES = 3
/** What a file of today has in it, by which one is known that this version would bring up to date as it opens it. */
const TODAY = ['derived', 'reason_came']
const columnsOf = (db: DatabaseSync) => (db.prepare('PRAGMA table_info(lyntai_memory_node)').all() as { name: string }[]).map(({ name }) => name)
/** Copies a file as it stands before it is opened by this version for the first time, and gives back where to. One that was there before goes by what is in it and not by
 *  our mark, and `always` where it was only just chosen. What was copied before is never written over. */
export async function keepBefore(file: string, { isOurs = true, always = false }: { isOurs?: boolean; always?: boolean } = {}): Promise<string | undefined> {
  if (!existsSync(file)) return undefined
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const isOfToday = isOurs ? (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version >= WRITES : TODAY.every((name) => columnsOf(db).includes(name))
    if (isOfToday && !always) return undefined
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
    const columns = columnsOf(db), isTold = columns.includes('standing') ? "(n.standing IS NULL OR n.standing = 'beside')" : '1'
    if (!columns.length) return []
    const hasWho = !!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'lyntai_memory_node_meta'").get()
    const who = hasWho ? (db.prepare(`SELECT n.engine, n.task_key AS task, m.value AS name, count(DISTINCT n.id) AS entries FROM lyntai_memory_node n JOIN lyntai_memory_node_meta m ON m.node_id = n.id AND m.key IN ('said.by', 'moment.by') WHERE ${isTold} GROUP BY 1, 2, 3 ORDER BY 4 DESC`).all() as { engine: string; task: string; name: string; entries: number }[]) : []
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
type Opened = { memory: Memory; book: Matters }
export type Its = Opened & Sides & { taskKey: string; /** The same for all who have one memory. */ key: string }

/** `taskOf` is the name that lyntai has in our own file for whose it is, and `placeOf` where it is instead. */
export function openPlaces(file: string, { taskOf, placeOf, now }: { taskOf(owner: Owner): string; placeOf(owner: Owner): Place | undefined; now(): Date }) {
  const files = new Map<string, Opened>(), keyOf = ({ file, engine = 'memory' }: Pick<Place, 'file' | 'engine'>) => `${engine}|${process.platform === 'win32' ? resolve(file).toLowerCase() : resolve(file)}`
  function opened(key: string, open: () => Memory): Opened {
    const there = files.get(key)
    if (there) return there
    const memory = open(), one = { memory, book: openMatters(memory, { now }) }
    files.set(key, one)
    return one
  }
  const own = opened(keyOf({ file }), () => {
    const memory = openMemory(file, { now, threadKey: 'talk', apart: { feeling: true } }), db = new DatabaseSync(file)
    db.exec(`PRAGMA user_version = ${WRITES}`)
    db.close()
    return memory
  })
  /** Their name in our own file, also while they remember in another one. */
  const home = (owner: Owner): Its => { const taskKey = taskOf(owner); return { ...own, ...sidesOf(), taskKey, key: `${keyOf({ file })}|${taskKey}` } }
  return {
    home,
    of(owner: Owner): Its {
      const place = placeOf(owner)
      if (!place) return home(owner)
      const key = keyOf(place)
      // How it has its kinds is for all in it, so it stays as it is.
      if (!files.has(key) && !existsSync(place.file)) throw new Error(`the file with what they remember is not there any more: ${place.file}`)
      return { ...opened(key, () => openMemory(place.file, { now, threadKey: 'talk', ...(place.engine && { engine: place.engine }) })), ...sidesOf(place), taskKey: place.task, key: `${key}|${place.task}` }
    },
    close(): void {
      for (const { memory } of files.values()) memory.close()
    }
  }
}
