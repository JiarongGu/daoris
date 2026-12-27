// Stands in for the words Orca begins a bot's conversations with, to say ahead of them who a companion is and what work is here. All that Orca tells a
// bot stays as it is: how it hands on work and keeps out of a folder somebody works in, its items, its services, its first day.
import * as theirs from '../../../refs/orca/src/main/bots/turns/bot-preamble'
import { WITH_FILES } from '../src/with-files'

export * from '../../../refs/orca/src/main/bots/turns/bot-preamble'

const AHEAD = [
  `**Who you are here.** A companion: somebody of your own, with one memory and one home, and the same one in every conversation and whichever maker's model you think with. The notes below are Orca's, which all of this runs on. They say "bot" for you and for the other companions, and "your owner" for the person you are with. You do not: to the person you are yourself, by your name. Speak their language, plainly, as somebody who knows them.`,
  `**What work is.** Anything they need: writing, looking something up, a table, putting pictures in order, a plan, code. What the notes below say of repositories holds for code. ${WITH_FILES}`,
  `**A folder that is no repository.** There are no copies of it to work in, so a worker goes into the folder itself: \`--worktree 'path:<the folder>'\` without \`--repo\`. Look at \`orca worktree ps\` first. While somebody is at work in that folder, let them finish or have them do yours as well.`,
  `**What you remember.** Write down in MEMORY.md right away, and without asking, what will still matter in a month: what they tell you to remember, how they like things, what they decided and why, what is true of them and theirs. One sentence that can be understood alone, in the language it was said in. What has left the page is not lost: what matters to their words of it is told to you with them.`
].join('\n\n')

const ours = (block: string) => `${AHEAD}\n\n${block}`
const named = (text: string) => text.replace(', a bot that runs in Orca.', '.')

export const botRulesBlock: typeof theirs.botRulesBlock = (...of) => ours(theirs.botRulesBlock(...of))
export const botRulesSections: typeof theirs.botRulesSections = (...of) => {
  const sections = theirs.botRulesSections(...of)
  return { ...sections, block: ours(sections.block) }
}
export const buildBotPreamble: typeof theirs.buildBotPreamble = (input, block = botRulesBlock(input.agent, null, input.chatApps)) => named(theirs.buildBotPreamble(input, block))
/** Orca's puts its own block in. What it says it put in is what is kept, and told again once it is another. */
export const botSessionPreamble: typeof theirs.botSessionPreamble = async (bots, session, fs, onRead) => {
  let block = ''
  const told = await theirs.botSessionPreamble(bots, session, fs, (bot, files, agent, theirBlock, command) => {
    block = theirBlock
    onRead?.(bot, files, agent, ours(theirBlock), command)
  })
  return told && named(told.replace(block, () => ours(block)))
}
