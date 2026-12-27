// Stands in for where Orca says a new line on a bot's page came from. It names whoever wrote from a phone, the bot's owner as well. The person is the same one
// on their phone and in the window, so of them it names nobody, but for others whose words they brought along out of a group.
import * as theirs from '../../../refs/orca/src/shared/bots/turns/bot-memory-source'
import { isByPhone, isThePersons, type ByPhone } from '../src/by-phone'

export * from '../../../refs/orca/src/shared/bots/turns/bot-memory-source'

function besideThem(body: ByPhone): theirs.BotMemorySources {
  const { asker: { place, noAccess = [] }, quoted = [] } = body
  if (place.kind === 'direct_message' || !(quoted.length || noAccess.length)) return { places: [], urls: [] }
  const { places, urls } = theirs.botMemorySourcesOf([body])
  return { places: places.map(({ place }) => ({ place, people: noAccess.flatMap(({ name }) => name ?? []) })), urls }
}

export const gatherBotMemorySources: typeof theirs.gatherBotMemorySources = () => {
  const gathered = theirs.gatherBotMemorySources()
  return { ...gathered, row: (body) => (isByPhone(body) && isThePersons(body) ? gathered.sources(besideThem(body)) : gathered.row(body)) }
}
export const botMemorySourcesOf: typeof theirs.botMemorySourcesOf = (bodies) => {
  const gathered = gatherBotMemorySources()
  for (const body of bodies) gathered.row(body)
  return gathered.read()
}
