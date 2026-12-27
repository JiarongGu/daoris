// Stands in for how a mail is put to whoever it wakes, for the one sentence under it that says where to answer: see ../src/answer-here.ts.
import * as theirs from '../../../refs/orca/src/main/runtime/orchestration/mailbox/structured-mail/structured-mail-source'
import { BOT_ITEM_MAIL_SENDER } from '../../../refs/orca/src/shared/bots/items/bot-item-mail-sender'
import { answersHere, mustSayIt } from '../src/answer-here'

export * from '../../../refs/orca/src/main/runtime/orchestration/mailbox/structured-mail/structured-mail-source'

/** For several in one. */
export const withConversationNotes: typeof theirs.withConversationNotes = (...of) => theirs.withConversationNotes(...of).map((blocks) => blocks.map((one) => ({ ...one, text: answersHere('mail', one.text) })))
/** For one by itself. Orca puts that sentence in by its own. */
export const structuredMailMessage: typeof theirs.structuredMailMessage = (input) => {
  const { body, whole } = theirs.structuredMailMessage(input)
  return { body: { ...body, blocks: body.blocks.map((one) => (one.type === 'text' ? { ...one, text: answersHere('mail', one.text) } : one)) }, whole }
}

export const mustFit = (): void => mustSayIt('mail', theirs.withConversationNotes('Your owner answered', {} as Parameters<typeof theirs.withConversationNotes>[1], { cliCommand: 'orca' }, BOT_ITEM_MAIL_SENDER)[0]![0]!.text)
