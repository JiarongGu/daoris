// Stands in for what a bot is asked at night of what it remembers. The answer goes on as a draft of Orca's own kind, so that Orca checks it against the
// page as it was read, writes it onto the page as it is by then, and keeps every line that leaves it. When a night is due, that it makes way for a
// conversation, who is asked and with no tools, how long it may take and what is told of it are Orca's as well.
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-format'
import { TIDY_UP_FAILURES, TIDY_UP_INDEX_BLOCK, TIDY_UP_MAX_NEW_FACTS, TIDY_UP_REPLACED_BLOCK, TIDY_UP_TARGET_FACTS } from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up'
import { applyTidyUpDraft } from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-apply'
import type { BotMemoryChange } from '../../../refs/orca/src/shared/bot-memory-lines'
import { WHOSE } from './tidy-up-reads'

export * from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-format'

type Given = Parameters<typeof theirs.prepareTidyUpFormat>[0]
type Night = {
  /** What is asked, of the home in that folder and the page as it was read there. `day` is what was said since the last night, and stands last. */
  ask(folder: string, given: Pick<Given, 'memory' | 'chats' | 'today'> & { fresh: number }): Promise<{ question: string; day: string }>
  /** What the answer makes of the page: all of it anew, and the lines on it that something newer stands in for. Nothing is changed by it yet. No more
   *  than `leaves` lines only leave the page. Throws where nothing can be made of the answer. */
  read(botId: string, reply: string, given: Pick<Given, 'memory' | 'today'> & { fresh: number; leaves(lines: number): number }): Promise<{ page: string; replaced: string[]; /** Holds from now on, as far as the page was changed. */ keep(made: BotMemoryChange): Promise<void> }>
}
let night: Night | undefined
export function setNight(how: Night): void {
  night = how
}

/** How many lines of so many Orca lets a night take off the page that nothing replaces. */
const leaves = (lines: number) => Math.max(Math.ceil(lines / 5), lines - TIDY_UP_TARGET_FACTS)

export const prepareTidyUpFormat: typeof theirs.prepareTidyUpFormat = async (input) => {
  const folder = input.files.find(({ name }) => name === WHOSE)?.text, { memory, chats, today, stripChats } = input, fresh = TIDY_UP_MAX_NEW_FACTS
  if (!night || folder === undefined) return theirs.prepareTidyUpFormat(input)
  const { ask, read } = night, { question, day } = await ask(folder, { memory, chats, today, fresh })
  return {
    prompt: question + (stripChats ? await stripChats(day) : day),
    async apply(deps, run) {
      let draft: Awaited<ReturnType<Night['read']>>, made: BotMemoryChange | undefined
      try {
        draft = await read(run.botId, run.reply, { memory, today, fresh, leaves })
      } catch (error) {
        console.warn('a night came to nothing', error)
        return { error: TIDY_UP_FAILURES.noDraft, alerted: false }
      }
      const block = (name: string, text: string) => `BEGIN ${name}\n${text.trimEnd()}\nEND ${name}\n`
      const reply = block(TIDY_UP_INDEX_BLOCK, draft.page) + block(TIDY_UP_REPLACED_BLOCK, draft.replaced.join('\n'))
      const change: typeof deps.memory.change = async (...asked) => (made = await deps.memory.change(...asked))
      const done = await applyTidyUpDraft({ ...deps, memory: { change } }, { ...run, memory, today, reply })
      if ('error' in done || !made) return done
      const { added, removed } = made
      try {
        await draft.keep(made)
        return done
      } catch (error) {
        // The page goes back to how it was, so that the two never say something else.
        console.warn('what a night made was not kept', error)
        await deps.memory.change(run.botId, run.folder, { kind: 'tidy-up' }, () => ({ added: removed, removed: added }))
        return { error: TIDY_UP_FAILURES.notApplied, alerted: false }
      }
    }
  }
}
