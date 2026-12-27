// The companions on the person's phone. How words come from Telegram and Feishu and go back there, who may write and how one is connected is all Orca's. It does
// not tell the phone what a companion wants decided, though it has the way to. That is done here, and whoever answers it there is known to have answered it.
import type { Bot, BotItem } from '@daoris/refs/orca'
import type { Orca } from './orca.ts'

/** The person has shown on their phone that it is them. Until then nobody is answered there, and nobody can be told anything. */
const isPaired = ({ telegramBots = [], larkApps = [] }: Bot) => telegramBots.some((one) => one.ownerTelegramUserId) || larkApps.some((one) => one.ownerOpenId)
/** What is asked, with what can be chosen. It is in the companion's own words, and so in the person's language. */
const askedIn = ({ title, question }: BotItem) => {
  const { text = '', decisions = [] } = question ?? {}
  return `**${title}**\n\n${decisions.length ? decisions.map(({ question, replies }) => [question, ...replies.map(({ label, detail }, at) => `${at + 1}. ${label}${detail ? ` (${detail})` : ''}`)].join('\n')).join('\n\n') : text}`
}

export function openPhones(orca: Orca) {
  const bots = () => orca.runtime.parts.bots.bots.list()
  const asks = async (bot: Bot): Promise<BotItem[]> =>
    ((await orca.call('bots.items.owner.list', { botId: bot.id })).items as BotItem[] ?? []).filter(({ owner, status, question }) => owner.botId === bot.id && status === 'needs_you' && question)

  /** What each of them had put to the person already, by companion. What waited before they came to the phone the person has seen here. */
  const told = new Map<string, ReadonlySet<string>>()
  async function look(): Promise<void> {
    for (const bot of bots()) {
      if (!isPaired(bot)) {
        told.delete(bot.id)
        continue
      }
      const before = told.get(bot.id), waiting = await asks(bot)
      told.set(bot.id, new Set(waiting.map(({ question }) => question!.eventId)))
      // The person wants to hear nothing from them outside the window.
      if (!before || bot.notifications?.needsPermission === false) continue
      // Orca puts the same one there only once, by its id.
      for (const one of waiting) if (!before.has(one.question!.eventId)) await orca.call('connector.postOwner', { botId: bot.id, postId: one.question!.eventId, text: askedIn(one) })
    }
  }
  let looking = Promise.resolve()
  const again = () => (looking = looking.then(look).catch((error) => console.error('what waits for the person was not told on their phone', error)))
  const leave = orca.follow('runtime.clientEvents.subscribe', {}, ({ type, kinds }) => { if (type === 'botsChanged' && (!kinds || kinds.some((one: string) => ['bot', 'settings', 'items'].includes(one)))) void again() })
  void again()

  return {
    /** What still waits for the person of this companion, told to them with words of the person's from their phone: an answer to it there names nothing. */
    async waits(bot: Bot): Promise<string | undefined> {
      const waiting = await asks(bot)
      return waiting.length ? `This waits for them on your items, and was sent to their phone as well:\n\n${waiting.map((one) => `Item ${one.number}: ${askedIn(one)}`).join('\n\n')}\n\nIf their words answer one of these, take that as their choice: write it on the item with \`orca bot item set <n> --status working --comment '<what they chose>'\` and go on with it. Where another conversation of yours is at work on it, tell that one with \`orca orchestration send --chat <its id>\`.` : undefined
    },
    close: leave
  }
}
export type Phones = ReturnType<typeof openPhones>
