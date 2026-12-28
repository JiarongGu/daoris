// Stands in for whom words in a room go to. Whoever the person chose has them. Otherwise Orca says who that would be, and the kernel who it is.
// A name that was picked while they were written counts wherever it stands: Orca looks for one in the words, and takes none that follows right upon a letter
// other than of Chinese, Japanese or Korean, or that is in a link.
import * as theirs from '../../../refs/orca/src/shared/bots/groups/bot-group-post-reach'
import { blankIndentedMentions, roomMentions } from '../../../refs/orca/src/shared/bots/groups/bot-group-mentions'
import { stripSentImagePromptMarkers } from '../../../refs/orca/src/shared/native-chat/transcript/images/native-chat-sent-image-prompt-markers'
import { arranging, chosenHere } from '../src/arranging'

export * from '../../../refs/orca/src/shared/bots/groups/bot-group-post-reach'

export const botGroupPostReach: typeof theirs.botGroupPostReach = (text, images, group, bots) => {
  const reach = theirs.botGroupPostReach(text, images, group, bots), { id = '' } = group as { id?: string }, there = group.members.map(({ botId }) => botId)
  // A command is for whom it names, and no words to answer.
  if (reach.command) return reach
  const { to, picked = [] } = chosenHere(), isThere = (one: string) => there.includes(one), chosen = to.filter(isThere), called = picked.filter(isThere)
  // Looked for in the words as Orca looks for it. Beside those who were chosen before, a name that only stands there is nobody's call.
  const written = chosen.length ? [] : roomMentions(stripSentImagePromptMarkers(blankIndentedMentions(text), images), group, bots).flatMap(({ ids }) => ids)
  const named = [...new Set([...chosen, ...called, ...written])]
  const said = { kind: 'post' as const, place: id, from: 'person', text, named: named.length > 0, among: there, there }, audience = [...arranging.choose(said, named.length ? named : reach.audience)]
  arranging.tell(said, audience)
  return { ...reach, audience }
}
