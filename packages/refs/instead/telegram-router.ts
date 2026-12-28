// Stands in for who Orca says wrote in Telegram. It goes by the name each has there, and two can have the same. The person has let each of them in under a name that
// tells them apart, and by that one they go here, as Orca itself does it for Feishu: on the page, in the conversation, and where they gave leave or answered.
import * as theirs from '../../../refs/orca/src/main/telegram/telegram-router'
import type { TelegramRouteDecision } from '../../../refs/orca/src/main/telegram/telegram-addressing'

export * from '../../../refs/orca/src/main/telegram/telegram-router'

function named<One extends TelegramRouteDecision>(one: One): One {
  if ((one.kind !== 'message' && one.kind !== 'callback') || one.role !== 'member') return one
  const { bot, botRef, senderId } = one, known = bot.members?.find(({ id, source, workspaceId }) => id === senderId && source === 'telegram' && (workspaceId ?? botRef.telegramBotId) === botRef.telegramBotId)
  return known ? { ...one, senderName: known.name } : one
}
export class TelegramRouter extends theirs.TelegramRouter {
  constructor(deps: ConstructorParameters<typeof theirs.TelegramRouter>[0]) {
    // What is typed as an answer goes no further than there.
    super({ ...deps, answeredByTyping: deps.answeredByTyping && ((routed) => deps.answeredByTyping!(named(routed))) })
  }
  override async routeUpdate(...asked: Parameters<theirs.TelegramRouter['routeUpdate']>): ReturnType<theirs.TelegramRouter['routeUpdate']> {
    return named(await super.routeUpdate(...asked))
  }
}
