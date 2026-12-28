// Words that came from a phone: whether the person themself wrote them there, and what they are without all that Orca puts around them for an agent.
import type { AgentJournalItemBody } from '../../../refs/orca/src/shared/agent-session/journal/agent-session-journal-types'
import { botMemorySourceLabel, botMemorySourcesOf } from '../../../refs/orca/src/shared/bots/turns/bot-memory-source'
import { connectorMessageShownBlocks } from '../../../refs/orca/src/shared/connector-asker-prompt'

type Message = Extract<AgentJournalItemBody, { kind: 'message' }>
export type ByPhone = Message & { asker: NonNullable<Message['asker']> }

/** Somebody wrote it in Telegram or Feishu. What came from there of which nobody can say who wrote it is none. */
export const isByPhone = (body: AgentJournalItemBody): body is ByPhone => body.kind === 'message' && body.role === 'user' && body.origin === 'connector' && !body.memorySource && !!body.asker
/** The person did, with their own hands: neither another application nor another bot of theirs. */
export const isThePersons = ({ asker }: ByPhone): boolean => asker.role === 'owner' && !asker.app && !asker.via
/** Whose word it is where somebody else wrote it there, as a line on a bot's page is marked with it. */
export const whoElse = (body: AgentJournalItemBody): string | undefined => (isByPhone(body) && !isThePersons(body) ? (botMemorySourceLabel([botMemorySourcesOf([body])]) ?? 'Somebody') : undefined)
export const wordsByPhone = (body: Pick<Message, 'role' | 'blocks' | 'origin' | 'asker'>): string => connectorMessageShownBlocks({ ...body, blocks: [...body.blocks] }).flatMap((block) => (block.type === 'text' ? block.text : [])).join('\n')
