// Stands in for what a companion is first told of itself where the person said what it is for. Orca has it change nothing at all until told
// otherwise, and names comments, labels and pull requests. Here it goes to work, and asks before what cannot be taken back.
import * as theirs from '../../../refs/orca/src/shared/bots/create/bot-proposal'

export * from '../../../refs/orca/src/shared/bots/create/bot-proposal'

/** The person reads this too, beside their own words, so it is in the language of those. */
const FIRST_ASK = { english: '## Ask me first\n\n- Before you spend money, send something to somebody, or delete anything.', chinese: '## 先问我\n\n- 花钱、把东西发给别人、删东西。' }
/** Where Orca says it: the last part of what it writes. */
const NEVER = /## Never\n\n- .*\n$/

export function proposalSoul(name: string, seed: Parameters<typeof theirs.proposalSoul>[1]): string {
  const soul = theirs.proposalSoul(name, seed)
  // Put another way by Orca it would stand beside ours, or in its place, and nobody would see it.
  if (!NEVER.test(soul)) throw new Error('Orca writes what a new bot may not do in another way than packages/refs/instead/bot-proposal.ts looks for')
  return soul.replace(NEVER, `${/\p{Script=Han}/u.test(soul) ? FIRST_ASK.chinese : FIRST_ASK.english}\n`)
}

/** For the build: that Orca still says it as it is looked for here. */
export const mustFit = (): void => { for (const purpose of ['Look after the house', '管家里的事']) proposalSoul('Mae', { purpose }) }
/** Whether it is still as it was written here. */
export const isProposalSoul = (soul: string): boolean => Object.values(FIRST_ASK).some((words) => soul.trim().endsWith(words))
