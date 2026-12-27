// Stands in for whom a member of a room hands on to with what it said last. Orca goes by the names in it, and the kernel says who it is. Where it names
// nobody there is nothing to hand on, and the turn was the last.
import * as theirs from '../../../refs/orca/src/shared/bots/groups/bot-group-mentions'
import { arranging } from '../src/arranging'

export * from '../../../refs/orca/src/shared/bots/groups/bot-group-mentions'

export const botGroupReplyMentions: typeof theirs.botGroupReplyMentions = (prose, group, bots, speakerId) => {
  const named = theirs.botGroupReplyMentions(prose, group, bots, speakerId), { id = '' } = group as { id?: string }, there = group.members.map(({ botId }) => botId)
  const said = { kind: 'answer' as const, place: id, from: speakerId, text: prose, named: named.length > 0, among: named.length ? there.filter((one) => one !== speakerId) : [], there }
  const to = arranging.choose(said, named.map(({ id }) => id))
  arranging.tell(said, to)
  return to.map((id) => named.find((one) => one.id === id) ?? { id, start: 0 })
}
