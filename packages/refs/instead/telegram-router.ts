// Stands in for who Orca says wrote in Telegram. It goes by the name each has there, and two can have the same. The person has let each of them in under a name that
// tells them apart, and by that one they go here, as Orca itself does it for Feishu: on the page, in the conversation and where they gave leave.
import * as theirs from '../../../refs/orca/src/main/telegram/telegram-router'

export * from '../../../refs/orca/src/main/telegram/telegram-router'

export class TelegramRouter extends theirs.TelegramRouter {
  override async routeUpdate(...asked: Parameters<theirs.TelegramRouter['routeUpdate']>): ReturnType<theirs.TelegramRouter['routeUpdate']> {
    const decision = await super.routeUpdate(...asked)
    if ((decision.kind !== 'message' && decision.kind !== 'callback') || decision.role !== 'member') return decision
    const { bot, botRef, senderId } = decision, known = bot.members?.find(({ id, source, workspaceId }) => id === senderId && source === 'telegram' && (workspaceId ?? botRef.telegramBotId) === botRef.telegramBotId)
    return known ? { ...decision, senderName: known.name } : decision
  }
}
