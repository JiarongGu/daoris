// Telegram. A companion is connected with the key that BotFather gives for a bot of the person's own, and whoever sends the words that are shown here to that bot
// first is the person. Orca can also have such a bot made with one tap, but for that one signs in to its cloud, and the key goes by there.
import type { TelegramStands } from '@daoris/refs/orca'
import { BOT_MAX_CONNECTOR_WORKSPACES as most, foundAsMember, isValidTelegramBotToken, telegramPeopleFound } from '@daoris/refs/orca-tools'
import { answer, chat, stateOf, there, type App, type Ask, type Bot, type Link, type Stands } from './chat.ts'
import { both, type Part } from './index.ts'

const words = both({
  'zh-CN': {
    does: '出了门，在 Telegram 里跟伙伴说话，和在这里是同一位：说过的都记得，要你点头的两边都能点。', wants: '手机上有 Telegram。照着做，两三分钟。这台电脑直接连过去，不经过别人的服务器。', runs: '电脑开着、道衍没退，在 Telegram 里才找得到它。电脑睡着时收不到，醒来会补着看：单独跟它说的补一天以内的，群里说的只补半小时以内的。',
    father: '在 Telegram 里打开 BotFather。它是 Telegram 自己的，名字旁边有蓝色的勾，专管给人开这样的账号。', openFather: '打开 BotFather', newBot: '给它发这一句，意思是要一个新的：', names: (name: string) => `它先问叫什么，回“${name}”就行。再问用户名：要用英文字母，以 bot 结尾，不能和别人重。可以用这个：`, newKey: (name: string) => `给它发这一句，再选 ${name}。它作废旧的，给一把新的。单子里已经没有它了，就发 /newbot 重新做一个：`,
    key: '它会回一长段话，中间有一行像 123456789:AAF… 的，那就是钥匙。整行复制，贴到这里：', keyLabel: 'BotFather 给的钥匙', keyNote: '有这把钥匙就能冒充它说话，别发给别人。它只存在这台电脑上，和账号的登录放在一处。', join: '接上', proxy: '去填代理',
    claim: (name: string) => `最后一步，让它认出你。打开 ${name}，点“开始”，再把这一句发给它：`, claimNote: '谁先发对这一句，它就当谁是你，别给别人看。在那之前它谁也不理。', waits: '等你发过来…', to: (name: string) => `去 ${name}`, retry: '重连', check: '再看看',
    shut: (name: string) => `在群里喊 ${name}，它听不到：Telegram 的“群组隐私”还开着。私下说话不受影响。在 BotFather 里发 /setprivacy，选它，再选 Disable，把它移出群再拉回来。`,
    troubles: { shape: '这不像一把钥匙。钥匙是一串数字、一个冒号，后面跟着一长串字母。', unauthorized: 'Telegram 不认这把钥匙。回 BotFather 那里再复制一次。', conflict: '这把钥匙正在别处用着。先在那边停下，或者在 BotFather 那里发 /newbot 另做一个。', telegram_link_limit: '它在 Telegram 上的已经太多了，先拿掉一个。' } as Record<string, string>, unreached: '没有连上 Telegram。有的地方要经过代理才连得上，要 http 的，socks 的不行。填好再试一次。'
  },
  en: {
    does: 'Away from here, speak to your companions in Telegram. They are the same ones as here: they know what was said, and what waits for you can be answered on either side.', wants: 'Telegram on your phone, and two or three minutes to go through the steps. This computer connects to it directly, and nobody else\'s server is between.', runs: 'They are found in Telegram while this computer is on and Daoris is not quit. Asleep, it hears nothing. When it wakes it catches up with what was said to them alone within a day, and in a group within half an hour.',
    father: 'Open BotFather in Telegram. It is Telegram\'s own, with a blue tick beside its name, and gives out accounts such as the one you need.', openFather: 'Open BotFather', newBot: 'Send it this, to ask for a new one:', names: (name) => `It asks for a name first: “${name}” will do. Then for a username, which has plain letters, ends in bot and belongs to nobody else. You can use this:`, newKey: (name) => `Send it this and choose ${name}. It ends the old key and gives you a new one. Where ${name} is not listed any more, /newbot makes another:`,
    key: 'It answers with a long message. One line in it looks like 123456789:AAF… and that is the key. Copy the whole line and paste it here:', keyLabel: 'The key BotFather gave you', keyNote: 'Whoever has this key can speak as them, so give it to nobody. It is kept on this computer alone, where the sign-ins of your accounts are.', join: 'Connect', proxy: 'Set a proxy',
    claim: (name) => `One last thing, so that it knows you. Open ${name}, press Start, and send it this:`, claimNote: 'It takes whoever sends these words first for you, so show them to nobody. Until then it answers nobody.', waits: 'Waiting for your message…', to: (name) => `To ${name}`, retry: 'Try again', check: 'Look again',
    shut: (name) => `Called in a group, ${name} hears nothing: Telegram's group privacy is still on. Speaking alone works. Send /setprivacy to BotFather, choose it, then Disable, and take it out of the group and back in.`,
    troubles: { shape: 'This does not look like a key. A key is a number, a colon and a long run of letters.', unauthorized: 'Telegram does not take this key. Copy it from BotFather once more.', conflict: 'This key is used somewhere else just now. Stop it there, or make another with /newbot.', telegram_link_limit: 'They have too many in Telegram already. Take one off first.' }, unreached: 'Telegram could not be reached. In some places that takes a proxy, an http one and no socks. Set one, then try again.'
  }
})
const name = 'Telegram', FATHER = 'https://t.me/BotFather', runs = words((say) => say.runs)
/** What can be wrong with a key. Anything else is that Telegram was not reached. */
const TROUBLES = ['shape', 'unauthorized', 'conflict', 'telegram_link_limit']
const STANDS: Record<TelegramStands['pollState'], Stands> = { connecting: 'joining', connected: 'on', reconnecting: 'joining', disconnected: 'lost', conflict: 'elsewhere', auth_error: 'refused', failed: 'lost' }
const asks = <T>(ask: Ask, what: string, params?: object): Promise<T> => answer(ask(`bots.telegram.${what}`, params))
/** Telegram takes only plain letters, wants `bot` at the end, and has most of the short names taken, that of the one before this too. */
const handleFor = ({ id, name, telegramBots = [] }: Bot) => `${name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'my'}_${id.replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase()}${telegramBots.length ? telegramBots.length + 1 : ''}_bot`

type Claim = { status: 'pending' | 'claimed'; bot: TelegramStands; code?: string }
const app: App = {
  source: 'telegram', none: { telegramBots: [] }, most,
  async read(bots, ask) {
    if (!bots.some(({ telegramBots }) => telegramBots?.length)) return []
    const all = await stateOf(asks<{ bots: TelegramStands[] }>(ask, 'state'))
    return bots.flatMap((bot) => (bot.telegramBots ?? []).map(({ telegramBotId: id, botUsername, ownerTelegramUserId, ownerName, ownerUsername }): Link => {
      const now = typeof all === 'string' ? undefined : all.bots.find((one) => one.telegramBotId === id), its = `@${botUsername.replace(/^@+/, '')}`, polls = now ? STANDS[now.pollState] : typeof all === 'string' ? all : 'gone', stands = polls === 'on' && !now!.ownerTelegramUserId ? 'unclaimed' : polls, isShut = stands === 'on' && now?.canReadAllGroupMessages === false
      return {
        id, bot, name: its, stands, owner: ownerUsername ? `@${ownerUsername}` : ownerName, isKnown: !!ownerTelegramUserId, isTrying: now?.pollState === 'reconnecting', ...(isShut && { help: words((say) => say.shut(its)) }),
        // It stays away once somebody else has its key, and a new one leaves that one out.
        presses: stands === 'lost' || stands === 'elsewhere' ? [{ label: words((say) => say.retry), does: 'retry', on: id, icon: 'refresh' }] : isShut ? [{ label: words((say) => say.check), does: 'privacy', on: id, icon: 'refresh' }] : []
      }
    }))
  },
  begin({ ask, again, anew, came }, bot, link) {
    // One that was connected and does not know the person yet goes on where that was left.
    let left = link?.stands === 'unclaimed' ? link.id : undefined, claim: Claim | undefined, error: string | undefined
    return {
      see() {
        const its = claim && `@${claim.bot.botUsername}`, opens = claim && `https://t.me/${claim.bot.botUsername}`
        if (claim?.status === 'claimed') return there({ bot, app: name, name: its!, opens: opens!, runs })
        if (claim) return { id: 'claim', parts: [{ is: 'text', text: words((say) => say.claim(its!)) }, { is: 'copy', text: claim.code! }, { is: 'text', text: words((say) => say.claimNote), tone: 'quiet' }, { is: 'waits', text: words((say) => say.waits) }], presses: [{ label: words((say) => say.to(its!)), opens: opens!, icon: 'external' }] }
        if (left) return { id: 'left', parts: [{ is: 'waits', text: words((say) => say.waits) }], presses: [] }
        const isUnreached = error !== undefined && !TROUBLES.includes(error)
        const steps: Part[][] = [
          [{ is: 'text', text: words((say) => say.father) }, { is: 'press', press: { label: words((say) => say.openFather), opens: FATHER, icon: 'external' } }],
          ...(link ? [[{ is: 'text', text: words((say) => say.newKey(link.name)) }, { is: 'copy', text: '/revoke' }] satisfies Part[]] : [[{ is: 'text', text: words((say) => say.newBot) }, { is: 'copy', text: '/newbot' }], [{ is: 'text', text: words((say) => say.names(bot.name)) }, { is: 'copy', text: handleFor(bot) }]] satisfies Part[][]),
          [{ is: 'text', text: words((say) => say.key) }, { is: 'field', id: 'key', label: words((say) => say.keyLabel), hint: '123456789:AAF…', secret: true }]
        ]
        return {
          id: 'key', presses: [{ label: words((say) => say.join), does: 'next', main: true }],
          parts: [{ is: 'steps', steps }, ...(error === undefined ? [] : [{ is: 'text', text: words((say) => (isUnreached ? say.unreached : say.troubles[error!]!)), tone: 'danger' } satisfies Part, ...(isUnreached ? [{ is: 'press', press: { label: words((say) => say.proxy), goes: 'proxy' } } satisfies Part] : [])]), { is: 'text', text: words((say) => say.keyNote), tone: 'quiet' }]
        }
      },
      async hear(does, { key = '' }) {
        if (does !== 'next') return
        error = isValidTelegramBotToken(key.trim()) ? undefined : 'shape'
        if (error) return
        try {
          claim = await asks<Claim>(ask, 'connectToken', { botId: bot.id, token: key.trim(), ...(link && { replaceTelegramBotId: link.id }) })
        } catch (why) {
          return void (error = (why as Error).message)
        }
        await came(claim.bot.telegramBotId)
      },
      async look() {
        const id = claim?.bot.telegramBotId ?? left, code = claim?.code
        if (id === undefined || claim?.status === 'claimed') return
        try {
          claim = await asks<Claim>(ask, 'claimState', { telegramBotId: id })
        } catch (why) {
          // Where it was taken off meanwhile its words are good for nothing any more. Anything else is only that nobody could say this time.
          if ((why as Error).message !== 'not_connected') return
          left = claim = undefined
          return again()
        }
        if (claim.status === 'claimed') await anew()
        // It wants other words after an hour.
        else if (claim.code !== code) again()
      }
    }
  },
  takeOff: (ask, { id, bot }) => asks(ask, 'disconnect', { botId: bot.id, telegramBotId: id }),
  press: (ask, does, { id }) => asks(ask, does === 'retry' ? 'retry' : 'checkPrivacy', { telegramBotId: id }),
  others: async (ask, { id }) => telegramPeopleFound(await asks(ask, 'people', { telegramBotId: id, query: '' })).members.map((one) => ({ ...foundAsMember(one, { source: 'telegram', workspaceId: id }), handle: one.handle }))
}
export const telegram = chat({ id: 'telegram', name, does: words((say) => say.does), wants: words((say) => say.wants), icon: 'send', wakes: ['telegram'], asks: ['bots.telegram.*'] }, app, runs)
