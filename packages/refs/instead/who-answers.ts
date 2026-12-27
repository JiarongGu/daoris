// Stands in for whom words in a room go to. Whoever the person chose has them. Otherwise Orca says who that would be, and the kernel who it is.
import * as theirs from '../../../refs/orca/src/shared/bots/groups/bot-group-post-reach'
import { blankIndentedMentions, roomMentions } from '../../../refs/orca/src/shared/bots/groups/bot-group-mentions'
import { stripSentImagePromptMarkers } from '../../../refs/orca/src/shared/native-chat/transcript/images/native-chat-sent-image-prompt-markers'
import { arranging, chosenHere } from '../src/arranging'

export * from '../../../refs/orca/src/shared/bots/groups/bot-group-post-reach'

export const botGroupPostReach: typeof theirs.botGroupPostReach = (text, images, group, bots) => {
  const reach = theirs.botGroupPostReach(text, images, group, bots), { id = '' } = group as { id?: string }, there = group.members.map(({ botId }) => botId)
  // A command is for whom it names, and no words to answer.
  if (reach.command) return reach
  const chosen = chosenHere().filter((one) => there.includes(one)), usual = chosen.length ? chosen : reach.audience
  // Looked for in the words as Orca looks for it.
  const named = chosen.length > 0 || roomMentions(stripSentImagePromptMarkers(blankIndentedMentions(text), images), group, bots).some(({ ids }) => ids.length > 0)
  const said = { kind: 'post' as const, place: id, from: 'person', text, named, among: there, there }, audience = [...arranging.choose(said, usual)]
  arranging.tell(said, audience)
  return { ...reach, audience }
}
