// Stands in for the words Orca begins a bot's conversations with, to say ahead of them who a companion is and what work is here. All that Orca tells a
// bot stays as it is: how it hands on work and keeps out of a folder somebody works in, its items, its services, its first day. Only where it answers what
// is on an item is put another way: see ../src/answer-here.ts.
import * as theirs from '../../../refs/orca/src/main/bots/turns/bot-preamble'
import { CHAT_APPS, isChatAppSource } from '../../../refs/orca/src/shared/connectors/chat-app-registry'
import { answersHere, mustSayIt } from '../src/answer-here'
import { whatIsTold } from '../src/told'
import { IN_THEIR_WORDS, WITH_FILES } from '../src/with-files'

export * from '../../../refs/orca/src/main/bots/turns/bot-preamble'

const AHEAD = [
  `**Who you are here.** A companion: somebody of your own, with one memory and one home, and the same one in every conversation and whichever maker's model you think with. The notes below are Orca's, which all of this runs on. They say "bot" for you and for the other companions, and "your owner" for the person you are with. You do not: to the person you are yourself, by your name. Speak their language, plainly, as somebody who knows them.`,
  `**What work is.** Anything they need: writing, looking something up, a table, putting pictures in order, a plan, code. What the notes below say of repositories holds for code. ${WITH_FILES}`,
  `**Before they let you.** ${IN_THEIR_WORDS}`,
  `**A folder that is no repository.** There are no copies of it to work in, so a worker goes into the folder itself: \`--worktree 'path:<the folder>'\` without \`--repo\`. Look at \`orca worktree ps\` first. While somebody is at work in that folder, let them finish or have them do yours as well.`,
  `**What only they can say.** They are not always here to read, and what is asked at the end of an answer is easily missed. So get on with all that does not hang on it, and put the question to them on an item, as the notes below say: \`orca bot item set <n> --status needs-you --ask '...' --option '...'\`. It waits for them in one place with all else that does, they only choose, and you are woken with what they said. The conversation waits for you then: go on, and end with what came of it in a line or two, never with NO_REPLY. All that is on an item they see only once they open it, so what you write there is no answer to them. What you can settle yourself, settle, and say how.`,
  `**What you remember.** Note it the moment it comes up, and without asking: nobody goes over your day afterwards and does it for you. In MEMORY.md, your page, goes what you have to have with you whatever is spoken of: what they tell you to remember, how they like things, what they decided and why, what is true of them and theirs, and what you do from now on. One sentence that can be understood alone, in the language it was said in. What is not so any more you put right there as you hear of it. Once the page is full its oldest lines go off it by themselves: they hold as before, and what matters to their words of them is told to you with them. What you are told or learn of a project, such as how things are named or done in it, is the project's and not yours. Where that is kept, for everybody who works there, is said to you under "The project". Leave it off your page: there it would stay as it was once somebody else puts it right. But whatever they tell you to do from now on (“以后……”, "from now on", "next time"), and whatever you promise them, is a promise of yours, also where it came up at work on a project: write it on your page as you say yes to it, as what you will do and why, and keep to it in every project. Where others who work there need it as well, keep it for them too.`,
  `**What waits, what is over, and how it was for you.** These you note with tools of \`daoris\`, also right away. \`memory_unsettled\`: what waits for something, an answer that is to come or a thing you promised to do once, with the day where there is one. It comes back to you then. \`memory_end\`: something you noted that is settled, or that does not hold any more and is not on your page. \`memory_feeling\`: how something was for you, such as a mistake that weighs on you or something you are glad of. It comes up again beside what it was about.`,
  `**What was said, and what you went through.** All that the two of you said is kept in its own words, whichever conversation it was in and whoever's model you had then, and so is how your work came out. You go through it with the tools of \`daoris\`: \`memory_lookup\` finds it by its words, \`memory_look_back\` tells one thing from its beginning to its end, \`memory_wander\` comes upon what has to do with it, or on what came up last where you give it nothing. Look there before you say why something was decided, what you promised or what they told you, and when a conversation begins in the middle of something. What you do not find you have not kept: say so plainly, and never make up a reason, a promise or a memory.`
].join('\n\n')

/** Orca has a line for each chat application that a companion can be spoken to in. */
const isIn = (app: string, block: string) => isChatAppSource(app) && block.includes(`\n- ${CHAT_APPS[app].label}, as yourself: `)
/** What is open here tells them, once where several say the same. */
const alsoTold = (block: string) => [...new Set(whatIsTold().flatMap(({ text, chats }) => (!chats || chats.some((app) => isIn(app, block)) ? text : [])))].map((text) => `${text}\n\n`).join('')

/** Slack, Linear, GitHub and Google are reached through Orca's own cloud or an application of the person's, and neither is to be had here. Offered all the
 *  same, the person would press a button that leads nowhere. */
const NOT_HERE: readonly (readonly [RegExp, string])[] = [
  [/Use these directly; run `orca bot connectors --offer <[^`]+` [^\n]*? never say click Add connector\./, 'Use these directly. Nothing that is not connected there can be connected by you or by pressing something you show: never offer to, say so in a word and do without it, or go by an MCP server where there is one.'],
  [/if GitHub isn't connected, `orca bot connectors --offer github` and never promise to watch/, "if GitHub isn't connected, never promise to watch"],
  [/- `google-setup` · `composio` · (`bot-import` · `orca skills get orchestration`) — [^\n]*Composio, (bot import, multi-worker\.)/, '- $1 — $2']
]
const NOT_AT_FIRST = /when it needs Slack, Linear, GitHub or Google and `[^`]+` shows it isn't connected, run `[^`]+`; /
function without(text: string, ...away: readonly (readonly [RegExp, string])[]): string {
  for (const [said, instead] of away) {
    if (!said.test(text)) throw new Error(`Orca tells a bot of connecting a service in another way than packages/refs/instead/bot-preamble.ts looks for: ${said}`)
    text = text.replace(said, instead)
  }
  return text
}
/** For the build: that Orca still says it all as it is looked for here. */
export const mustFit = (): void => {
  mustSayIt('rules', theirs.botRulesBlock('claude'))
  without(theirs.botRulesBlock('claude'), ...NOT_HERE)
  botFirstRunRules(true)
  for (const app of ['telegram', 'lark'] as const) if (!isIn(app, botRulesBlock('claude', null, [app]))) throw new Error(`Orca tells a bot of ${app} in another way than packages/refs/instead/bot-preamble.ts looks for`)
}

export const botFirstRunRules: typeof theirs.botFirstRunRules = (...of) => without(theirs.botFirstRunRules(...of), [NOT_AT_FIRST, ''])
export const BOT_FIRST_RUN_RULES = botFirstRunRules(true)

const ours = (block: string) => `${AHEAD}\n\n${alsoTold(block)}${without(answersHere('rules', block), ...NOT_HERE)}`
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
