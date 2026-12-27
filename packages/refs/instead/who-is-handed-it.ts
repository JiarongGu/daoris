// Stands in for whom a member of a room hands on to with what it said last. Orca goes by the names in it, and the kernel says who it is.
import * as theirs from '../../../refs/orca/src/shared/bots/groups/bot-group-mentions'
import { arranging } from '../src/arranging'

export * from '../../../refs/orca/src/shared/bots/groups/bot-group-mentions'

export const botGroupReplyMentions: typeof theirs.botGroupReplyMentions = (prose, group, bots, speakerId) => {
  const named = theirs.botGroupReplyMentions(prose, group, bots, speakerId), { id = '' } = group as { id?: string }
  const among = group.members.flatMap(({ botId }) => (botId === speakerId ? [] : botId))
  const to = arranging.pass({ kind: 'answer', place: id, from: speakerId, text: prose, named: named.length > 0, among }, named.map(({ id }) => id))
  return to.map((id) => named.find((one) => one.id === id) ?? { id, start: 0 })
}
