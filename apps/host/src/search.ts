// What was said in any conversation, found by any part of a word. Orca can search too, but what it makes ready for that takes a sentence of Chinese for one
// word, so that nothing within it is found, and is made of all that the person said to any agent on this computer. Every conversation that is Daoris's
// stands in Orca's own book, whoever it is with, and that is gone through here. It is only read.
import { getProfileUserDataPath, journalDomainDatabasePath } from '@daoris/refs/orca'
import { DatabaseSync } from 'node:sqlite'

/** The row that holds in each conversation, and not one from before the person went back in it. */
const SAID = `SELECT i.session_id AS session, i.payload_json AS row FROM journal_items i JOIN journal_chat_state c ON c.session_id = i.session_id AND c.epoch = i.epoch
  WHERE i.hidden = 0 AND i.root = 1 AND i.kind = 'message' AND i.message_role IN ('user', 'assistant')`
/** So much of a message is told, with the words in it. */
const BEFORE = 24, WHOLE = 160

/** So many conversations, the one with the latest word first, each by its last message that has all of these words. */
export function searchSaid(query: string, most = 40): { session: string; said: string }[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean), found = new Map<string, { at: number; said: string }>()
  if (!words.length) return []
  const db = new DatabaseSync(journalDomainDatabasePath(getProfileUserDataPath()), { readOnly: true })
  try {
    // As the row has it, where a quote and a new line are written otherwise. What stands around the words there is looked at below.
    const like = words.map((word) => `%${JSON.stringify(word).slice(1, -1).replace(/[\\%_]/g, '\\$&')}%`)
    for (const { session, row } of db.prepare(`${SAID}${" AND i.payload_json LIKE ? ESCAPE '\\'".repeat(words.length)}`).iterate(...like) as Iterable<{ session: string; row: string }>) {
      const { observedAt: at, body } = JSON.parse(row) as { observedAt: number; body: { blocks: { type: string; text?: string }[] } }
      if ((found.get(session)?.at ?? 0) > at) continue
      const text = body.blocks.flatMap((block) => (block.type === 'text' ? (block.text ?? '') : [])).join('\n').replace(/\s+/g, ' ').trim(), low = text.toLowerCase()
      if (!words.every((word) => low.includes(word))) continue
      const from = Math.max(0, low.indexOf(words[0]!) - BEFORE)
      found.set(session, { at, said: `${from ? '…' : ''}${text.slice(from, from + WHOLE)}${from + WHOLE < text.length ? '…' : ''}` })
    }
  } finally {
    db.close()
  }
  return [...found].sort(([, one], [, other]) => other.at - one.at).slice(0, most).map(([session, { said }]) => ({ session, said }))
}
