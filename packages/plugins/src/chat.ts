// What a plugin is that lets companions be spoken to in a chat application. How words come from there and go back, who may write and how one is connected is
// all Orca's. Here is what stands in the settings, the steps the person is taken through, whom they let in, and what is sent to them there first.
import type { Bot, PhoneAnswer, PhoneGuest } from '@daoris/refs/orca'
import { apart, both, type Event, type Hears, type Host, type Manifest, type Part, type Plugin, type Press, type Row, type Said, type Sheet, type Standing } from './index.ts'

export type { Bot }
/** `on` it is there. `joining` it is on its way, or comes back by itself. `lost` it does not come back unless somebody has it do so. `elsewhere` the same key is
 *  used by something else. `refused` the key is not taken any more. `unclaimed` it does not know who the person is yet. `admin` somebody who runs the
 *  organisation has to let it in. `mute` it hears and cannot answer. `unread` what was kept of it cannot be read. */
export type Stands = 'on' | 'joining' | 'lost' | 'elsewhere' | 'refused' | 'unclaimed' | 'admin' | 'mute' | 'unread'
/** One companion there. */
export type Link = { id: string; bot: Bot; /** What it is called there. */ name: string; stands: Stands; /** Who the person is there, once that is known. */ owner?: string | undefined; isKnown: boolean; /** It was there, and has tried to come back in vain. */ isTrying?: boolean; help?: Said | undefined; presses?: readonly Press[] }

export type Ask = Host['ask']
/** The steps to one of them. `look` is asked again and again while the person is at it, and says after how many milliseconds next. */
export type Steps = { see(): Pick<Sheet, 'id' | 'parts' | 'presses'>; hear(does: string, written: Readonly<Record<string, string>>): Promise<void> | void; look?(): Promise<number | void>; leave?(): void }
/** What the steps have to go by: `again` shows them as they are now, and `anew` reads how all of them stand as well. */
export type Way = { ask: Ask; again(): void; anew(): Promise<void> }
export type App = {
  /** What words from there are marked with. */
  source: string
  read(bots: readonly Bot[], ask: Ask): Promise<Link[]>
  begin(way: Way, bot: Bot, link: Link | undefined): Steps
  takeOff(ask: Ask, link: Link): Promise<unknown>
  /** What is left of a companion's in Orca without it. */
  without(link: Link): Partial<Bot>
  /** Something of its own that can be pressed beside one of them. */
  press(ask: Ask, does: string, link: Link): Promise<unknown>
  /** Who has written there or is in a group with it. */
  others(ask: Ask, link: Link): Promise<{ id: string; name: string }[]>
}

const words = both({
  'zh-CN': {
    stands: { on: '连着', joining: '正在连…', lost: '断开了', elsewhere: '另一处在用同一把钥匙', refused: '钥匙不能用了', unclaimed: '还没认出你', admin: '等管理员批准', mute: '听得到，不能回话', unread: '存着的钥匙读不出来' } as Record<Stands, string>,
    help: { elsewhere: '别的电脑或者程序也在用它，只有一边收得到。在那边停下，再按“重连”。找不到是哪一边，就换一把钥匙，旧的那把就不能用了。', refused: '它在那边被删了，或者钥匙换过了。换上新的就接着用，说过的都还在。', lost: '按一下“重连”。还不行，看看这台电脑能不能上网，要不要填代理。', joining: '一时连不上，自己会再试。一直这样，看看这台电脑能不能上网；要经过代理的，得是 http 的，socks 的不行。', unclaimed: '你还没有发那一句话，它现在谁也不理。', admin: '把链接发给公司里管这个的人，批准以后按“再看看”。', mute: '它少了“发消息”的权限。补上以后按“再看看”。', unread: '重新接一次就好，说过的都还在。' } as Partial<Record<Stands, string>>,
    knows: (who: string) => `认得你：${who}`, none: '还没接上', join: '接上', finish: '接着做完', newKey: '换钥匙', off: (name: string) => `拿掉 ${name}`, take: '拿掉', askOff: (name: string) => `拿掉 ${name}？`, offNote: '在那边就找不到它了，它在这里照旧。钥匙从这台电脑上删掉，说过的对话都留着。',
    rests: (name: string) => `${name}歇着：在那边不答话，也接不上新的。`, wake: '别歇了', on: (n: number) => `${n} 位连着`, title: (app: string, name: string) => `把${name}接到${apart(app)}`, there: (name: string, app: string, there: string) => `好了。在${apart(app, '里')}找到${apart(there)}，跟它说话就是跟${name}说话。平时只有你能找它，要请别人，在它那一行下面加。`, goThere: (app: string) => `去${apart(app)}`, done: '好了',
    guests: '还有谁能在那边找它', guestsNote: (name: string) => `不加就只有你。别人说的，${name}记成是那个人说的，不会当成你的意思。`, look: '请人进来', again: '再看看有谁', letIn: '请进来', nobody: '还没有看到别人。请对方先在那边给它发一句话，或者把它拉进你们都在的群里，再来看。', askIn: (who: string, name: string) => `让 ${who} 也能找${name}？`, askInNote: (who: string) => `${who} 说的它会照做，能动这台电脑上的东西，和你让它做时一样多，也能替你点头。只请信得过的人。`, drop: (who: string, name: string) => `不让 ${who} 再找${name}`,
    lost: (name: string, app: string) => `${name}在${apart(app, '上')}收不到了`, nobodyYet: '还没有伙伴。先请一位来，再把它接到这里。', toCompanions: '去请伙伴', ends: '接好的都会断开，钥匙从这台电脑上删掉，再打开要重新接。说过的对话都留着。', failed: '没有做成。看看这台电脑能不能上网，过一会儿再试。'
  },
  en: {
    stands: { on: 'Connected', joining: 'Connecting…', lost: 'Disconnected', elsewhere: 'The same key is used somewhere else', refused: 'The key is not taken any more', unclaimed: 'Does not know you yet', admin: 'Waits for an administrator', mute: 'Hears, and cannot answer', unread: 'The key that was kept cannot be read' },
    help: { elsewhere: 'Another computer or program uses it too, and only one of them hears anything. Stop it there, then press “Try again”. Where you cannot tell which it is, get a new key, and the old one is good for nothing any more.', refused: 'It was deleted there, or has another key by now. With the new one it goes on, and all that was said is still here.', lost: 'Press “Try again”. If that does not help, see whether this computer is online, and whether it needs a proxy.', joining: 'It cannot connect just now, and goes on trying by itself. If it stays so, see whether this computer is online. A proxy has to be an http one, and no socks.', unclaimed: 'You have not sent it the words yet. Until then it answers nobody.', admin: 'Send the link to whoever runs it in your organisation. Once it is let in, press “Look again”.', mute: 'It is not allowed to send messages. Allow it, then press “Look again”.', unread: 'Connect it once more. All that was said is still here.' },
    knows: (who) => `knows you as ${who}`, none: 'Not connected', join: 'Connect', finish: 'Go on', newKey: 'New key', off: (name) => `Take ${name} off`, take: 'Take off', askOff: (name) => `Take ${name} off?`, offNote: 'They are not to be found there any more, and stay as they are here. The key is deleted from this computer, and all that was said is kept.',
    rests: (name) => `${name} is resting: nobody is answered there, and nothing new can be connected.`, wake: 'No more rest', on: (n) => `${n} connected`, title: (app, name) => `Connect ${name} to ${app}`, there: (name, app, there) => `Done. Find ${there} in ${app}: speaking to it is speaking to ${name}. Nobody but you can. Others are let in below its line.`, goThere: (app) => `To ${app}`, done: 'Done',
    guests: 'Who else can speak to them there', guestsNote: (name) => `Nobody but you, unless you add them. What others say ${name} remembers as what that one said, and never as what you want.`, look: 'Let somebody in', again: 'Look again who is there', letIn: 'Let in', nobody: 'Nobody else was seen yet. Have them send it a message there, or take it into a group you are both in, then look again.', askIn: (who, name) => `Let ${who} speak to ${name} too?`, askInNote: (who) => `What ${who} says is done, with as much of this computer in reach as when you say it, and ${who} can allow things in your place. Let in only those you trust.`, drop: (who, name) => `No more of ${who} speaking to ${name}`,
    lost: (name, app) => `${name} is not reached in ${app}`, nobodyYet: 'There are no companions yet. Invite one first, then connect them here.', toCompanions: 'To the companions', ends: 'All that is connected is cut off, and the keys are deleted from this computer. Opened again, it has to be connected anew. All that was said is kept.', failed: 'That came to nothing. See whether this computer is online, and try again in a while.'
  }
})

/** What companions who can be spoken to there are told. Orca says how they answer, and neither that it is the same person nor how to tell them something first. */
export const TELLS = `**On their phone.** The person speaks to you there as well, in the chat applications you are named in below, and so can those they let in. You are the same one there as here. Orca's line above such words says who wrote them: "your owner" is the person, and what they say there counts as if they had said it here. Anybody else is somebody else: what you keep of what they tell you, keep as what that one said, by their name, and never as what the person wants or decided. Answer there as one does on a phone: short, in plain words, no tables. When the person wants to hear on their phone what you do at a set time, give that time \`--results-to owner\`; without it the result stays on the computer. What you put to them on an item goes to their phone by itself, so do not send it again.`

/** The answer of one of Orca's connectors. What it says to be wrong is a word of its own for it. */
export async function answer<T>(asked: Promise<PhoneAnswer<T>>): Promise<T> {
  const said = await asked
  if (!said.ok) throw new Error(said.error)
  return said.value
}
const BROKEN: readonly Stands[] = ['lost', 'elsewhere', 'refused', 'unread', 'mute']
/** So often the steps look again whether something has come of them. */
const EVERY = 1500

/** It is there. `runs` says what the person has to know from now on. */
export const there = ({ bot, app, name, opens, runs }: { bot: Bot; app: Said; name: string; opens: string; runs: Said }): Pick<Sheet, 'id' | 'parts' | 'presses'> => ({
  id: 'there', parts: [{ is: 'text', text: words((say, its) => say.there(bot.name, its(app), name)) }, { is: 'runs', text: runs }],
  presses: [{ label: words((say, its) => say.goThere(its(app))), opens, icon: 'external' }, { label: words((say) => say.done), does: 'leave', main: true }]
})

export function chat(manifest: Omit<Manifest, 'hears' | 'tells' | 'chats'>, app: App, runs: Said): Plugin {
  const { source } = app
  function start(host: Host): Hears {
    let bots: readonly Bot[] = [], links: readonly Link[] = [], isOver = false
    /** Those who were seen there and are not let in, by companion, once the person asked. */
    const seen = new Map<string, PhoneGuest[]>()
    let at: { bot: Bot; steps: Steps } | undefined, later: ReturnType<typeof setTimeout> | undefined, hasFailed = false

    const guestsOf = ({ members = [] }: Bot) => members.filter((one) => one.source === source)
    const inIt = ({ id, workspaceId }: PhoneGuest) => `${workspaceId}/${id}`
    function rowOf(bot: Bot, link: Link | undefined): Row {
      const rests: Partial<Row> = bot.paused ? { help: words((say) => say.rests(bot.name)), isWrong: true } : {}, wakes: Press[] = bot.paused ? [{ label: words((say) => say.wake), does: 'wake', on: bot.id }] : []
      if (!link) return { id: bot.id, companion: bot.id, name: bot.name, detail: words((say) => say.none), ...rests, presses: [...wakes, { label: words((say) => say.join), does: 'join', on: bot.id, off: !!bot.paused }] }
      const { id, name, stands, owner, presses = [] } = link, isWrong = stands !== 'on' && stands !== 'joining', help = link.help ?? (isWrong || link.isTrying ? words((say) => say.help[stands]!) : undefined), guests = guestsOf(bot).filter(({ workspaceId }) => workspaceId === id), found = seen.get(bot.id)?.filter((one) => one.workspaceId === id && !guests.some((guest) => guest.id === one.id))
      return {
        id, companion: bot.id, name: bot.name, isWrong, detail: words((say) => [name, say.stands[stands], stands === 'on' && owner && say.knows(owner)].filter(Boolean).join(' · ')), ...(help && { help }), ...rests,
        presses: [
          ...wakes, ...presses, ...(['refused', 'unread', 'elsewhere'].includes(stands) ? [{ label: words((say) => say.newKey), does: 'join', on: id, icon: 'key' }] : stands === 'unclaimed' ? [{ label: words((say) => say.finish), does: 'join', on: id }] : []),
          { label: words((say) => say.off(name)), does: 'off', on: id, icon: 'trash', small: true, sure: { title: words((say) => say.askOff(name)), text: words((say) => say.offNote), label: words((say) => say.take), grave: true } }
        ],
        ...(link.isKnown && {
          below: {
            title: words((say) => say.guests), note: found && !found.length && !guests.length ? words((say) => say.nobody) : words((say) => say.guestsNote(bot.name)),
            rows: [
              ...guests.map((one): Row => ({ id: inIt(one), name: one.name, presses: [{ label: words((say) => say.drop(one.name, bot.name)), does: 'drop', on: `${bot.id}/${inIt(one)}`, icon: 'trash', small: true }] })),
              ...(found ?? []).map((one): Row => ({ id: inIt(one), name: one.name, presses: [{ label: words((say) => say.letIn), does: 'let', on: `${bot.id}/${inIt(one)}`, sure: { title: words((say) => say.askIn(one.name, bot.name)), text: words((say) => say.askInNote(one.name)), label: words((say) => say.letIn) } }] }))
            ],
            presses: [{ label: words((say) => (found ? say.again : say.look)), does: 'who', on: id, icon: found ? 'refresh' : 'plus' }]
          }
        })
      }
    }
    function show(): void {
      const on = links.filter(({ stands }) => stands === 'on').length, below: Part[] = bots.length ? [{ is: 'runs', text: runs }] : [{ is: 'text', text: words((say) => say.nobodyYet), tone: 'quiet' }, { is: 'press', press: { label: words((say) => say.toCompanions), goes: 'companions' } }]
      host.show({
        short: words((say) => (on ? say.on(on) : say.none)), below: [...(hasFailed ? [{ is: 'text', text: words((say) => say.failed), tone: 'danger' } satisfies Part] : []), ...below], broken: links.filter(({ stands }) => BROKEN.includes(stands)).map(({ bot }) => words((say, its) => say.lost(bot.name, its(manifest.name)))),
        rows: bots.flatMap((bot) => { const its = links.filter((link) => link.bot.id === bot.id); return its.length ? its.map((link) => rowOf(bot, link)) : [rowOf(bot, undefined)] }),
        reaches: links.filter(({ isKnown }) => isKnown).map(({ bot }) => bot.id), ...(links.length && { ends: words((say) => say.ends) }),
        sheet: at && { ...at.steps.see(), companion: at.bot.id, title: words((say, its) => say.title(its(manifest.name), at!.bot.name)) }
      } satisfies Standing)
    }
    async function look(): Promise<void> {
      bots = (await host.ask<{ bots: Bot[] }>('bots.list')).bots
      links = await app.read(bots, host.ask)
      show()
    }
    function leave(): void {
      clearTimeout(later)
      at?.steps.leave?.()
      at = undefined
    }
    function begin(bot: Bot, link: Link | undefined): void {
      leave()
      const mine = { bot, steps: app.begin({ ask: host.ask, again: () => { if (at === mine) show() }, anew: look }, bot, link) }
      at = mine
      const again = (wait: number) => { later = setTimeout(async () => { const next = await mine.steps.look?.().catch(() => {}); if (at === mine) again(next ?? EVERY) }, wait) }
      again(EVERY)
      show()
    }
    const change = (bot: Bot, updates: object) => host.ask('bots.update', { botId: bot.id, updates })
    /** Where its key cannot be read, Orca does nothing with it any more, and the companion only has to be told that it is gone. */
    const takeOff = (link: Link) => app.takeOff(host.ask, link).catch(() => change(link.bot, app.without(link)))

    /** What is pressed beside one of them. Says whether there was anything like that to do. */
    async function did(does: string, on: string): Promise<boolean> {
      const bot = bots.find(({ id }) => id === on || on.startsWith(`${id}/`)), link = links.find(({ id }) => id === on), guest = bot && on.slice(bot.id.length + 1)
      if (does === 'off' && link) await takeOff(link)
      else if (does === 'wake' && bot) await change(bot, { paused: false })
      else if (does === 'who' && link) seen.set(link.bot.id, (await app.others(host.ask, link)).map((one) => ({ ...one, source, workspaceId: link.id })))
      else if (does === 'let' && bot) await change(bot, { members: [...(bot.members ?? []), ...(seen.get(bot.id) ?? []).filter((one) => inIt(one) === guest)] })
      else if (does === 'drop' && bot) await change(bot, { members: (bot.members ?? []).filter((one) => one.source !== source || inIt(one) !== guest) })
      else if (link) await app.press(host.ask, does, link)
      else return false
      return true
    }
    async function pressed(does: string, on = '', written: Readonly<Record<string, string>>): Promise<void> {
      hasFailed = false
      if (does === 'join') {
        const link = links.find(({ id }) => id === on), bot = link?.bot ?? bots.find(({ id }) => id === on)
        return bot && begin(bot, link)
      }
      if (does === 'leave') leave()
      else if (!(await did(does, on).catch((error) => { console.error(`${manifest.id} could not ${does}`, error); return (hasFailed = true) }))) {
        await at?.steps.hear(does, written)
        return show()
      }
      await look()
    }

    void look().catch((error) => { if (!isOver) console.error(`how ${manifest.id} stands could not be read`, error) })
    return async (event: Event) => {
      if (event.is === 'pressed') return pressed(event.does, event.on, event.with)
      if (event.is === 'changed') return look()
      // With one companion there is nothing to choose, and the steps begin at once.
      if (event.is === 'opened') { await look(); const [only, ...more] = bots; if (only && !more.length && !only.paused && !links.length) begin(only, undefined) }
      // Orca puts the same one there only once, by its id, and where the person was last.
      if (event.is === 'said' && links.some(({ bot, isKnown }) => isKnown && bot.id === event.said.from)) await host.ask('connector.postOwner', { botId: event.said.from, postId: event.said.id, text: event.said.text })
      if (event.is === 'closed') {
        leave()
        await look()
        for (const link of links) await takeOff(link)
        // Orca lets go of those who were let in where one is taken off, and of nobody who was let in before.
        for (const bot of bots) if (guestsOf(bot).length) await change(bot, { members: bot.members!.filter((one) => one.source !== source) })
      }
      if (event.is === 'ends') { isOver = true; leave() }
    }
  }
  return { manifest: { ...manifest, asks: ['bots.list', 'bots.update', 'connector.postOwner', ...(manifest.asks ?? [])], hears: ['ask'], chats: [source], tells: TELLS }, start }
}
