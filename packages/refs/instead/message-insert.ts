// Stands in for where every word from one agent to another is written down. It is settled by now whom it goes to, so that whoever listens hears it, and
// nothing else comes of it.
import * as theirs from '../../../refs/orca/src/main/runtime/orchestration/db/messages/message-insert'
import { currentRunCoordinatorOrcaSessionId } from '../../../refs/orca/src/main/runtime/orchestration/db/runs/run-coordinator-orca-session'
import { parseOrcaSessionAddress } from '../../../refs/orca/src/shared/agent-session/identity/orca-session-address'
import { arranging } from '../src/arranging'

export * from '../../../refs/orca/src/main/runtime/orchestration/db/messages/message-insert'

export class MessageStore extends theirs.MessageStore {
  /** The conversation behind an address, where there is one: a piece of work stands for whoever handed it out. */
  private conversationOf(address: string): string {
    const run = address.startsWith('run:') ? this.orchestration.runs.getRun(address.slice('run:'.length)) : undefined
    return parseOrcaSessionAddress(address) ?? (run ? currentRunCoordinatorOrcaSessionId(run) : null) ?? address
  }
  override insertMessage(message: theirs.MessageInsert): ReturnType<theirs.MessageStore['insertMessage']> {
    const row = super.insertMessage(message), { type = 'status', subject, body, handled, addressedSession } = message
    // A heartbeat says nothing, and what is only kept on record reaches nobody.
    if (type === 'heartbeat' || handled) return row
    const from = this.conversationOf(message.from), to = addressedSession ?? this.conversationOf(message.to), text = [subject, body].filter(Boolean).join('\n\n')
    // What it was written down with can still be taken back as a whole, and then nothing was said.
    queueMicrotask(() => {
      if (this.db.prepare('SELECT 1 FROM messages WHERE id = ?').get(row.id)) arranging.tell({ kind: 'mail', place: to, from, text, named: true, among: [] }, [to])
    })
    return row
  }
}
