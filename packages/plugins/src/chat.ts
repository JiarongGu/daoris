// What a plugin is that lets companions be spoken to in a chat application. How words come from there and go back, who may write and how one is connected is
// all Orca's. Here is what stands in the settings, the steps the person is taken through, whom they let in, and what is sent to them there first.
import type { Bot, PhoneAnswer, PhoneGuest } from '@daoris/refs/orca'
import { apart, both, type Event, type Hears, type Host, type Manifest, type Part, type Plugin, type Press, type Row, type Said, type Sheet, type Standing } from './index.ts'

export type { Bot }
/** Somebody who can be let in, as Orca would keep them. `handle` is a name that nobody else has there. */
export type Found = PhoneGuest & { handle?: string | undefined }
/** `on` it is there. `joining` it is on its way, or comes back by itself. `lost` it does not come back unless somebody has it do so. `elsewhere` the same key is
 *  used by something else. `refused` the key is not taken any more. `unclaimed` it does not know who the person is yet. `admin` somebody who runs the
 *  organisation has to let it in. `mute` it hears and cannot answer. `gone` it is known here, and nothing runs for it. `unread` the keys that are kept cannot be
 *  read, which are those of all who are there. `unstarted` nothing of the application runs here. */
export type Stands = 'on' | 'joining' | 'lost' | 'elsewhere' | 'refused' | 'unclaimed' | 'admin' | 'mute' | 'gone' | 'unread' | 'unstarted'
/** One companion there. */
export type Link = { id: string; bot: Bot; /** What it is called there. */ name: string; stands: Stands; /** Who the person is there, once that is known. */ owner?: string | undefined; isKnown: boolean; /** It was there, and has tried to come back in vain. */ isTrying?: boolean; help?: Said | undefined; presses?: readonly Press[] }

export type Ask = Host['ask']
/** The steps to one of them. `look` is asked again and again while the person is at it, and says after how many milliseconds next. */
export type Steps = { see(): Pick<Sheet, 'id' | 'parts' | 'presses'>; hear(does: string, written: Readonly<Record<string, string>>): Promise<void> | void; look?(): Promise<number | void>; leave?(): void }
/** What the steps have to go by: `again` shows them as they are now, and `anew` reads how all of them stand as well. `came` is to be told whenever one was connected,
 *  by its id: where the person has left meanwhile it is taken back, unless it was there before. */
export type Way = { ask: Ask; again(): void; anew(): Promise<void>; came(id: string): Promise<void> }
export type App = {
  /** What words from there are marked with. */
  source: string
  /** What is left of a companion's in Orca without any there, and how many it can have. */
  none: Partial<Bot>
  most: number
  /** Everybody in a group can be let in at once, to be heard in that group alone. */
  hasGroups?: true
  read(bots: readonly Bot[], ask: Ask): Promise<Link[]>
  begin(way: Way, bot: Bot, link: Link | undefined): Steps
  takeOff(ask: Ask, link: Pick<Link, 'id' | 'bot'>): Promise<unknown>
  /** Something of its own that can be pressed beside one of them. */
  press(ask: Ask, does: string, link: Link): Promise<unknown>
  /** Who has written there or is in a group with it, and with `hasGroups` those groups. */
  others(ask: Ask, link: Link): Promise<readonly Found[]>
}

const words = both({
  'zh-CN': {
    stands: { on: '连着', joining: '正在连…', lost: '断开了', elsewhere: '另一处在用同一把钥匙', refused: '钥匙不能用了', unclaimed: '还没认出你', admin: '等管理员批准', mute: '听得到，不能回话', gone: '没有连着', unread: '存着的钥匙读不出来', unstarted: '没能起来' } as Record<Stands, string>,
    help: { elsewhere: '别的电脑或者程序也在用它，只有一边收得到。在那边停下，再按“重连”。找不到是哪一边，就换一把钥匙，旧的那把就不能用了。', refused: '它在那边被删了，或者钥匙换过了。换上新的就接着用，说过的都还在。', lost: '按一下“重连”。还不行，看看这台电脑能不能上网，要不要填代理。', joining: '一时连不上，自己会再试。一直这样，看看这台电脑能不能上网；要经过代理的，得是 http 的，socks 的不行。', unclaimed: '你还没有发那一句话，它现在谁也不理。', admin: '把链接发给公司里管这个的人，批准以后按“再看看”。', mute: '它少了“发消息”的权限。补上以后按“再看看”。', gone: '它还记在这里，可是没有在收。换上钥匙重新接，或者拿掉。', unstarted: '在这台电脑上没能起来。看看磁盘还有没有地方，再按“再看看”。还不行，就重开一次道衍。' } as Partial<Record<Stands, string>>,
    unread: (others: readonly string[]) => `存着的钥匙是放在一起的，现在都读不出来。重新接一次就好，说过的都还在${others.length ? `；${others.join('、')}也要各自重新接一次` : ''}。不想要了，关掉这个插件就都删掉。`, askAnew: (name: string) => `重新接${apart(name)}？`, anewNote: (others: readonly string[]) => `存着的钥匙会全部换掉。${others.join('、')}也接在这里，之后要各自重新接一次。`, anew: '重新接',
    knows: (who: string) => `认得你：${who}`, none: '还没接上', join: '接上', more: '再接一个', finish: '接着做完', newKey: '换钥匙', check: '再看看', off: (name: string) => `拿掉 ${name}`, take: '拿掉', askOff: (name: string) => `拿掉 ${name}？`, offNote: '在那边就找不到它了，它在这里照旧。钥匙从这台电脑上删掉，说过的对话都留着。', kept: '没有拿掉：它的钥匙没能从这台电脑上删掉，可能别的程序正占着那个文件。它还留着，过一会儿再按一次。',
    rests: (name: string) => `${name}歇着：在那边不答话，也接不上新的。`, wake: '别歇了', on: (n: number) => `${n} 位连着`, title: (app: string, name: string) => `把${name}接到${apart(app)}`, there: (name: string, app: string, there: string) => `好了。在${apart(app, '里')}找到${apart(there)}，跟它说话就是跟${name}说话。平时只有你能找它，要请别人，在它那一行下面加。`, goThere: (app: string) => `去${apart(app)}`, done: '好了',
    guests: '还有谁能在那边找它', guestsNote: (name: string) => `不加就只有你。别人说的，${name}记成是那个人说的，不会当成你的意思。`, look: '请人进来', lookGroups: '请人或者群进来', again: '再看看有谁', letIn: '请进来', nobody: '还没有看到别人。请对方先在那边给它发一句话，或者把它拉进你们都在的群里，再来看。', askIn: (who: string, name: string) => `让 ${who} 也能找${name}？`, askInNote: (who: string) => `${who} 说的它会照做，能动这台电脑上的东西，和你让它做时一样多，也能替你点头。只请信得过的人。`, drop: (who: string, name: string) => `不让 ${who} 再找${name}`,
    group: '群：里面的人在群里叫它才行', askGroupIn: (group: string, name: string) => `让“${group}”里的人都能找${name}？`, askGroupInNote: (name: string) => `群里的每个人，还有以后进群的，都能在这个群里叫${name}做事，能动这台电脑上的东西，和你让它做时一样多。他们不能单独找它，也不能替你点头。只请信得过的群。`, full: '没有请进来：能请的人数已经满了，先拿掉几位。',
    lost: (name: string, app: string) => `${name}在${apart(app, '上')}收不到了`, nobodyYet: '还没有伙伴。先请一位来，再把它接到这里。', toCompanions: '去请伙伴', ends: '接好的都会断开，钥匙从这台电脑上删掉，再打开要重新接。说过的对话都留着。', failed: '没有做成。看看这台电脑能不能上网，过一会儿再试。'
  },
  en: {
    stands: { on: 'Connected', joining: 'Connecting…', lost: 'Disconnected', elsewhere: 'The same key is used somewhere else', refused: 'The key is not taken any more', unclaimed: 'Does not know you yet', admin: 'Waits for an administrator', mute: 'Hears, and cannot answer', gone: 'Not connected', unread: 'The keys that were kept cannot be read', unstarted: 'Did not start' },
    help: { elsewhere: 'Another computer or program uses it too, and only one of them hears anything. Stop it there, then press “Try again”. Where you cannot tell which it is, get a new key, and the old one is good for nothing any more.', refused: 'It was deleted there, or has another key by now. With the new one it goes on, and all that was said is still here.', lost: 'Press “Try again”. If that does not help, see whether this computer is online, and whether it needs a proxy.', joining: 'It cannot connect just now, and goes on trying by itself. If it stays so, see whether this computer is online. A proxy has to be an http one, and no socks.', unclaimed: 'You have not sent it the words yet. Until then it answers nobody.', admin: 'Send the link to whoever runs it in your organisation. Once it is let in, press “Look again”.', mute: 'It is not allowed to send messages. Allow it, then press “Look again”.', gone: 'It is still listed here, and hears nothing. Connect it once more with its key, or take it off.', unstarted: 'It could not start on this computer. See whether there is room on the disk, then press “Look again”. If that does not help, start Daoris again.' },
    unread: (others) => `The keys are kept together, and none of them can be read now. Connect it once more, and all that was said is still here${others.length ? `. ${others.join(', ')} will have to be connected once more too` : ''}. If you do not want it any more, close this plugin, and all of them are deleted.`, askAnew: (name) => `Connect ${name} once more?`, anewNote: (others) => `All the keys that are kept are replaced. ${others.join(', ')} are here too, and have to be connected once more after that.`, anew: 'Connect again',
    knows: (who) => `knows you as ${who}`, none: 'Not connected', join: 'Connect', more: 'Connect another', finish: 'Go on', newKey: 'New key', check: 'Look again', off: (name) => `Take ${name} off`, take: 'Take off', askOff: (name) => `Take ${name} off?`, offNote: 'They are not to be found there any more, and stay as they are here. The key is deleted from this computer, and all that was said is kept.', kept: 'It was not taken off: its key could not be deleted from this computer. Another program may be holding that file. It is still here, so press again in a while.',
    rests: (name) => `${name} is resting: nobody is answered there, and nothing new can be connected.`, wake: 'No more rest', on: (n) => `${n} connected`, title: (app, name) => `Connect ${name} to ${app}`, there: (name, app, there) => `Done. Find ${there} in ${app}: speaking to it is speaking to ${name}. Nobody but you can. Others are let in below its line.`, goThere: (app) => `To ${app}`, done: 'Done',
    guests: 'Who else can speak to them there', guestsNote: (name) => `Nobody but you, unless you add them. What others say ${name} remembers as what that one said, and never as what you want.`, look: 'Let somebody in', lookGroups: 'Let somebody or a group in', again: 'Look again who is there', letIn: 'Let in', nobody: 'Nobody else was seen yet. Have them send it a message there, or take it into a group you are both in, then look again.', askIn: (who, name) => `Let ${who} speak to ${name} too?`, askInNote: (who) => `What ${who} says is done, with as much of this computer in reach as when you say it, and ${who} can allow things in your place. Let in only those you trust.`, drop: (who, name) => `No more of ${who} speaking to ${name}`,
    group: 'A group: whoever is in it calls them there', askGroupIn: (group, name) => `Let everybody in “${group}” speak to ${name}?`, askGroupInNote: (name) => `Everybody in this group, and whoever joins it later, can have ${name} do things there, with as much of this computer in reach as when you say it. They cannot speak to ${name} alone, and cannot allow anything in your place. Let in only a group you trust.`, full: 'Nobody was let in: there are as many as there can be. Take somebody out first.',
    lost: (name, app) => `${name} is not reached in ${app}`, nobodyYet: 'There are no companions yet. Invite one first, then connect them here.', toCompanions: 'To the companions', ends: 'All that is connected is cut off, and the keys are deleted from this computer. Opened again, it has to be connected anew. All that was said is kept.', failed: 'That came to nothing. See whether this computer is online, and try again in a while.'
  }
})

/** What companions who can be spoken to there are told. Orca says how they answer, and neither that it is the same person nor how to tell them something first. */
export const TELLS = `**On their phone.** The person speaks to you there as well, in the chat applications you are named in below, and so can those they let in. You are the same one there as here. Orca's line above such words says who wrote them: "your owner" is the person, and what they say there counts as if they had said it here. Anybody else is somebody else: what you keep of what they tell you, keep as what that one said, by their name, and never as what the person wants or decided. Answer there as one does on a phone: short, in plain words, no tables. To tell the person something there first, when they asked you to or it cannot wait for them to come back, run \`orca bot post --to owner --text '<what you tell them>'\`. When they want to hear on their phone what you do at a set time, give that time \`--results-to owner\`; without it the result stays on the computer. What you put to them on an item goes to their phone by itself, so do not send it again.`

/** The answer of one of Orca's connectors. What it says to be wrong is a word of its own for it. */
export async function answer<T>(asked: Promise<PhoneAnswer<T>>): Promise<T> {
  const said = await asked
  if (!said.ok) throw new Error(said.error)
  return said.value
}
/** What Orca says where nothing can be done with any of them, and how they stand then. */
const SHUT: Readonly<Record<string, Stands>> = { credentials_unreadable: 'unread', host_start_failed: 'unstarted' }
/** How all of them stand as Orca has it, or how each does where it cannot say. */
export const stateOf = async <T>(asked: Promise<T>): Promise<T | Stands> => asked.catch((error: Error) => SHUT[error.message] ?? 'unstarted')
const BROKEN: readonly Stands[] = ['lost', 'elsewhere', 'refused', 'gone', 'unread', 'unstarted', 'mute']
/** So often the steps look again whether something has come of them. */
const EVERY = 1500

/** It is there. `runs` says what the person has to know from now on. */
export const there = ({ bot, app, name, opens, runs }: { bot: Bot; app: Said; name: string; opens: string; runs: Said }): Pick<Sheet, 'id' | 'parts' | 'presses'> => ({
  id: 'there', parts: [{ is: 'text', text: words((say, its) => say.there(bot.name, its(app), name)) }, { is: 'runs', text: runs }],
  presses: [{ label: words((say, its) => say.goThere(its(app))), opens, icon: 'external' }, { label: words((say) => say.done), does: 'leave', main: true }]
})

/** What tells somebody from another of the same name, where they have no name of their own for that. */
const tail = (id: string) => (id.length > 12 ? `…${id.slice(-6)}` : id)
const isShared = ({ id, name }: Found, among: readonly PhoneGuest[]) => among.some((one) => one.id !== id && one.name.trim() === name.trim())
const markOf = (one: Found, among: readonly PhoneGuest[]) => one.handle ?? (isShared(one, among) ? tail(one.id) : undefined)
const inFull = (one: Found, among: readonly PhoneGuest[]) => { const mark = markOf(one, among); return mark === undefined ? one.name : `${one.name} (${mark})` }

export function chat(manifest: Omit<Manifest, 'hears' | 'tells' | 'chats'>, app: App, runs: Said): Plugin {
  const { source } = app
  function start(host: Host): Hears {
    let bots: readonly Bot[] = [], links: readonly Link[] = [], isOver = false
    /** Everybody who was seen there, by the link, once the person asked. */
    const seen = new Map<string, readonly Found[]>()
    let at: { bot: Bot; steps: Steps } | undefined, later: ReturnType<typeof setTimeout> | undefined
    /** What came to nothing the last time something was pressed, and on what that was. */
    let failed: { on: string; text: Said } | undefined
    /** What is being done and may still set something up. */
    const under = new Set<Promise<unknown>>()
    function held<T>(work: Promise<T>): Promise<T> {
      const over: Promise<unknown> = work.then(() => {}, () => {}).then(() => under.delete(over))
      under.add(over)
      return work
    }

    const guestsOf = ({ members = [] }: Bot) => members.filter((one) => one.source === source)
    const inIt = ({ id, workspaceId }: Pick<PhoneGuest, 'id' | 'workspaceId'>) => `${workspaceId}/${id}`
    function belowOf(bot: Bot, { id }: Link): Row['below'] {
      const guests = guestsOf(bot).filter(({ workspaceId }) => workspaceId === id), all = seen.get(id), among = [...(all ?? []), ...guests], found = all?.filter((one) => !guests.some((guest) => guest.id === one.id))
      const rowOf = (one: Found, press: Omit<Press, 'on'>): Row => {
        const mark = markOf(one, among)
        return { id: inIt(one), name: one.name, ...(one.kind === 'group' ? { detail: words((say) => say.group) } : mark !== undefined && { detail: mark }), presses: [{ ...press, on: `${bot.id}/${inIt(one)}` }] }
      }
      return {
        title: words((say) => say.guests), note: found && !found.length && !guests.length ? words((say) => say.nobody) : words((say) => say.guestsNote(bot.name)),
        rows: [
          ...guests.map((one) => rowOf({ ...one, handle: all?.find((other) => other.id === one.id)?.handle }, { label: words((say) => say.drop(one.name, bot.name)), does: 'drop', icon: 'trash', small: true })),
          ...(found ?? []).map((one) => {
            const isGroup = one.kind === 'group', who = inFull(one, among)
            return rowOf(one, { label: words((say) => say.letIn), does: 'let', sure: { title: words((say) => (isGroup ? say.askGroupIn(who, bot.name) : say.askIn(who, bot.name))), text: words((say) => (isGroup ? say.askGroupInNote(bot.name) : say.askInNote(one.name))), label: words((say) => say.letIn) } })
          })
        ],
        presses: [{ label: words((say) => (found ? say.again : app.hasGroups ? say.lookGroups : say.look)), does: 'who', on: id, icon: found ? 'refresh' : 'plus' }]
      }
    }
    function pressesOf(bot: Bot, { id, name, stands, presses = [] }: Link, others: readonly string[]): Press[] {
      const join = (label: Said, more: Partial<Press> = {}): Press => ({ label, does: 'join', on: id, ...more })
      // Where nothing can be done with one of them, none is said to be taken off either.
      if (stands === 'unstarted') return [{ label: words((say) => say.check), does: 'look', on: id, icon: 'refresh' }]
      if (stands === 'unread') return [join(words((say) => say.anew), { icon: 'key', ...(others.length && { sure: { title: words((say) => say.askAnew(bot.name)), text: words((say) => say.anewNote(others)), label: words((say) => say.anew), grave: true } }) })]
      return [
        ...presses, ...(['refused', 'gone', 'elsewhere'].includes(stands) ? [join(words((say) => say.newKey), { icon: 'key' })] : stands === 'unclaimed' ? [join(words((say) => say.finish))] : []),
        { label: words((say) => say.off(name)), does: 'off', on: id, icon: 'trash', small: true, sure: { title: words((say) => say.askOff(name)), text: words((say) => say.offNote), label: words((say) => say.take), grave: true } }
      ]
    }
    function rowsOf(bot: Bot): Row[] {
      const its = links.filter((link) => link.bot.id === bot.id), rests: Partial<Row> = bot.paused ? { help: words((say) => say.rests(bot.name)), isWrong: true } : {}, wakes: Press[] = bot.paused ? [{ label: words((say) => say.wake), does: 'wake', on: bot.id }] : []
      const another = (label: Said): Press => ({ label, does: 'join', on: bot.id, off: !!bot.paused })
      if (!its.length) return [{ id: bot.id, companion: bot.id, name: bot.name, detail: words((say) => say.none), ...rests, presses: [...wakes, another(words((say) => say.join))] }]
      return its.map((link, nth): Row => {
        const { id, name, stands, owner } = link, isShut = stands === 'unread' || stands === 'unstarted', hasFailed = failed?.on === id, others = [...new Set(links.filter((one) => one.id !== id).map((one) => one.bot.name))]
        const isWrong = stands !== 'on' && stands !== 'joining', help = hasFailed ? failed!.text : link.help ?? (stands === 'unread' ? words((say) => say.unread(others)) : isWrong || link.isTrying ? words((say) => say.help[stands]!) : undefined)
        return {
          id, companion: bot.id, name: bot.name, isWrong: isWrong || hasFailed, detail: words((say) => [name, say.stands[stands], stands === 'on' && owner && say.knows(owner)].filter(Boolean).join(' · ')), ...(help && { help }), ...(!hasFailed && rests),
          presses: [...wakes, ...pressesOf(bot, link, others), ...(nth === its.length - 1 && !isShut && its.length < app.most ? [another(words((say) => say.more))] : [])],
          ...(link.isKnown && !isShut && { below: belowOf(bot, link) })
        }
      })
    }
    function show(): void {
      const on = links.filter(({ stands }) => stands === 'on').length, isOnRow = links.some(({ id }) => id === failed?.on), below: Part[] = bots.length ? [{ is: 'runs', text: runs }] : [{ is: 'text', text: words((say) => say.nobodyYet), tone: 'quiet' }, { is: 'press', press: { label: words((say) => say.toCompanions), goes: 'companions' } }]
      host.show({
        short: words((say) => (on ? say.on(on) : say.none)), below: [...(failed && !isOnRow ? [{ is: 'text', text: failed.text, tone: 'danger' } satisfies Part] : []), ...below],
        broken: bots.filter((bot) => links.some((link) => link.bot.id === bot.id && BROKEN.includes(link.stands))).map((bot) => words((say, its) => say.lost(bot.name, its(manifest.name)))),
        rows: bots.flatMap(rowsOf),
        reaches: links.filter(({ isKnown }) => isKnown).map(({ bot }) => bot.id), ...(links.length && { ends: words((say) => say.ends) }),
        sheet: at && { ...at.steps.see(), companion: at.bot.id, title: words((say, its) => say.title(its(manifest.name), at!.bot.name)) }
      } satisfies Standing)
    }
    async function read(): Promise<void> {
      if (isOver) return
      bots = (await host.ask<{ bots: Bot[] }>('bots.list')).bots
      links = await app.read(bots, host.ask)
      show()
    }
    /** One after the other, so that what is shown in the end is what was read last. */
    let looking = Promise.resolve()
    const look = () => (looking = looking.catch(() => {}).then(read))

    function leave(): void {
      clearTimeout(later)
      at?.steps.leave?.()
      at = undefined
    }
    function begin(bot: Bot, link: Link | undefined): void {
      leave()
      const before = new Set(links.map(({ id }) => id))
      async function came(id: string): Promise<void> {
        if (at !== mine && !link && !before.has(id)) await app.takeOff(host.ask, { id, bot }).catch((error) => console.error(`${manifest.id} could not take back what came after the person had left`, error))
        await look()
      }
      const mine = { bot, steps: app.begin({ ask: host.ask, again: () => { if (at === mine) show() }, anew: look, came }, bot, link) }
      at = mine
      const again = (wait: number) => { later = setTimeout(async () => { const next = await held(Promise.resolve(mine.steps.look?.())).catch(() => {}); if (at === mine) again(next ?? EVERY) }, wait) }
      again(0)
      show()
    }

    const change = (bot: Bot, updates: object) => host.ask('bots.update', { botId: bot.id, updates })
    const keyOf = ({ id, workspaceId }: PhoneGuest) => ({ id, source, ...(workspaceId !== undefined && { workspaceId }) })
    /** What is pressed beside one of them, where that is something to do. Of those who are let in only the one it is about is changed: another plugin may be at the
     *  same list. */
    function workOf(does: string, on: string): (() => Promise<unknown>) | undefined {
      const link = links.find(({ id }) => id === on), bot = bots.find(({ id }) => id === on || on.startsWith(`${id}/`))
      if (does === 'look') return async () => {}
      if (link && does === 'off') return () => app.takeOff(host.ask, link)
      if (link && does === 'who') return async () => void seen.set(link.id, await app.others(host.ask, link))
      if (link) return () => app.press(host.ask, does, link)
      if (!bot) return undefined
      if (does === 'wake') return () => change(bot, { paused: false })
      const guest = on.slice(bot.id.length + 1), known = guestsOf(bot).find((one) => inIt(one) === guest)
      if (does === 'drop' && known) return () => change(bot, { removeMembers: [keyOf(known)] })
      const all = [...seen.values()].find((all) => all.some((one) => inIt(one) === guest)), { handle, ...one } = all?.find((one) => inIt(one) === guest) ?? {}
      if (does !== 'let' || !all || !('id' in one)) return undefined
      // Of two with one name each is kept with what tells them apart.
      return () => change(bot, { addMembers: [{ ...one, name: isShared(one, all) ? inFull({ ...one, handle }, all) : one.name }] })
    }
    async function pressed(does: string, on = '', written: Readonly<Record<string, string>>): Promise<void> {
      failed = undefined
      if (does === 'join') {
        const link = links.find(({ id }) => id === on), bot = link?.bot ?? bots.find(({ id }) => id === on)
        return bot && begin(bot, link)
      }
      if (does === 'leave') leave()
      else {
        const work = workOf(does, on)
        if (!work) {
          await at?.steps.hear(does, written)
          return show()
        }
        await work().catch((error: Error) => {
          console.error(`${manifest.id} could not ${does}`, error)
          failed = { on, text: words((say) => (does === 'off' ? say.kept : error.message.includes('bot_members_full') ? say.full : say.failed)) }
        })
      }
      await look()
    }

    /** All that was set up goes. Where nothing can be done with one of them alone the companions only forget them: what is kept of all goes with the plugin. */
    async function takeAll(): Promise<void> {
      // What is still on its way would write itself back once all of this is gone.
      leave()
      await Promise.all(under)
      await look()
      let isShut = false as boolean
      for (const link of links) await app.takeOff(host.ask, link).catch((error: Error) => { if (!SHUT[error.message]) throw error; isShut = true })
      for (const bot of bots) {
        const guests = guestsOf(bot), forgets = isShut && links.some((link) => link.bot.id === bot.id)
        // Orca lets go of those who were let in where one is taken off, and of nobody who was let in before.
        if (guests.length || forgets) await change(bot, { ...(guests.length && { removeMembers: guests.map(keyOf) }), ...(forgets && app.none) })
      }
    }

    void look().catch((error) => { if (!isOver) console.error(`how ${manifest.id} stands could not be read`, error) })
    return async (event: Event) => {
      if (event.is === 'pressed') return held(pressed(event.does, event.on, event.with))
      if (event.is === 'changed') return look()
      // With one companion there is nothing to choose, and the steps begin at once.
      if (event.is === 'opened') { await look(); const [only, ...more] = bots; if (only && !more.length && !only.paused && !links.length) begin(only, undefined) }
      // Orca puts it where the person was last, whichever of these that is, and keeps it until it got there.
      if (event.is === 'said' && event.said.reached === undefined && links.some(({ bot, isKnown }) => isKnown && bot.id === event.said.from)) return (await host.ask<{ source: string }>('connector.postOwner', { botId: event.said.from, postId: event.said.id, text: event.said.text })).source
      if (event.is === 'closed') await takeAll().catch(async (error) => { await look().catch(() => {}); throw error })
      if (event.is === 'ends') { isOver = true; leave() }
    }
  }
  return { manifest: { ...manifest, asks: ['bots.list', 'bots.update', 'connector.postOwner', ...(manifest.asks ?? [])], hears: ['ask'], chats: [source], tells: TELLS }, start }
}
