// Point to the place to answer here. Only offer the guides to pages and computer use
// when their plugins have opened the corresponding CLI screenshot directories.
import * as theirs from '../../../refs/orca/src/cli/skills/bundled-skill-guides'
import { answersHere, mustSayIt } from '../src/answer-here'
import { currentPictures } from '../src/pictures'

export * from '../../../refs/orca/src/cli/skills/bundled-skill-guides'

const isIt = (reference: { readonly name: string }): boolean => reference.name === 'items'
const browser = !!currentPictures('browser'), computer = !!currentPictures('computer')
function available(text: string, browser: boolean, computer: boolean): string {
  if (!browser) text = text.replace(/, and Orca's embedded browser/, '').replace(/, or\s+"Orca browser"\.[\s\S]*?Prefer it over raw git/, '. Prefer it over raw git')
    .replace(/^## Browser\n[\s\S]*?(?=^## )|^\| .*`browser` \|\n/gm, '')
    .replace(/ Do not use (?:it )?for Orca's embedded browser \(`orca-cli`\)\./g, '').replace(/,\s+and the\s+built-in browser/, '')
  if (!computer) text = text.replace(/, or Computer Use when Orca state is involved\.[\s\S]*?API cannot do\./, ' when Orca state is involved.')
    .replace(/, or Computer Use \(.*?\)\./, '.').replace(/, and `orca-computer-use` for desktop UI outside the \w+\./, '.')
  return text
}
export const BUNDLED_SKILL_GUIDES = theirs.BUNDLED_SKILL_GUIDES.filter(({ name }) => computer || name !== 'orca-computer-use').map((guide) => ({
  ...guide, description: available(guide.description, browser, computer), markdown: available(guide.markdown, browser, computer),
  references: guide.references.filter(({ name }) => browser || name !== 'browser').map((one) => (isIt(one) ? { ...one, markdown: answersHere('guide', one.markdown) } : one))
})) as unknown as typeof theirs.BUNDLED_SKILL_GUIDES

export const mustFit = (): void => {
  const cli = theirs.BUNDLED_SKILL_GUIDES.find(({ name }) => name === 'orca-cli')!
  mustSayIt('guide', cli.references.find(isIt)?.markdown ?? '')
  if (/browser|computer use/i.test(available(cli.markdown, false, false))) throw new Error('The Orca CLI guide still offers a closed plugin.')
}
