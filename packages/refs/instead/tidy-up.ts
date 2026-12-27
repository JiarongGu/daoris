// Stands in for what Orca asks a bot at night of what it remembers, and what it makes of the answer. When a night is due, that it makes way for a
// conversation, who is asked and with no tools, how long it may take, what becomes of one that fails, and what is told of it stay Orca's.
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-format'
import { botMemoryChange } from '../../../refs/orca/src/shared/bot-memory-lines'
import { WHOSE } from './tidy-up-reads'

export * from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-format'

type Given = Parameters<typeof theirs.prepareTidyUpFormat>[0]
type Night = {
  /** What is asked, of the home in that folder. `chats` is what was said there since the last night. */
  ask(folder: string, chats: Given['chats'], today: string): string | Promise<string>
  /** Goes by the answer. `page` is what is to stand on the page from now on. */
  take(botId: string, reply: string): Promise<{ page: string; learned: string[]; replaced: string[] }>
}
let night: Night | undefined
export function setNight(how: Night): void {
  night = how
}

export const prepareTidyUpFormat: typeof theirs.prepareTidyUpFormat = async (input) => {
  const folder = input.files.find(({ name }) => name === WHOSE)?.text
  if (!night || folder === undefined) return theirs.prepareTidyUpFormat(input)
  const { ask, take } = night
  return {
    prompt: await ask(folder, input.chats, input.today),
    apply: async ({ memory }, { botId, folder, reply, signal }) => {
      const { page, learned, replaced } = await take(botId, reply)
      await memory.change(botId, folder, { kind: 'tidy-up' }, (file) => botMemoryChange(file, page), undefined, signal)
      return { learned, replaced, filed: [], moved: 0, merged: 0 }
    }
  }
}
