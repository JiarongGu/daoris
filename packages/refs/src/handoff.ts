// Stands in for one function of Orca's while it is bundled: what an agent is told that takes over a conversation from another maker's.
// Everything else of that file, and all that decides when a maker is changed, is Orca's as it is. Orca gives an excerpt of at most 36,000
// characters, whatever the next model holds, without who said what to whom in a room and without what is still to come back.
import { buildStructuredAgentSessionProviderHandoffText as orcas } from '../../../refs/orca/src/main/native-chat/agent-session-wire/operations/structured-agent-session-provider-handoff'

export * from '../../../refs/orca/src/main/native-chat/agent-session-wire/operations/structured-agent-session-provider-handoff'

type Journal = Parameters<typeof orcas>[0]
let ours: ((journal: Journal) => Promise<string | undefined>) | undefined

/** Asked as the first words are about to go to the next maker's agent, the one before being done, and again if they never reached it.
 *  Undefined leaves the conversation to Orca's own excerpt. */
export function setHandoffText(tell: typeof ours): void {
  ours = tell
}

export const buildStructuredAgentSessionProviderHandoffText: typeof orcas = async (journal, ...about) => (await ours?.(journal)) ?? (await orcas(journal, ...about))
