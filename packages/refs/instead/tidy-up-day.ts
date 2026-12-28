// Stands in for whether there is something for a night to go over. What was written on a phone counts as what was written in the window does, whoever wrote it: Orca
// leaves that out, and would have no night after it. What was said, and by whom, a night has from what is remembered.
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up'
import { isByPhone } from '../src/by-phone'

export * from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up'

export const ownerChatLines: typeof theirs.ownerChatLines = (journal, since) => theirs.ownerChatLines({ ...journal, items: journal.items.map((row) => (isByPhone(row.body) ? { ...row, body: { ...row.body, origin: undefined, asker: undefined } } : row)) }, since)
