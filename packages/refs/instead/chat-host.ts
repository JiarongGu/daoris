// Stands in for one function of Orca's while it is bundled: the one its runtime installs the session host with. The runtime decides all that
// the host needs, for a companion's chats as for a worker's. The rooms add to it here, in the one host there is.
import { ensureStructuredAgentSessionHost as orcas } from '../../../refs/orca/src/main/runtime/agent-session/installation/structured-agent-session-runtime'

export * from '../../../refs/orca/src/main/runtime/agent-session/installation/structured-agent-session-runtime'

type Needs = Exclude<Parameters<typeof orcas>[0], () => unknown>
let ours: (theirs: Needs) => Needs = (theirs) => theirs

/** Asked once, as the host is installed. */
export function setHostNeeds(more: typeof ours): void {
  ours = more
}

export const ensureStructuredAgentSessionHost: typeof orcas = (needs, ...about) => orcas(() => ours(typeof needs === 'function' ? needs() : needs), ...about)
