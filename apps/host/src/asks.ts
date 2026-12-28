// What only the person can decide, as companions put it to them on their items. It waits in the window. It is told to the kernel as well, so that whoever listens
// there can bring it to the person where they are, and what is kept here is where each got to them. What did not is told again once it can be.
import type { Kernel } from '@daoris/kernel'
import type { Bot, BotItem } from '@daoris/refs/orca'
import type { Orca } from './orca.ts'
import type { openSettings } from './settings.ts'

type Needs = {
  orca: { runtime: { parts: { bots: { bots: { list(): readonly Bot[] } } } } } & Pick<Orca, 'call' | 'follow'>
  kernel: Pick<Kernel, 'tell'>
  settings: Pick<ReturnType<typeof openSettings>, 'now' | 'change'>
  /** Orca's: in which applications a companion can be spoken to, and what one says before what it wants decided. */
  appsOf(bot: Bot): readonly string[]
  around(question: NonNullable<BotItem['question']>): string
}

/** So long after it failed it is told again, as Orca does it. After the last of these it waits for something to happen. */
const AGAIN = [1, 2, 4, 8, 15, 30].map((seconds) => seconds * 1000)

/** All that is asked, with what can be chosen and what the companion says before that. It is in their own words, and so in the person's language, and what is said of
 *  the choices is too. */
function askedIn({ title, question }: BotItem, before: string): string {
  const { decisions = [] } = question!, isChinese = /[\u4e00-\u9fff]/.test(`${title}${before}`)
  const several = isChinese ? '（可以选几样）' : ' (choose any)', best = isChinese ? '（推荐）' : ' (recommended)'
  return [`**${title}**`, before, ...decisions.map(({ question, replies, multi }) => [
    `${question}${multi ? several : ''}`, ...replies.map(({ label, detail, recommended }, at) => `${at + 1}. ${label}${recommended ? best : ''}${detail ? `${isChinese ? '：' : ': '}${detail}` : ''}`)
  ].join('\n'))].filter(Boolean).join('\n\n')
}

export function openAsks({ orca, kernel, settings, appsOf, around }: Needs) {
  const asks = async (bot: Bot): Promise<BotItem[]> =>
    ((await orca.call('bots.items.owner.list', { botId: bot.id })).items as BotItem[] ?? []).filter(({ owner, status, question }) => owner.botId === bot.id && status === 'needs_you' && question)

  /** Those that were told and are not known to have got there, nor to have failed. */
  const onTheirWay = new Set<string>()
  let failures = 0, later: ReturnType<typeof setTimeout> | undefined, isOver = false
  async function look(): Promise<void> {
    if (isOver) return
    /** Where the companion of each that waits can be spoken to. */
    const waiting = new Map<string, readonly string[]>()
    for (const bot of orca.runtime.parts.bots.bots.list()) {
      const apps = appsOf(bot), mayTell = apps.length > 0 && !bot.paused && bot.notifications?.needsPermission !== false
      for (const one of await asks(bot)) {
        const { eventId: id } = one.question!, app = settings.now.brought[id]
        waiting.set(id, apps)
        // It got to them in one of these. Where they cannot be spoken to there any more, nobody can answer it there either.
        if ((app !== undefined && apps.includes(app)) || !mayTell || onTheirWay.has(id)) continue
        onTheirWay.add(id)
        kernel.tell({ kind: 'ask', id, place: one.chat.id, from: bot.id, text: askedIn(one, around(one.question!)), named: true, among: [] }, ['person'])
      }
    }
    const all = Object.entries(settings.now.brought), still = all.filter(([id, app]) => waiting.get(id)?.includes(app))
    if (still.length < all.length) settings.change({ brought: Object.fromEntries(still) })
  }
  let looking = Promise.resolve()
  const lookOn = () => (looking = looking.then(look).catch((error) => console.error('what waits for the person could not be read', error)))
  /** Something is another that may let one of them get there now. */
  function again(): Promise<void> {
    failures = 0
    return lookOn()
  }
  const leave = orca.follow('runtime.clientEvents.subscribe', {}, ({ type, kinds }) => { if (type === 'botsChanged' && (!kinds || kinds.some((one: string) => ['bot', 'items'].includes(one)))) void again() })

  return {
    again,
    /** What became of one that was told: the application in which it got to the person, or nothing where nobody could bring it there. */
    came(id: string, app: string | undefined, hasFailed = false): void {
      onTheirWay.delete(id)
      if (app !== undefined) settings.change({ brought: { ...settings.now.brought, [id]: app } })
      else if (hasFailed && failures < AGAIN.length) {
        clearTimeout(later)
        later = setTimeout(() => void lookOn(), AGAIN[failures++])
        later.unref()
      }
    },
    /** What this companion wants decided and has put to the person in that application, told to them with the person's words from there: an answer names nothing.
     *  It holds for what is asked now, and Orca refuses it where that is another question by then. */
    async waits(bot: Bot, app: string): Promise<string | undefined> {
      const theirs = (await asks(bot)).filter(({ question }) => settings.now.brought[question!.eventId] === app)
      return theirs.length ? `This waits for them on your items, and was sent to them here:\n\n${theirs.map((one) => `Item ${one.number}, version ${one.version}: ${askedIn(one, around(one.question!))}`).join('\n\n')}\n\nIf their words answer one of these, take that as their choice: write it on the item with \`orca bot item set <n> --expected-version <its version> --status in-progress --comment '<what they chose>'\` and go on with it. Where that is refused, the item is another by now: read it, and ask them again unless it is still the same question. If you cannot tell which one they mean, ask. Where another conversation of yours is at work on it, tell that one with \`orca orchestration send --chat <its id>\`.` : undefined
    },
    close(): void {
      isOver = true
      clearTimeout(later)
      leave()
    }
  }
}
export type Asks = ReturnType<typeof openAsks>
