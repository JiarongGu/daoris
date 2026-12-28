// Going through Orca's own book of all that was said, for rows that have some words in them. It is only read, and a stretch at a time: whatever else is asked of
// this process meanwhile has its turn in between.
import { DatabaseSync } from 'node:sqlite'
import { setImmediate } from 'node:timers/promises'

/** So many rows are a few milliseconds. */
const STRETCH = 1500
/** The row that holds in each conversation, and not one from before the person went back in it. */
const SAID = `SELECT i.session_id AS session, i.item_id AS id, i.payload_json AS row FROM journal_items i NOT INDEXED CROSS JOIN journal_chat_state c ON c.session_id = i.session_id AND c.epoch = i.epoch
  WHERE i.rowid > ? AND i.rowid <= ? AND i.hidden = 0 AND i.root = 1 AND i.kind = 'message' AND i.message_role IN ('user', 'assistant')`

/** As a row has the word, where a quote and a new line are written otherwise. The book knows only of plain letters that a small one and a large one are the
 *  same, so any other letter that has both stands for any at all. What was found is to be looked at once more. */
const like = (word: string) => `%${[...JSON.stringify(word).slice(1, -1)].map((one) => (one > '\x7f' && one.toLowerCase() !== one.toUpperCase() ? '_' : one.replace(/[\\%_]/, '\\$&'))).join('')}%`

/** The rows that can have all of these words, of these conversations or of all. */
export async function* rowsWith(book: string, words: readonly string[], among?: ReadonlySet<string>): AsyncGenerator<{ session: string; id: string; row: string }> {
  const db = new DatabaseSync(book, { readOnly: true })
  try {
    const { last } = db.prepare('SELECT max(rowid) AS last FROM journal_items').get() as { last: number | null }, find = db.prepare(`${SAID}${" AND i.payload_json LIKE ? ESCAPE '\\'".repeat(words.length)}`), wanted = words.map(like)
    for (let from = 0; from < (last ?? 0); from += STRETCH) {
      for (const one of find.all(from, from + STRETCH, ...wanted) as { session: string; id: string; row: string }[]) if (!among || among.has(one.session)) yield one
      await setImmediate()
    }
  } finally {
    db.close()
  }
}
