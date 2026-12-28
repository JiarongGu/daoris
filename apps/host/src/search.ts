// What was said in any conversation, found by any part of a word. Orca can search too, but what it makes ready for that takes a sentence of Chinese for one
// word, so that nothing within it is found, and is made of all that the person said to any agent on this computer. Every conversation that is Daoris's
// stands in Orca's own book, whoever it is with, and that is gone through here. What a window does not show is not found either.
import { getProfileUserDataPath, journalDomainDatabasePath, quietBotAnswer, withoutNativeChatVisualDirectiveLines, wordsByPhone, type ItemBody, type Room, type RoomMessage } from '@daoris/refs/orca'
import { rowsWith } from './book.ts'
import { companionIn, isInRoom, type Orca } from './orca.ts'

/** So much of a message is told, with the words in it. */
const BEFORE = 24, WHOLE = 160

/** So many conversations, the one with the latest word first, each by its last message that has all of these words. `among` are the only ones that count. */
export async function searchSaid(orca: Orca, { query, among }: { query: string; among?: readonly string[] }, most = 40): Promise<{ session: string; said: string; /** The row it stands in, or in a room the line there. */ line: string }[]> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean), found = new Map<string, { at: number; said: string; line: string }>(), wanted = among && new Set(among), companions = new Map<string, boolean>()
  if (!words.length) return []
  const take = (session: string, line: string, at: number, whole: string) => {
    if ((found.get(session)?.at ?? 0) > at) return
    const text = whole.replace(/\s+/g, ' ').trim(), low = text.toLowerCase()
    if (!words.every((word) => low.includes(word))) return
    const from = Math.max(0, low.indexOf(words[0]!) - BEFORE)
    found.set(session, { at, line, said: `${from ? '…' : ''}${text.slice(from, from + WHOLE)}${from + WHOLE < text.length ? '…' : ''}` })
  }
  const isCompanions = (session: string) => companions.get(session) ?? companions.set(session, isInRoom(session) || !!companionIn(orca, session)).get(session)!

  for await (const { session, id, row } of rowsWith(journalDomainDatabasePath(getProfileUserDataPath()), words, wanted)) {
    const { observedAt: at, body } = JSON.parse(row) as { observedAt: number; body: Extract<ItemBody, { kind: 'message' }> }
    // Orca's words, those of a set time, and those of another agent are told in a line of their own. Somebody in a room is told all of it at once, with more.
    // What came from a phone is told as it was written there, whoever wrote it.
    if (body.role === 'user' && (isInRoom(session) || body.from || body.automationRun || (body.origin && !body.asker) || body.command)) continue
    const text = wordsByPhone(body)
    take(session, id, at, body.role === 'assistant' ? quietBotAnswer(withoutNativeChatVisualDirectiveLines(text), { botAnswer: isCompanions(session), streaming: false, inAutomationTurn: false, inActingTurn: false }).words : text)
  }
  // What the person said in a room stands with the room.
  const { groups } = (await orca.call('bots.groups.list')) as { groups: Room[] }
  for (const { id: groupId, members, threads = [] } of groups) for (const { threadId, sessions } of [{ threadId: undefined, sessions: members }, ...threads.map(({ id, members }) => ({ threadId: id, sessions: members }))]) {
    const session = sessions.find(({ sessionId }) => !wanted || wanted.has(sessionId))?.sessionId
    if (!session) continue
    const { messages } = (await orca.call('bots.groups.read', { groupId, ...(threadId && { threadId }) })) as { messages: RoomMessage[] }
    for (const { id, createdAt, text } of messages) take(session, `said-${id}`, createdAt, text)
  }
  return [...found].sort(([, one], [, other]) => other.at - one.at).slice(0, most).map(([session, { said, line }]) => ({ session, said, line }))
}
