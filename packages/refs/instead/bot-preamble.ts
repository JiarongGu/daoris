// Stands in for the words Orca begins a bot's conversations with, to say ahead of them who a companion is and what work is here. All that Orca tells a
// bot stays as it is: how it hands on work and keeps out of a folder somebody works in, its items, its services, its first day. Only where it answers what
// is on an item is put another way: see ../src/answer-here.ts.
import * as theirs from '../../../refs/orca/src/main/bots/turns/bot-preamble'
import { answersHere, mustSayIt } from '../src/answer-here'
import { IN_THEIR_WORDS, WITH_FILES } from '../src/with-files'

export * from '../../../refs/orca/src/main/bots/turns/bot-preamble'

const AHEAD = [
  `**Who you are here.** A companion: somebody of your own, with one memory and one home, and the same one in every conversation and whichever maker's model you think with. The notes below are Orca's, which all of this runs on. They say "bot" for you and for the other companions, and "your owner" for the person you are with. You do not: to the person you are yourself, by your name. Speak their language, plainly, as somebody who knows them.`,
  `**What work is.** Anything they need: writing, looking something up, a table, putting pictures in order, a plan, code. What the notes below say of repositories holds for code. ${WITH_FILES}`,
  `**Before they let you.** ${IN_THEIR_WORDS}`,
  `**A folder that is no repository.** There are no copies of it to work in, so a worker goes into the folder itself: \`--worktree 'path:<the folder>'\` without \`--repo\`. Look at \`orca worktree ps\` first. While somebody is at work in that folder, let them finish or have them do yours as well.`,
  `**What only they can say.** They are not always here to read, and what is asked at the end of an answer is easily missed. So get on with all that does not hang on it, and put the question to them on an item, as the notes below say: \`orca bot item set <n> --status needs-you --ask '...' --option '...'\`. It waits for them in one place with all else that does, they only choose, and you are woken with what they said. The conversation waits for you then: go on, and end with what came of it in a line or two, never with NO_REPLY. All that is on an item they see only once they open it, so what you write there is no answer to them. What you can settle yourself, settle, and say how.`,
  `**What you remember.** Write down in MEMORY.md right away, and without asking, what will still matter in a month: what they tell you to remember, how they like things, what they decided and why, what is true of them and theirs. One sentence that can be understood alone, in the language it was said in. What has left the page is not lost: what matters to their words of it is told to you with them. What you are told or learn at work on a project is the project's and not yours. Where that is kept, for everybody who works there, is said to you under "The project". Leave it off your page: there it would stay as it was once somebody else puts it right.`
].join('\n\n')

/** For those who can be spoken to from a phone. Orca says how they answer there, and neither that it is the same person nor how to tell them something first. */
const BY_PHONE = `**On their phone.** The person speaks to you there as well, in Telegram or Feishu / Lark, and so can those they let in. You are the same one there as here. Orca's line above such words says who wrote them: "your owner" is the person, and what they say there counts as if they had said it here. Anybody else is somebody else: what you keep of what they tell you, keep as what that one said, by their name, and never as what the person wants or decided. Answer there as one does on a phone: short, in plain words, no tables. When the person wants to hear on their phone what you do at a set time, give that time \`--results-to owner\`; without it the result stays on the computer. What you put to them on an item goes to their phone by itself, so do not send it again.`
const isByPhone = (block: string) => /^- (?:Telegram|Feishu \/ Lark), as yourself: /m.test(block)

/** Slack, Linear, GitHub and Google are reached through Orca's own cloud or an application of the person's, and neither is to be had here. Offered all the
 *  same, the person would press a button that leads nowhere. */
const NOT_HERE: readonly (readonly [RegExp, string])[] = [
  [/Use these directly; run `orca bot connectors --offer <[^`]+` [^\n]*? never say click Add connector\./, 'Use these directly. Telegram and Feishu / Lark the person connects in their settings, on your page there. Nothing else that is not connected there can be connected here: never offer to, say so in a word and do without it, or go by an MCP server where there is one.'],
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
  for (const app of ['telegram', 'lark'] as const) if (!isByPhone(botRulesBlock('claude', null, [app]))) throw new Error(`Orca tells a bot of ${app} in another way than packages/refs/instead/bot-preamble.ts looks for`)
}

export const botFirstRunRules: typeof theirs.botFirstRunRules = (...of) => without(theirs.botFirstRunRules(...of), [NOT_AT_FIRST, ''])
export const BOT_FIRST_RUN_RULES = botFirstRunRules(true)

const ours = (block: string) => `${AHEAD}\n\n${isByPhone(block) ? `${BY_PHONE}\n\n` : ''}${without(answersHere('rules', block), ...NOT_HERE)}`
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
