// Stands in for which conversations a night goes over. Of some it is not to hear, and of others it is told what they were about: Orca hands on no more of
// one than its title and what was said.
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up'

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
