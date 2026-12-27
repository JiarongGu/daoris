// Stands in for the guides that `orca skills get` hands out, for the one sentence of the one to items that says where to answer: see ../src/answer-here.ts.
import * as theirs from '../../../refs/orca/src/cli/skills/bundled-skill-guides'
import { answersHere, mustSayIt } from '../src/answer-here'

export * from '../../../refs/orca/src/cli/skills/bundled-skill-guides'

const isIt = (reference: { readonly name: string }): boolean => reference.name === 'items'
export const BUNDLED_SKILL_GUIDES = theirs.BUNDLED_SKILL_GUIDES.map((guide) => ({ ...guide, references: guide.references.map((one) => (isIt(one) ? { ...one, markdown: answersHere('guide', one.markdown) } : one)) })) as unknown as typeof theirs.BUNDLED_SKILL_GUIDES

export const mustFit = (): void => mustSayIt('guide', theirs.BUNDLED_SKILL_GUIDES.flatMap(({ references }): readonly { name: string; markdown: string }[] => references).find(isIt)?.markdown ?? '')
