// Stands in for what a bot is asked at night of what it remembers. The answer goes on as a draft of Orca's own kind, so that Orca checks it against the
// page as it was read, writes it onto the page as it is by then, and keeps every line that leaves it. When a night is due, that it makes way for a
// conversation, how long it may take and what is told of it are Orca's as well. How it is asked is in ./tidy-up-reply.ts.
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-format'
import { memoryFilesText, TIDY_UP_FAILURES, TIDY_UP_INDEX_BLOCK, TIDY_UP_MAX_NEW_FACTS, TIDY_UP_REPLACED_BLOCK, TIDY_UP_TARGET_FACTS } from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up'
import { applyTidyUpDraft } from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-apply'
import type { BotMemoryChange } from '../../../refs/orca/src/shared/bot-memory-lines'
import { WHOSE } from './tidy-up-reads'
import { askOn, NOTHING_TO_ASK, type Question } from './tidy-up-reply'

export * from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-format'

type Given = Parameters<typeof theirs.prepareTidyUpFormat>[0]
type Night = {
  /** What is asked next, once the last was answered, and of whom, or nothing where all is. Rejects where nothing can be made of the answers. */
  next(reply?: string): Promise<Question | undefined>
  /** What the answers make of the page: all of it anew, and the lines on it that something newer stands in for. Nothing is changed by it yet. No more
   *  than `leaves` lines go off the page. */
  read(leaves: (lines: number) => number): Promise<{ page: string; replaced: string[]; /** Holds from now on, as far as the page was changed. */ keep(made: BotMemoryChange): Promise<void> }>
}
/** Begins one, of the home in that folder and the page as it was read there. `notes` is what the bot wrote down in files of its own beside the page, as much of it
 *  as Orca shows a night. What once left the page is in none of it: that is remembered already. */
type Begins = (folder: string, given: Pick<Given, 'memory' | 'today'> & { fresh: number; notes: string; /** Without the paths of what is not there any more. */ clean(text: string): Promise<string> }) => Promise<Night>
let begins: Begins | undefined
export function setNight(how: Begins): void {
  begins = how
}

/** How many lines of so many Orca lets a night take off the page. */
const leaves = (lines: number) => Math.max(Math.ceil(lines / 5), lines - TIDY_UP_TARGET_FACTS)

export const prepareTidyUpFormat: typeof theirs.prepareTidyUpFormat = async (input) => {
  const folder = input.files.find(({ name }) => name === WHOSE)?.text, { memory, today, stripChats } = input
  if (!begins || folder === undefined) return theirs.prepareTidyUpFormat(input)
  const { topics: notes } = memoryFilesText(input.files.filter(({ name }) => name !== WHOSE))
  const night = await begins(folder, { memory, today, notes, fresh: TIDY_UP_MAX_NEW_FACTS, clean: async (text) => (stripChats ? stripChats(text) : text) }), first = await night.next()
  if (first) askOn(folder, { ...first, next: (reply) => night.next(reply) })
  return {
    prompt: first?.question ?? NOTHING_TO_ASK,
    async apply(deps, run) {
      let draft: Awaited<ReturnType<Night['read']>>, made: BotMemoryChange | undefined
      try {
        draft = await night.read(leaves)
      } catch (error) {
        console.warn('a night came to nothing', error)
        return { error: TIDY_UP_FAILURES.noDraft, alerted: false }
      }
      const block = (name: string, text: string) => `BEGIN ${name}\n${text.trimEnd()}\nEND ${name}\n`
      const reply = block(TIDY_UP_INDEX_BLOCK, draft.page) + block(TIDY_UP_REPLACED_BLOCK, draft.replaced.join('\n'))
      const change: typeof deps.memory.change = async (...asked) => (made = await deps.memory.change(...asked))
      const done = await applyTidyUpDraft({ ...deps, memory: { change } }, { ...run, memory, today, reply })
      if ('error' in done) return done
      const { added, removed } = (made ??= { added: [], removed: [] })
      try {
        await draft.keep(made)
        return done
      } catch (error) {
        // The page goes back to how it was, so that the two never say something else.
        console.warn('what a night made was not kept', error)
        if (added.length || removed.length) await deps.memory.change(run.botId, run.folder, { kind: 'tidy-up' }, () => ({ added: removed, removed: added }))
        return { error: TIDY_UP_FAILURES.notApplied, alerted: false }
      }
    }
  }
}
