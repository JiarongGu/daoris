// What only the person can decide, as companions put it to them on their items. It waits in the window. It is told to the kernel as well, once, so that whoever
// listens there can bring it to the person where they are.
import type { Kernel } from '@daoris/kernel'
import type { Bot, BotItem } from '@daoris/refs/orca'
import type { Orca } from './orca.ts'

/** What is asked, with what can be chosen. It is in the companion's own words, and so in the person's language. */
const askedIn = ({ title, question }: BotItem) => {
  const { text = '', decisions = [] } = question ?? {}
  return `**${title}**\n\n${decisions.length ? decisions.map(({ question, replies }) => [question, ...replies.map(({ label, detail }, at) => `${at + 1}. ${label}${detail ? ` (${detail})` : ''}`)].join('\n')).join('\n\n') : text}`
}

export function openAsks({ orca, kernel }: { orca: Orca; kernel: Kernel }) {
  const bots = () => orca.runtime.parts.bots.bots.list()
  const asks = async (bot: Bot): Promise<BotItem[]> =>
    ((await orca.call('bots.items.owner.list', { botId: bot.id })).items as BotItem[] ?? []).filter(({ owner, status, question }) => owner.botId === bot.id && status === 'needs_you' && question)

  /** What each of them had put to the person already, by companion. What waited before Daoris was started was told then. */
  const told = new Map<string, ReadonlySet<string>>()
  async function look(): Promise<void> {
    for (const bot of bots()) {
      const before = told.get(bot.id), waiting = await asks(bot)
      told.set(bot.id, new Set(waiting.map(({ question }) => question!.eventId)))
      // The person wants to hear nothing from them outside the window.
      if (!before || bot.notifications?.needsPermission === false) continue
      for (const one of waiting) if (!before.has(one.question!.eventId)) kernel.tell({ kind: 'ask', id: one.question!.eventId, place: one.chat.id, from: bot.id, text: askedIn(one), named: true, among: [] }, ['person'])
    }
  }
  let looking = Promise.resolve()
  const again = () => (looking = looking.then(look).catch((error) => console.error('what waits for the person could not be read', error)))
  const leave = orca.follow('runtime.clientEvents.subscribe', {}, ({ type, kinds }) => { if (type === 'botsChanged' && (!kinds || kinds.some((one: string) => ['bot', 'items'].includes(one)))) void again() })
  void again()

  return {
    /** What still waits for the person of this companion, told to them with words of the person's from elsewhere than the window: an answer to it there names
     *  nothing. */
    async waits(bot: Bot): Promise<string | undefined> {
      const waiting = await asks(bot)
      return waiting.length ? `This waits for them on your items, and was sent to them there as well:\n\n${waiting.map((one) => `Item ${one.number}: ${askedIn(one)}`).join('\n\n')}\n\nIf their words answer one of these, take that as their choice: write it on the item with \`orca bot item set <n> --status working --comment '<what they chose>'\` and go on with it. Where another conversation of yours is at work on it, tell that one with \`orca orchestration send --chat <its id>\`.` : undefined
    },
    close: leave
  }
}
export type Asks = ReturnType<typeof openAsks>
