// Stands in for whom words in a room go to. Orca says who that would be, and the kernel who it is.
import * as theirs from '../../../refs/orca/src/shared/bots/groups/bot-group-post-reach'
import { roomMentions } from '../../../refs/orca/src/shared/bots/groups/bot-group-mentions'
import { arranging } from '../src/arranging'

export * from '../../../refs/orca/src/shared/bots/groups/bot-group-post-reach'

export const botGroupPostReach: typeof theirs.botGroupPostReach = (text, images, group, bots) => {
  const reach = theirs.botGroupPostReach(text, images, group, bots), { id = '' } = group as { id?: string }
  // A command is for whom it names, and no words to answer.
  if (reach.command) return reach
  const said = { kind: 'post' as const, place: id, from: 'person', text, named: roomMentions(text, group, bots).some(({ ids }) => ids.length > 0), among: group.members.map(({ botId }) => botId) }
  return { ...reach, audience: [...arranging.pass(said, reach.audience)] }
}
