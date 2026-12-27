// Stands in for the one way in which anybody but the person has an agent begin a turn. It begins once the kernel says that it may.
// What came from a phone is told there as well once it was said: from the window the host tells it.
import * as theirs from '../../../refs/orca/src/main/runtime/orchestration/turn-delivery/send-agent-turn'
import { arranging } from '../src/arranging'
import { isByPhone, isThePersons, wordsByPhone } from '../src/by-phone'

export * from '../../../refs/orca/src/main/runtime/orchestration/turn-delivery/send-agent-turn'

async function sends(send: theirs.StructuredSessionTurnSend | theirs.TerminalTurnSend<unknown>): Promise<unknown> {
  if (send.kind === 'terminal') return theirs.sendAgentTurn(send)
  const { sessionId, turn: { body } } = send
  await arranging.begin({ session: sessionId, from: send.callerKey })
  const done = await theirs.sendAgentTurn(send)
  if (isByPhone(body) && done.kind !== 'refused') arranging.tell({ kind: 'words', place: sessionId, from: isThePersons(body) ? 'person' : `somebody/${body.asker.name ?? body.asker.userId}`, text: wordsByPhone(body), named: true, among: [] }, [sessionId])
  return done
}
// Orca has one signature for conversations and one for terminals, and what comes back is of the one that was asked.
export const sendAgentTurn = sends as typeof theirs.sendAgentTurn
