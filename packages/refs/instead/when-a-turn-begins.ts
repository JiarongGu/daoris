// Stands in for the one way in which anybody but the person has an agent begin a turn. It begins once the kernel says that it may.
import * as theirs from '../../../refs/orca/src/main/runtime/orchestration/turn-delivery/send-agent-turn'
import { arranging } from '../src/arranging'

export * from '../../../refs/orca/src/main/runtime/orchestration/turn-delivery/send-agent-turn'

async function sends(send: theirs.StructuredSessionTurnSend | theirs.TerminalTurnSend<unknown>): Promise<unknown> {
  if (send.kind === 'terminal') return theirs.sendAgentTurn(send)
  await arranging.begin({ session: send.sessionId, from: send.callerKey })
  return theirs.sendAgentTurn(send)
}
// Orca has one signature for conversations and one for terminals, and what comes back is of the one that was asked.
export const sendAgentTurn = sends as typeof theirs.sendAgentTurn
