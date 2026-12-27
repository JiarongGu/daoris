// Stands in for where Orca writes down each change of what a bot remembers, by whomever: the bot itself as a turn ends, the person, `orca bot memory
// forget`, a night. Whoever keeps it for longer than the page does is told of every one. The page and its own history stay Orca's.
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-record'
import { createBotMemoryHistory, type BotMemoryHistory } from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-history'

export * from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-record'

type Hears = (...change: Parameters<BotMemoryHistory['append']>) => void
let hears: Hears = () => {}
export function setMemoryHears(how: Hears): void {
  hears = how
}

export function hostBotMemoryRecord(fs: Parameters<typeof theirs.hostBotMemoryRecord>[0]): theirs.BotMemoryRecord {
  const history = createBotMemoryHistory()
  return theirs.createBotMemoryRecord(fs, { ...history, append: (...change) => (hears(...change), history.append(...change)) })
}
