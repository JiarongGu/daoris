// Stands in for where one agent's words to another go, before Orca looks which conversation of theirs that is. Only what is asked of somebody by name,
// or handed to them, can go to another: an answer belongs to whoever asked. Whoever listens hears of it where it is written down: see message-insert.ts.
import * as theirs from '../../../refs/orca/src/main/runtime/rpc/methods/orchestration/messaging/bot-chat-address'
import { botOfAddress, parseBotAddress } from '../../../refs/orca/src/shared/bot-roster'
import { arranging } from '../src/arranging'

export * from '../../../refs/orca/src/main/runtime/rpc/methods/orchestration/messaging/bot-chat-address'

export const routeBotMail: typeof theirs.routeBotMail = (context, input) => {
  const { params, to, sender } = input, name = parseBotAddress(to)
  if (name === null || (params.type !== 'question' && params.type !== 'handoff')) return theirs.routeBotMail(context, input)
  const bots = context.runtime.bots.list(), bot = botOfAddress(bots, name)
  if (!bot) return theirs.routeBotMail(context, input)
  const text = [params.subject, params.body].filter(Boolean).join('\n\n')
  const [id = bot.id] = arranging.choose({ kind: 'mail', place: bot.id, from: sender.address, text, named: true, among: bots.filter(({ paused }) => !paused).map(({ id }) => id) }, [bot.id])
  return theirs.routeBotMail(context, id === bot.id ? input : { ...input, to: `bot:${id}` })
}
