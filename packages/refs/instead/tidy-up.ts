// Stands in for what a bot is asked at night of what it remembers. Orca has it put its page in order. Here it dreams, and the page is left as it is: what belongs there
// is written there by day. When a night is due, that it makes way for a conversation, how long it may take and what becomes of one that failed are Orca's. How it is
// asked is in ./tidy-up-reply.ts.
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-format'
import { TIDY_UP_FAILURES } from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up'
import { WHOSE } from './tidy-up-reads'
import { askOn, NOTHING_TO_ASK, type Question } from './tidy-up-reply'

export * from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-format'

type Night = {
  /** What is asked next, once the last was answered, and of whom, or nothing where all is. Rejects where nothing can be made of the answers. */
  next(reply?: string): Promise<Question | undefined>
  /** Has all that came of it hold, and says how much that is and whether there is more to go over than there was room for. */
  keep(): Promise<{ made: number; hasMore: boolean }>
}
/** Begins one, of whoever has their home in that folder. */
type Begins = (folder: string) => Promise<Night>
let begins: Begins | undefined
export function setNight(how: Begins): void {
  begins = how
}

export const prepareTidyUpFormat: typeof theirs.prepareTidyUpFormat = async (input) => {
  const folder = input.files.find(({ name }) => name === WHOSE)?.text, { stripChats: clean } = input
  if (!begins || folder === undefined) return theirs.prepareTidyUpFormat(input)
  // Files that came with words are not all there any more, and nobody is to go and look for those.
  const night = await begins(folder), next = async (reply?: string) => { const asked = await night.next(reply); return asked && clean ? { ...asked, question: await clean(asked.question) } : asked }, first = await next()
  if (first) askOn(folder, { ...first, next })
  return {
    prompt: first?.question ?? NOTHING_TO_ASK,
    async apply() {
      try {
        const { made, hasMore } = await night.keep()
        // Orca keeps what it is told here, so it is told how much that is and none of the words. Where more is left it has another night follow, whether or not anybody speaks.
        return { learned: [], replaced: [], filed: [], moved: 0, merged: made, ...(hasMore && { moreToAdd: true }) }
      } catch (error) {
        console.warn('what a night made was not kept', error)
        return { error: TIDY_UP_FAILURES.notApplied, alerted: false }
      }
    }
  }
}
