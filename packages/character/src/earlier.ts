// What the version before this one had noted beside the entries, in a table that lyntai still has and no call for: how far a conversation was heard, and what each night was. It is
// brought along once, as somebody's memory is first opened. The entries themselves lyntai brings up to date. This file can go once nobody has such a memory any more.
import { NIGHT, notesOf, type Its } from './places.ts'

/** A night of then. What it made is among the entries, each with its number. */
export type Before = { at: number; by: string; undone?: true; links: { text: string; between: string[] }[] }
type Noted = { at?: number; by?: string; undone?: true; links?: [from: number, to: number, text?: string][] }

export function carry(its: Its): void {
  const { db, graph, engine: { name: engine }, task } = its, table = "lyntai_memory_note WHERE engine = @engine AND task_key = @task AND (name GLOB 'daoris/*' OR name GLOB 'dreaming/*')"
  const rows = db.prepare(`SELECT name, value FROM ${table}`).all({ engine, task }) as { name: string; value: string }[], notes = notesOf(its), nights = new Map<string, Noted>()
  if (!rows.length) return
  const why = db.prepare("SELECT note FROM lyntai_memory_edge WHERE from_id = ? AND to_id = ? AND kind = 'reminds-of'"), wordsOf = (id: number) => graph.get(engine, id)?.content
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const { name, value } of rows) {
      const [, night] = /^(?:daoris\/night|dreaming)\/(\d+)$/.exec(name) ?? []
      if (night) nights.set(night, { ...nights.get(night), ...(JSON.parse(value) as Noted) })
      else if (name.startsWith('daoris/')) notes.write(name.slice('daoris/'.length), JSON.parse(value))
    }
    for (const [id, { at = 0, by = NIGHT, undone, links = [] }] of nights) {
      const tied = undone ? [] : links.flatMap(([from, to, text = String((why.get(from, to) as { note: string | null } | undefined)?.note ?? '')]) => { const between = [wordsOf(from), wordsOf(to)].filter((one) => one !== undefined); return between.length === 2 ? [{ text, between }] : [] })
      notes.write(`night/${id}`, { at, by, undone, links: tied } satisfies { [Key in keyof Before]: Before[Key] | undefined })
    }
    db.prepare(`DELETE FROM ${table}`).run({ engine, task })
    db.exec('COMMIT')
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  }
}
