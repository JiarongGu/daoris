// Stands in for whether there is something for a night to go over. Of some conversations it is not to hear. And what was written on a phone counts as what was written
// in the window does, whoever wrote it: Orca leaves that out, and would have no night after it. What was said, and by whom, a night has from what is remembered.
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up'
import { isByPhone } from '../src/by-phone'

export * from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up'

/** The title a night is told of a conversation, or nothing where it is not to hear of that one. */
type Day = (sessionId: string, title: string | null) => string | null | undefined
let day: Day = (_, title) => title
export function setDay(how: Day): void {
  day = how
}

export const chatsSpokenInSince: typeof theirs.chatsSpokenInSince = (records, since) =>
  theirs.chatsSpokenInSince(records, since).flatMap((record) => {
    const { sessionId, conversationName = null } = record as unknown as { sessionId: string; conversationName?: string | null }, title = day(sessionId, conversationName)
    return title === undefined ? [] : [{ ...record, conversationName: title }]
  })
export const ownerChatLines: typeof theirs.ownerChatLines = (journal, since) => theirs.ownerChatLines({ ...journal, items: journal.items.map((row) => (isByPhone(row.body) ? { ...row, body: { ...row.body, origin: undefined, asker: undefined } } : row)) }, since)
