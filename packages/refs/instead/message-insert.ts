// Stands in for where every word from one agent to another is written down. Each passes the kernel here, but for those that did so on their way. It
// is settled by now whom it goes to, so that whoever listens hears it, and nothing else comes of it.
import * as theirs from '../../../refs/orca/src/main/runtime/orchestration/db/messages/message-insert'
import { arranging } from '../src/arranging'

export * from '../../../refs/orca/src/main/runtime/orchestration/db/messages/message-insert'

export class MessageStore extends theirs.MessageStore {
  override insertMessage(message: theirs.MessageInsert): ReturnType<theirs.MessageStore['insertMessage']> {
    const row = super.insertMessage(message), { from, to, type = 'status', subject, body } = message
    // A heartbeat says nothing.
    if (type !== 'heartbeat') arranging.pass({ kind: 'mail', place: to, from, text: [subject, body].filter(Boolean).join('\n\n'), named: true, among: [] }, [to])
    return row
  }
}
