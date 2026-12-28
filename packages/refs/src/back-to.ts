// Which words of the person's a conversation can go back to before, as Orca offers them. It asks nothing of Node, so a window reads it.
import { agentSessionRewindContextFloor, agentSessionRewindTargetIds } from '../../../refs/orca/src/shared/agent-session/lifecycle/rewind/agent-session-rewind-targets'
import { savedRewindKeys } from '../../../refs/orca/src/shared/agent-session/lifecycle/rewind/agent-session-rewind'

type Kept = Parameters<typeof agentSessionRewindTargetIds>[0]
/** `portable` is said by the agent that is there now: it goes on in a conversation of its own, from any of the words. Any other goes back within what its maker's
 *  program has kept, so what was said to another maker's agent before it took over at `switchedAt` is not to be had there, though Orca offers it and refuses then:
 *  those are `theirs`. */
export function backTo(kept: Kept, { maker, portable, switchedAt }: { maker: string; portable: boolean; switchedAt: number }): { can: ReadonlySet<string>; theirs: ReadonlySet<string> } {
  const offered = agentSessionRewindTargetIds(kept, agentSessionRewindContextFloor({ items: kept.items, epoch: null }, undefined), portable)
  if (portable) return { can: offered, theirs: new Set() }
  const keys = savedRewindKeys(kept.submissions), theirs = new Set<string>()
  // Codex goes back in the one it is in, and begins another each time it takes over. The others go by the message itself.
  for (const { itemId, sequence } of kept.items) if (offered.has(itemId) && sequence < switchedAt && (maker === 'codex' || keys.nativeIdentity(itemId)?.provider !== maker)) theirs.add(itemId)
  return { can: new Set([...offered].filter((id) => !theirs.has(id))), theirs }
}
