// Stands in for what a night goes over. Of some conversations it is not to hear, and of others it is told what they were about: Orca hands on no more of one
// than its title and what was said. What the person said on their phone is theirs as in the window, where Orca leaves it out, and what others said there is
// told with who that was.
import { botMemorySourceLabel, botMemorySourcesOf } from '../../../refs/orca/src/shared/bots/turns/bot-memory-source'
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up'
import { isByPhone, isThePersons, wordsByPhone } from '../src/by-phone'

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

type Line = theirs.TidyUpChat['lines'][number] & { /** Neither the person nor the bot. */ who?: string }
type Row = Parameters<typeof theirs.ownerChatLines>[0]['items'][number]
/** As if the person had written it in the window. */
const asHere = (row: Row): Row => (isByPhone(row.body) && isThePersons(row.body) ? { ...row, body: { ...row.body, origin: undefined, asker: undefined, blocks: [{ type: 'text', text: wordsByPhone(row.body) }] } } : row)

export function ownerChatLines(journal: Parameters<typeof theirs.ownerChatLines>[0], since: number): Line[] {
  const items = journal.items.map(asHere), others = items.flatMap(({ body, observedAt }, at) => (isByPhone(body) && observedAt >= since ? [{ at, who: botMemorySourceLabel([botMemorySourcesOf([body])]) ?? 'Somebody', text: wordsByPhone(body).trim() }] : []))
  /** Those between two of the others' lines. Orca goes by all the rows to know whose turn each is, so the rest only stand as if from before. */
  const between = (after: number, before: number) => theirs.ownerChatLines({ ...journal, items: items.map((row, at) => (at > after && at < before ? row : { ...row, observedAt: -Infinity })) }, since)
  return [...others.flatMap(({ at, who, text }, nth): Line[] => [...between(others[nth - 1]?.at ?? -1, at), ...(text ? [{ by: 'owner', who, text } as const] : [])]), ...between(others.at(-1)?.at ?? -1, Infinity)]
}
