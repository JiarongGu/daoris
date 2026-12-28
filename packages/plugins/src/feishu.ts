// Feishu, and Lark outside of China. Feishu makes the application itself once a code is scanned. Lark does not do that yet, and there, or where the person wants
// it so, they make one in the developer console: the key first, and what is left to be set there comes after it was taken.
import type { LarkRegion, LarkStands } from '@daoris/refs/orca'
import { BOT_MAX_CONNECTOR_WORKSPACES as most, foundAsMember, LARK_CALLBACKS, LARK_TENANT_EVENTS, larkEndpoints, larkPeopleFound, larkPermissionsImportJson } from '@daoris/refs/orca-tools'
import { answer, chat, stateOf, there, type App, type Ask, type Bot, type Link, type Stands, type Steps, type Way } from './chat.ts'
import { apart, both, type Part, type Press } from './index.ts'

const words = both({
  'zh-CN': {
    does: '出了门，在飞书里跟伙伴说话，和在这里是同一位：说过的都记得，要你点头的两边都能点。', wants: '手机上有飞书，扫一下码就好。国际版 Lark 也行，要多做几步。这台电脑直接连过去，不经过别人的服务器。', runs: '电脑开着、道衍没退，在飞书里才找得到它。电脑睡着时收不到，醒来会补着看。',
    title: '飞书', which: '用哪一个', feishu: '飞书', abroad: 'Lark（国际版）', abroadNote: '国际版还不能扫码，要自己建一个应用，照着下面做，大约十分钟。', scan: (name: string) => `打开手机上的飞书，扫一扫，照它说的点同意。飞书会建好一个应用，名字就叫${name}，不用再填什么。`, code: '接上飞书的二维码', waits: '等你扫码…', anew: '换一个新的码', own: '用自己建的应用', browser: '在浏览器里打开',
    make: (name: string) => `打开开发者后台，点“创建企业自建应用”，名字写${name}。`, console: '打开开发者后台', allow: '在“添加应用能力”里加上“机器人”。再到“权限管理”，点“批量导入”，把这一段贴进去：', permissions: '它要的那些权限', keys: '在“凭证与基础信息”里，把 App ID 和 App Secret 抄到这里：', newSecret: '打开这个应用的“凭证与基础信息”，把新的 App Secret 抄过来。', join: '接上', waitsWords: '等你发过来…',
    rest: '钥匙对了。还要在开发者后台做完这几步：', events: '“事件与回调”里的“事件配置”：订阅方式选“使用长连接接收事件”，保存。', addEvent: '点“添加事件”，加上：', callbacks: '“回调配置”：也选“使用长连接接收回调”，保存，再加上：', release: '“版本管理与发布”：创建一个版本，发布。', claim: (name: string) => `在手机上找到${apart(name)}，把这一句发给它，它就认出你：`, tryIt: (name: string) => `在手机上找到${apart(name)}，随便发一句话。它收到，这里就好了。`, later: '那一句换过太多次了，现在给不出新的。过一会儿它会出现在这里。',
    admin: '应用建好了，还要公司里管飞书的人批准。把这个链接发给他，批准以后就能用：', check: '再看看', proxy: '去填代理',
    troubles: { expired: '这个码过期了。', denied: '手机上没有同意。想好了再扫一次。', network_error: '没有连上飞书，看看网络。要经过代理的，得是 http 的，socks 的不行。', invalid_credentials: 'App ID 或 App Secret 不对，再抄一次。', app_already_linked: '这个应用已经给了另一位伙伴，换一个。', platform_policy: '你们公司不让自己建这样的应用，要问管飞书的人。', bot_feature_disabled: '这个应用还没有加上“机器人”。加上再试。', app_id_mismatch: '这不是原来那个应用。要换应用，先拿掉再接。' } as Record<string, string>, other: '飞书没有答应，过一会儿再试。'
  },
  en: {
    does: 'Away from here, speak to your companions in Feishu. They are the same ones as here: they know what was said, and what waits for you can be answered on either side.', wants: 'Feishu on your phone, to scan a code with. Lark works as well, with a few steps more. This computer connects to it directly, and nobody else\'s server is between.', runs: 'They are found in Feishu while this computer is on and Daoris is not quit. Asleep, it hears nothing, and catches up when it wakes.',
    title: 'Feishu / Lark', which: 'Which one', feishu: 'Feishu', abroad: 'Lark (international)', abroadNote: 'It cannot be connected by a code yet. You make an application yourself, step by step, which takes about ten minutes.', scan: (name) => `Open Feishu on your phone, scan this and agree to what it says. Feishu makes an application called ${name}, and there is nothing else to fill in.`, code: 'Code to connect Feishu', waits: 'Waiting for you to scan…', anew: 'A new code', own: 'Use an application of my own', browser: 'Open in the browser',
    make: (name) => `Open the developer console, press “Create Custom App”, and call it ${name}.`, console: 'Developer console', allow: 'In “Add Features” add “Bot”. Then in “Permissions & Scopes” choose the batch import, and paste this:', permissions: 'What it has to be allowed', keys: 'From “Credentials & Basic Info”, copy the App ID and the App Secret here:', newSecret: 'Open “Credentials & Basic Info” of this application, and copy its new App Secret.', join: 'Connect', waitsWords: 'Waiting for your message…',
    rest: 'The key is right. These are left to be done in the developer console:', events: '“Events & Callbacks”, “Event configuration”: choose to receive events through a persistent connection, and save.', addEvent: 'Press “Add Events” and add:', callbacks: '“Callback configuration”: choose the persistent connection too, save, and add:', release: '“Version Management & Release”: create a version and publish it.', claim: (name) => `Find ${name} on your phone and send it this, so that it knows you:`, tryIt: (name) => `Find ${name} on your phone and send it anything. Once it has heard you, this is done.`, later: 'There were too many of these words in a short time, and there are no new ones now. They will be here in a while.',
    admin: 'The application is made, and whoever runs Feishu in your organisation has to let it in. Send them this link:', check: 'Look again', proxy: 'Set a proxy',
    troubles: { expired: 'This code has expired.', denied: 'It was not agreed to on the phone. Scan again once you want to.', network_error: 'Feishu could not be reached. See whether this computer is online. A proxy has to be an http one, and no socks.', invalid_credentials: 'The App ID or the App Secret is wrong. Copy them once more.', app_already_linked: 'Another companion has this application. Use another one.', platform_policy: 'Your organisation does not let you make such an application. Ask whoever runs Feishu there.', bot_feature_disabled: 'This application has no “Bot” yet. Add that and try again.', app_id_mismatch: 'This is not the application it was. To use another, take this off first.' }, other: 'Feishu did not agree. Try again in a while.'
  }
})
const runs = words((say) => say.runs), name = words((say) => say.feishu)
const asks = <T>(ask: Ask, what: string, params?: object): Promise<T> => answer(ask(`bots.lark.${what}`, params))
const standsOf = ({ wsState, wsFailureReason, ownerOpenId, appEnabled, canSendReplies }: LarkStands): Stands =>
  wsState === 'failed' && wsFailureReason !== 'other' && wsFailureReason ? 'refused' : wsState === 'disconnected' ? 'gone' : wsState !== 'connected' ? 'joining' : !ownerOpenId ? 'unclaimed' : appEnabled === false ? 'admin' : canSendReplies === false ? 'mute' : 'on'
const adminPage = (region: LarkRegion, id: string) => `${region === 'lark' ? 'https://www.larksuite.com' : 'https://feishu.cn'}/admin/app/${encodeURIComponent(id)}`
const trouble = (error: string): Part[] => [{ is: 'text', text: words((say) => say.troubles[error] ?? say.other), tone: error === 'expired' ? 'warning' : 'danger' }, ...(error === 'network_error' ? [{ is: 'press', press: { label: words((say) => say.proxy), goes: 'proxy' } } satisfies Part] : [])]

type Scan = { sessionId: string; verificationUriComplete: string; intervalSec: number }
type Scanned = { status: 'pending' | 'domain_switched'; nextIntervalSec: number } | { status: 'connected' | 'pending_admin' | 'pending_enable'; app: LarkStands } | { status: 'expired' | 'denied' } | { status: 'error'; error: string }

function begin({ ask, again, anew, came }: Way, bot: Bot, link: Link | undefined): Steps {
  let region: LarkRegion = bot.larkApps?.find(({ appId }) => appId === link?.id)?.region ?? 'feishu', isOwn = !!link, isOver = false
  /** One that was connected and does not know the person yet goes on where that was left. */
  let left = link?.stands === 'unclaimed' ? link.id : undefined
  /** `made` is there and has not heard the person yet. With one that was scanned nothing else is left to be done. */
  let scan: Scan | undefined, made: { app: LarkStands; since: number; isScanned?: boolean } | undefined, done: LarkStands | undefined, error: string | undefined
  const drop = () => { if (scan) void asks(ask, 'cancelQr', { sessionId: scan.sessionId }).catch(() => {}); scan = undefined }
  /** A code of Feishu's, which is good for some minutes. */
  async function code(): Promise<void> {
    drop()
    error = undefined
    try {
      const one = await asks<Scan>(ask, 'startQr', { botId: bot.id, region: 'feishu' })
      scan = one
      // The person went on without it meanwhile.
      if (isOver || isOwn) drop()
    } catch {
      error = 'network_error'
    }
    again()
  }
  if (!isOwn) void code()

  function steps(): { parts: Part[]; presses: Press[] } {
    const { consoleUrl } = larkEndpoints(region), opens = (url: string): Press => ({ label: words((say) => say.console), opens: url, icon: 'external' })
    if (made) {
      const { app: { appId, botName = bot.name, ownerOpenId, pairingCode }, isScanned } = made, waits: Part = { is: 'waits', text: words((say) => say.waitsWords) }
      const last: Part[] = ownerOpenId ? [{ is: 'text', text: words((say) => say.tryIt(botName)) }] : pairingCode ? [{ is: 'text', text: words((say) => say.claim(botName)) }, { is: 'copy', text: `pair ${pairingCode}` }] : [{ is: 'text', text: words((say) => say.later) }]
      if (isScanned) return { parts: [...last, waits], presses: [] }
      return {
        parts: [{ is: 'text', text: words((say) => say.rest) }, { is: 'steps', steps: [
          [{ is: 'text', text: words((say) => say.events) }], [{ is: 'text', text: words((say) => say.addEvent) }, { is: 'copy', text: LARK_TENANT_EVENTS[0]! }], [{ is: 'text', text: words((say) => say.callbacks) }, { is: 'copy', text: LARK_CALLBACKS[0]! }], [{ is: 'text', text: words((say) => say.release) }], last
        ] }, waits],
        presses: [opens(`${consoleUrl}/${appId}`)]
      }
    }
    if (left) return { parts: [{ is: 'waits', text: words((say) => say.waitsWords) }], presses: [] }
    if (isOwn) return {
      parts: [{ is: 'steps', steps: [
        [{ is: 'text', text: words((say) => (link ? say.newSecret : say.make(bot.name))) }, { is: 'press', press: opens(link ? `${consoleUrl}/${link.id}` : consoleUrl) }],
        ...(link ? [] : [[{ is: 'text', text: words((say) => say.allow) }, { is: 'copy', text: larkPermissionsImportJson(), shown: words((say) => say.permissions) }] satisfies Part[]]),
        [{ is: 'text', text: words((say) => say.keys) }, { is: 'field', id: 'id', label: 'App ID', hint: 'cli_…', ...(link && { value: link.id, fixed: true }) }, { is: 'field', id: 'secret', label: 'App Secret', hint: 'App Secret', secret: true }]
      ] }, ...(error === undefined ? [] : trouble(error))],
      presses: [{ label: words((say) => say.join), does: 'next', main: true }]
    }
    return {
      parts: [{ is: 'text', text: words((say) => say.scan(bot.name)) }, ...(error !== undefined ? trouble(error) : [...(scan ? [{ is: 'code', url: scan.verificationUriComplete, label: words((say) => say.code) } satisfies Part] : []), { is: 'waits', text: words((say) => say.waits) } satisfies Part])],
      presses: [{ label: words((say) => say.own), does: 'own' }, ...(error !== undefined ? [{ label: words((say) => say.anew), does: 'anew', main: true, icon: 'refresh' }] : scan ? [{ label: words((say) => say.browser), opens: scan.verificationUriComplete, icon: 'external' }] : [])]
    }
  }
  return {
    see() {
      if (done) {
        const its = there({ bot, app: done.region === 'lark' ? 'Lark' : name, name: done.botName ?? bot.name, opens: done.region === 'lark' ? 'https://www.larksuite.com/messenger/' : 'https://www.feishu.cn/messenger/', runs })
        return done.appEnabled === false || done.groupMsgStatus === 'pending_admin' ? { ...its, parts: [{ is: 'text', text: words((say) => say.admin) }, { is: 'copy', text: adminPage(done.region, done.appId) }, ...its.parts] } : its
      }
      const { parts, presses } = steps(), isAbroad = region === 'lark'
      return {
        id: `${region}/${made ? 'rest' : left ? 'left' : isOwn ? 'own' : 'scan'}`, presses,
        parts: [...(link || made ? [] : [{ is: 'choice', id: 'region', label: words((say) => say.which), value: region, options: [{ value: 'feishu', label: name }, { value: 'lark', label: words((say) => say.abroad) }] } satisfies Part]), ...(isAbroad && !link && !made ? [{ is: 'text', text: words((say) => say.abroadNote), tone: 'quiet' } satisfies Part] : []), ...parts]
      }
    },
    async hear(does, { id = '', secret = '', region: chosen }) {
      if (does === 'chose' && (chosen === 'feishu' || chosen === 'lark')) {
        region = chosen
        isOwn = region === 'lark'
        error = undefined
        if (isOwn) drop()
        else void code()
      }
      if (does === 'own') { isOwn = true; error = undefined; drop() }
      if (does === 'anew') void code()
      if (does !== 'next') return
      error = undefined
      let told: { status: string; app: LarkStands; error?: string }
      try {
        told = await asks(ask, 'connectManual', { botId: bot.id, region, appId: id.trim(), appSecret: secret.trim(), ...(link && { replaceAppId: link.id }) })
      } catch (why) {
        return void (error = (why as Error).message)
      }
      if (told.status === 'auth_error') return void (error = told.error ?? 'other')
      // Where only its secret is another one all else is set there already.
      if (link && told.app.ownerOpenId) done = told.app
      else made = { app: told.app, since: Date.now() }
      await came(told.app.appId)
    },
    async look() {
      const appId = made?.app.appId ?? left
      if (done) return
      if (appId !== undefined) {
        const now = (await asks<{ apps: LarkStands[] }>(ask, 'state')).apps.find((one) => one.appId === appId), was = made?.app
        // It was taken off meanwhile, and its words are good for nothing any more.
        if (!now) { made = left = undefined; isOwn = true; return again() }
        // Where Feishu itself said who the person is, nobody can say that all of it was set until it has heard something.
        if (was?.ownerOpenId ? (now.lastInboundMessageAt ?? 0) >= made!.since : now.ownerOpenId) { done = now; return anew() }
        if (now.pairingCode !== was?.pairingCode || now.botName !== was?.botName || !made) { made = { since: Date.now(), ...made, app: now }; again() }
        return
      }
      if (!scan || isOwn) return
      const now = await asks<Scanned>(ask, 'pollQr', { sessionId: scan.sessionId })
      if ('app' in now) {
        scan = undefined
        if (now.app.ownerOpenId) done = now.app
        else made = { app: now.app, since: Date.now(), isScanned: true }
        return came(now.app.appId)
      }
      if ('nextIntervalSec' in now) return now.nextIntervalSec * 1000
      error = now.status === 'error' ? now.error : now.status
      scan = undefined
      again()
    },
    leave() { isOver = true; drop() }
  }
}

const app: App = {
  source: 'lark', none: { larkApps: [] }, most, hasGroups: true,
  async read(bots, ask) {
    if (!bots.some(({ larkApps }) => larkApps?.length)) return []
    const all = await stateOf(asks<{ apps: LarkStands[] }>(ask, 'state'))
    return bots.flatMap((bot) => (bot.larkApps ?? []).map(({ appId: id, region, botName, ownerName, tenantName, ownerOpenId }): Link => {
      const now = typeof all === 'string' ? undefined : all.apps.find((one) => one.appId === id), stands = now ? standsOf(now) : typeof all === 'string' ? all : 'gone'
      return { id, bot, name: now?.botName ?? botName ?? bot.name, stands, owner: ownerName ?? tenantName, isKnown: !!ownerOpenId, isTrying: now?.wsState === 'reconnecting' || (now?.wsState === 'failed' && stands === 'joining'), presses: stands === 'admin' || stands === 'mute' ? [{ label: words((say) => say.console), opens: adminPage(region, id), icon: 'external' }, { label: words((say) => say.check), does: 'check', on: id, icon: 'refresh' }] : [] }
    }))
  },
  begin,
  takeOff: (ask, { id, bot }) => asks(ask, 'disconnect', { botId: bot.id, appId: id }),
  press: (ask, _, { id }) => asks(ask, 'checkApproval', { appId: id }),
  async others(ask, { id, bot }) {
    // Orca tells of the person as well, who can speak to it anyhow, and of other applications.
    const me = bot.larkApps?.find(({ appId }) => appId === id)?.ownerOpenId
    return larkPeopleFound(await asks(ask, 'people', { appId: id, query: '' })).members.flatMap((one) => (one.app || one.id === me ? [] : foundAsMember(one, { source: 'lark', workspaceId: id })))
  }
}
export const feishu = chat({ id: 'feishu', name: words((say) => say.title), does: words((say) => say.does), wants: words((say) => say.wants), icon: 'chat', wakes: ['lark'], asks: ['bots.lark.*'] }, app, runs)
