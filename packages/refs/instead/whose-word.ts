// Stands in for what Orca does with a bot's page as a turn ends, to say of each new line whose word that is. Where several conversations were at work, Orca
// marks all that is new with everybody who spoke in any of them: what the person said would be kept as the word of whoever wrote at the same time. Where the
// rows show which conversation wrote a line, it is marked by that one alone here. Any other stays as Orca marked it.
import { join } from 'node:path'
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-turn-end-memory'
import { eligibleTurnPeers, peerTurnRows, turnOpenedAt } from '../../../refs/orca/src/main/bots/turns/bot-turn-rows'
import { memoryFactProof } from '../../../refs/orca/src/main/bots/turns/bot-turn-source'
import { applyBotMemoryChange, botMemoryChange, tagBotMemoryChanges } from '../../../refs/orca/src/shared/bot-memory-lines'
import { botMemorySourceLabel, botMemorySourcesOf, type BotMemorySources } from './memory-source'

export * from '../../../refs/orca/src/main/bots/soul-memory/bot-turn-end-memory'

type Rows = Awaited<ReturnType<Parameters<typeof theirs.endBotTurnMemory>[3]>>['items']
/** Orca reads no more of them than this at the end of a turn. */
const MOST = 8

export const endBotTurnMemory: typeof theirs.endBotTurnMemory = (deps, sessionId, turnId, readItems, ...more) => {
  const { fs, chats, record, given } = deps, entry = given.get(sessionId)
  if (!entry) return null
  let items: Rows = [], since: number | null = null

  /** The page as Orca marked it, with each line that is known to be of one conversation marked by that alone. */
  async function marked(before: string, page: string): Promise<string> {
    const { added } = botMemoryChange(before, page), opened = turnOpenedAt(items, turnId), others = eligibleTurnPeers(given, sessionId, entry!.botId, opened)
    if (!added.length || !others.length || others.length > MOST) return page
    const own = items.filter(({ sequence }) => since === null || sequence > since)
    const talks: { rows: Rows | null; sources(): Promise<BotMemorySources[]> }[] = [
      { rows: own, sources: async () => [...(since === null ? [await chats.sourcesAfter(sessionId, entry!.resumedAfter ?? null)] : []), botMemorySourcesOf(own.map(({ body }) => body))] },
      ...(await Promise.all(others.map(async (one) => {
        const rows = await chats.latestTurn(one.sessionId).catch(() => null)
        return { rows: rows && peerTurnRows(rows, one, opened), sources: async () => [await chats.sourcesAfter(one.sessionId, one.scannedThrough ?? one.resumedAfter ?? null)] }
      })))
    ]
    let now = page
    for (const line of added) {
      // What cannot be read may have written it too.
      const wrote = talks.map(({ rows }) => (rows ? memoryFactProof(rows, entry!.folder, { added: [line], removed: [] }, before) : 'truncated'))
      if (wrote.includes('truncated') || wrote.filter((one) => one === 'wrote').length !== 1) continue
      now = tagBotMemoryChanges(applyBotMemoryChange(now, { added: [], removed: [line] }), now, botMemorySourceLabel(await talks[wrote.indexOf('wrote')]!.sources()))
    }
    return now === page || !(await fs.replaceText(join(entry!.folder, 'MEMORY.md'), page, now)) ? page : now
  }

  const after: typeof record.after = (botId, step, by) =>
    record.after(botId, async (before) => {
      const done = await step(before)
      const page = before !== null && done && typeof done === 'object' ? await marked(before, done.text).catch((error) => (console.error('whose word it is was not told apart', error), done.text)) : undefined
      // Whoever keeps what is remembered hears it as it stands on the page by now.
      for (const [bot, who, change] of notes.splice(0)) record.noted(bot, who, page !== undefined && who.kind === 'chat' ? botMemoryChange(before!, page) : change)
      return page === undefined ? done : { ...(done as Exclude<typeof done, string | null | undefined>), text: page }
    }, by)
  const notes: Parameters<typeof record.noted>[] = []
  return theirs.endBotTurnMemory({ ...deps, record: { ...record, after, noted: (...note) => void notes.push(note) } }, sessionId, turnId, async (from) => {
    const read = await readItems((since = from))
    items = read.items
    return read
  }, ...more)
}
