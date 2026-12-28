// Stands in for where Orca says a new line on a bot's page came from. It names whoever wrote from a phone, the bot's owner as well. The person is the same one
// on their phone and in the window, so of them it names nobody, also where they answered somebody in a group: Orca goes by who wrote, and not by whom they quote.
import * as theirs from '../../../refs/orca/src/shared/bots/turns/bot-memory-source'
import { isByPhone, isThePersons } from '../src/by-phone'

export * from '../../../refs/orca/src/shared/bots/turns/bot-memory-source'

export const gatherBotMemorySources: typeof theirs.gatherBotMemorySources = () => {
  const gathered = theirs.gatherBotMemorySources()
  return { ...gathered, row: (body) => { if (!isByPhone(body) || !isThePersons(body)) gathered.row(body) } }
}
export const botMemorySourcesOf: typeof theirs.botMemorySourcesOf = (bodies) => {
  const gathered = gatherBotMemorySources()
  for (const body of bodies) gathered.row(body)
  return gathered.read()
}
