// Both hidden pages and their popup windows normally have no renderer to ask.
// Give Orca the owning tab and the real window for its prompt and answer protocol.
import * as theirs from '../../../refs/orca/src/main/browser/guest-lifecycle/prompts/browser-page-prompts'
import { pageViews } from './page-in-view'

export * from '../../../refs/orca/src/main/browser/guest-lifecycle/prompts/browser-page-prompts'

export const openBrowserPagePrompt: typeof theirs.openBrowserPagePrompt = (args) => {
  const target = args.target ?? pageViews()?.prompt(args.requester.id) ?? null
  return theirs.openBrowserPagePrompt({ ...args, target })
}
