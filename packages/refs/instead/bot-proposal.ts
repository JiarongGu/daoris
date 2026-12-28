// Stands in for what a companion is first told of itself where the person said what it is for. Orca has it change nothing at all until told
// otherwise, and names comments, labels and pull requests. Here it goes to work, and asks before what cannot be taken back.
import * as theirs from '../../../refs/orca/src/shared/bots/create/bot-proposal'

export * from '../../../refs/orca/src/shared/bots/create/bot-proposal'

/** The person reads this too, beside their own words, so it is in the language of those. */
const FIRST_ASK = { english: '## Ask me first\n\n- Before you spend money, send something to somebody, or delete anything.', chinese: '## 先问我\n\n- 花钱、把东西发给别人、删东西。' }
/** Where Orca says it: the last part of what it writes. */
const NEVER = /## Never\n\n- .*\n$/
/** What stands ahead of the words it is given for how the new one works, which are in the language of those. */
const HOW: readonly (readonly [RegExp, string])[] = [[/^## How I work$/m, '## 怎么做事'], [/^- Watches: /m, '- 留意：'], [/^- Does: /m, '- 做：'], [/^- Reports: /m, '- 告诉我：'], [/^- Automations to set up once my owner agrees: /m, '- 我点头以后定时做：']]

export function proposalSoul(name: string, seed: Parameters<typeof theirs.proposalSoul>[1]): string {
  const soul = theirs.proposalSoul(name, seed)
  // Put another way by Orca it would stand beside ours, or in its place, and nobody would see it.
  if (!NEVER.test(soul)) throw new Error('Orca writes what a new bot may not do in another way than packages/refs/instead/bot-proposal.ts looks for')
  if (!/\p{Script=Han}/u.test(soul)) return soul.replace(NEVER, `${FIRST_ASK.english}\n`)
  return HOW.reduce((soul, [theirs, ours]) => soul.replace(theirs, ours), soul.replace(NEVER, `${FIRST_ASK.chinese}\n`))
}

/** For the build: that Orca still says it as it is looked for here. */
export const mustFit = (): void => {
  proposalSoul('Mae', { purpose: 'Look after the house' })
  const chinese = proposalSoul('Mae', { purpose: '管家里的事', watches: '门', does: '扫地', reports: '每天', automations: ['早上九点'] })
  if (/[A-Za-z]{4}/.test(chinese)) throw new Error('Orca writes how a new bot works in another way than packages/refs/instead/bot-proposal.ts looks for')
}
/** Whether it is still as it was written here. */
export const isProposalSoul = (soul: string): boolean => Object.values(FIRST_ASK).some((words) => soul.trim().endsWith(words))
