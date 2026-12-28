// A companion on the person's phone: they are the same one there, know whose words are whose, and are told of what is decided on either side.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import type { Listed, Part } from '@daoris/plugins'
import { AT_ONCE, lines, openHost, place, textOf, until, type Item } from './host.ts'
import { APP, BOT, ME, openPhone, SAM, TOKEN, type Phone } from './phone.ts'

type Host = Awaited<ReturnType<typeof openHost>>
type At = (...path: string[]) => string
const played = (at: At, phone: Phone, more: Record<string, string> = {}) => ({ STAND_IN_SCRIPT: join(import.meta.dirname, 'acts.mjs'), STAND_IN_LOG: at('acts.jsonl'), ...phone.env, ...more })
/** Asked again and again until it is so. */
async function comes<T>(what: string, read: () => Promise<T | undefined | false>): Promise<T> {
  for (const deadline = Date.now() + 15_000; ; await new Promise((next) => setTimeout(next, 50))) {
    const found = await read()
    if (found) return found
    if (Date.now() > deadline) throw new Error(`waited for ${what}`)
  }
}
const arrives = (phone: Phone['telegram'] | Phone['feishu'], what: string | RegExp) =>
  until(`${what} on the phone`, () => phone.came().find((one) => (typeof what === 'string' ? one.includes(what) : what.test(one)))).catch((error) => { throw new Error(`${error.message}, where this came:\n${phone.came().join('\n--\n')}`) })
const told = async (host: Host, method: string, params?: object) => { const { ok, value, error } = await host.orca(method, params); assert.ok(ok, error); return value }
/** How a plugin stands, as the window has it to draw. */
const stands = async (host: Host, plugin: string): Promise<Listed> => (await host.call('plugin.list')).find(({ id }: Listed) => id === plugin)
const partsOf = (parts: readonly Part[] = []): Part[] => parts.flatMap((part) => (part.is === 'steps' ? part.steps.flatMap(partsOf) : part))
/** The step that somebody is taken through once it is that one. */
const step = (host: Host, plugin: string, which: string) => comes(`the step ${which}`, async () => { const { sheet } = await stands(host, plugin); return sheet?.id === which && { ...sheet, all: partsOf(sheet.parts) } })
const press = (host: Host, plugin: string, does: string, written: object = {}, on?: string) => host.call('plugin.press', { plugin, does, on, with: written })

/** Ann, whom the person has on Telegram: with one companion there is nothing to choose, and the steps begin as the plugin is opened. */
async function onTelegram(host: Host, phone: Phone, more: object = {}): Promise<string> {
  const { id: botId } = await host.call('companion.add', { name: 'Ann', maker: 'claude', ...more })
  await host.call('plugin.open', { plugin: 'telegram' })
  if ((await comes('the companions to be there', async () => { const { rows } = await stands(host, 'telegram'); return rows.length > 0 && rows })).length > 1) await press(host, 'telegram', 'join', {}, botId)
  await step(host, 'telegram', 'key')
  await press(host, 'telegram', 'next', { key: TOKEN })
  const { all } = await step(host, 'telegram', 'claim')
  phone.telegram.say(all.flatMap((part) => (part.is === 'copy' ? part.text : []))[0]!)
  await step(host, 'telegram', 'there')
  await press(host, 'telegram', 'leave')
  return botId
}
const letIn = (host: Host, botId: string) => host.orca('bots.update', { botId, updates: { members: [{ id: String(SAM.id), name: SAM.name, source: 'telegram', workspaceId: BOT }] } })
/** The conversation that somebody has with her there. */
const talkOf = (host: Host, which: (id: string) => boolean = () => true) => comes('the conversation', async () => Object.keys((await host.call('companion.list'))[0].elsewhere).find(which))
const heardWith = (at: At, words: string) => until(`her to hear ${words}`, () => lines(at('acts.jsonl')).find((one) => one.heard?.includes(words)))

describe('a companion on the phone', { concurrency: AT_ONCE, timeout: 120_000 }, () => {
  test('is there only as long as the person has the plugin open, and nothing of it is left once it is closed', async (t) => {
    const at = place('phone-closed'), phone = await openPhone(), host = await openHost(t, at, played(at, phone))
    t.after(phone.close)
    const { id } = await host.call('companion.add', { name: 'Bo', maker: 'codex' }), tellsOf = async (words: string) => { const { sessionId } = await host.orca('bots.session.start', { botId: id }); await host.say(sessionId, words); return (await heardWith(at, words)).told }
    const kept = () => readdirSync(at('data'), { recursive: true, encoding: 'utf8' }).filter((path) => /[\\/](telegram|lark)([\\/]|$)/.test(path))
    // Orca has both on for everybody.
    assert.deepEqual([(await host.orca('bots.telegram.state')).error, (await stands(host, 'telegram')).isOpen, phone.telegram.calls().length, kept()], ['telegram_off', false, 0, []])
    assert.doesNotMatch(await tellsOf('before'), /telegram/i)
    const ann = await onTelegram(host, phone)
    await letIn(host, ann)
    assert.ok(kept().length)
    await host.call('plugin.close', { plugin: 'telegram' })
    const bots = (await host.orca('bots.list')).bots.find((one: { id: string }) => one.id === ann), polls = phone.telegram.server.recordedCalls.length
    assert.deepEqual([(await host.orca('bots.telegram.state')).error, bots.telegramBots ?? [], bots.members ?? [], kept(), (await stands(host, 'telegram')).rows], ['telegram_off', [], [], [], []])
    phone.telegram.say('are you there?')
    await new Promise((next) => setTimeout(next, 1_000))
    assert.equal(phone.telegram.server.recordedCalls.length, polls)
    await host.close()
    assert.deepEqual(JSON.parse(readFileSync(at('data', 'host.json'), 'utf8')).plugins, [])
  })

  test('is said not to be reached where something else uses the key, and one whose key cannot be read keeps nobody from closing the plugin', async (t) => {
    const at = place('phone-broken'), phone = await openPhone(), host = await openHost(t, at, played(at, phone)), broken = async (of: Host) => (await stands(of, 'telegram')).broken?.length
    t.after(phone.close)
    const botId = await onTelegram(host, phone)
    phone.telegram.server.injectNextError(TOKEN, 'getUpdates', { status: 409, errorCode: 409, description: 'Conflict: terminated by other getUpdates request' })
    phone.telegram.say('hello')
    await comes('it to be said', async () => broken(host))
    await press(host, 'telegram', 'retry', {}, BOT)
    await comes('it to be there again', async () => (await broken(host)) === 0)
    await host.close()
    const [keys] = readdirSync(at('data'), { recursive: true, encoding: 'utf8' }).filter((path) => path.endsWith('bots.enc'))
    writeFileSync(at('data', keys!), 'nothing that can be read')
    const again = await openHost(t, at, played(at, phone))
    await comes('that to be said', async () => broken(again))
    await again.call('plugin.close', { plugin: 'telegram' })
    assert.deepEqual([(await again.orca('bots.list')).bots.find((one: { id: string }) => one.id === botId).telegramBots ?? [], (await stands(again, 'telegram')).isOpen], [[], false])
    await again.close()
  })

  test('answers there, keeps what the person says as theirs and what others say as theirs, and is found in the window', async (t) => {
    const at = place('phone-telegram'), phone = await openPhone(), host = await openHost(t, at, played(at, phone, { STAND_IN_NIGHT: JSON.stringify({ keep: [{ text: 'Sam is away on Friday', replaces: [], from: `[Telegram @ann_home_bot, ${SAM.name}]` }], page: [1, 2] }) }))
    t.after(phone.close)
    const botId = await onTelegram(host, phone), page = at('data', 'state', 'bots', 'ann', 'MEMORY.md')
    const writes = (line: string) => `RUN["${process.execPath}" -e "require('fs').appendFileSync('MEMORY.md','- 2026-12-28 ${line}\\n')"]`
    phone.telegram.say(writes('The cat is called Miso'))
    await arrives(phone.telegram, 'It ran:')
    const mine = await talkOf(host)
    await letIn(host, botId)
    phone.telegram.say(writes('Dinner is at eight'), SAM)
    const theirs = await talkOf(host, (id) => id !== mine)
    const remembers = async () => (await host.call('companion.remembers', { companion: botId })).memories.map(({ text, from }: { text: string; from?: string }) => [text, from])
    await comes('both to be remembered', async () => (await remembers()).length === 2)
    assert.deepEqual(await remembers(), [['The cat is called Miso', undefined], ['Dinner is at eight', `Telegram @ann_home_bot, ${SAM.name}`]])
    assert.match(readFileSync(page, 'utf8'), /- 2026-12-28 The cat is called Miso\r?\n/)

    // As a window shows it: whose words they are, and those alone.
    await host.follow(mine)
    const { body } = await until('the words', () => host.find('message', (item: Item) => item.sessionId === mine && item.body.role === 'user'))
    assert.deepEqual([body.origin, body.asker.role, body.asker.name, body.asker.source], ['connector', 'owner', ME.name, 'telegram'])
    phone.telegram.say('Marmalade for the hall')
    await arrives(phone.telegram, 'claude heard: Marmalade for the hall')
    const find = async (query: string) => (await host.call('talk.search', { query })).map(({ session }: { session: string }) => session)
    assert.deepEqual([await find('marmalade'), await find('eight'), await find('your owner')], [[mine], [theirs], []])
    // She is told on the page whose word that was, wherever she is spoken to.
    // Codex is told that apart from the words, where it can be read.
    await host.orca('bots.update', { botId, updates: { agent: 'codex' } })
    const { sessionId } = await host.orca('bots.session.start', { botId })
    await host.say(sessionId, 'and here?')
    const { told: known } = await heardWith(at, 'and here?')
    await host.orca('bots.update', { botId, updates: { agent: 'claude' } })
    assert.match(known, /Dinner is at eight · from: Telegram @ann_home_bot, Sam/)
    assert.match(known, /\*\*On their phone\.\*\*/)

    phone.telegram.say('I am away on Friday', SAM)
    await arrives(phone.telegram, 'claude heard: I am away on Friday')
    await until('everybody to be done', () => [mine, theirs, sessionId].every((id) => host.statuses.get(id)?.status === 'idle'))
    await host.orca('bots.tidyUp.now', { botId })
    const { heard } = await heardWith(at, 'It is night')
    assert.match(heard, /They: Marmalade for the hall/)
    assert.match(heard, /\[Telegram @ann_home_bot, Sam\]: I am away on Friday/)
    await until('the page to be put in order', () => /Sam is away on Friday · from: Telegram @ann_home_bot, Sam/.test(readFileSync(page, 'utf8')), 30_000)
    await comes('the night to be kept', async () => (await remembers()).some(([text, from]: string[]) => text === 'Sam is away on Friday' && from?.endsWith('Sam')))
    await host.close()
  })

  test('keeps whose word each thing was, also of what two told her at the same time', async (t) => {
    const at = place('phone-both'), phone = await openPhone(), host = await openHost(t, at, played(at, phone))
    t.after(phone.close)
    const botId = await onTelegram(host, phone), page = at('data', 'state', 'bots', 'ann', 'MEMORY.md')
    await letIn(host, botId)
    phone.telegram.say('good morning')
    await arrives(phone.telegram, 'claude heard: good morning')
    const mine = await talkOf(host)
    await until('her to be done', () => host.statuses.get(mine)?.status === 'idle')
    // She is still at work for the person as she is done with somebody else.
    phone.telegram.say('NOTE[The cake is ready at three] SLOWLY')
    await until('it to be on her page', () => readFileSync(page, 'utf8').includes('The cake'))
    phone.telegram.say('NOTE[Peanuts make Sam ill]', SAM)
    const kept = await comes('both to be remembered', async () => { const { memories } = await host.call('companion.remembers', { companion: botId }); return memories.length === 2 && memories })
    assert.deepEqual(kept.map(({ text, from }: { text: string; from?: string }) => [text, from]).sort(), [['Peanuts make Sam ill', `Telegram @ann_home_bot, ${SAM.name}`], ['The cake is ready at three', undefined]])
    assert.match(readFileSync(page, 'utf8'), /- 2026-12-28 The cake is ready at three\r?\n- 2026-12-28 Peanuts make Sam ill · from: Telegram @ann_home_bot, Sam/)
    await host.close()
  })

  test('is asked for leave on either side, and what was answered on one counts on the other', async (t) => {
    const at = place('phone-leave'), phone = await openPhone(), host = await openHost(t, at, played(at, phone))
    t.after(phone.close)
    await onTelegram(host, phone, { permissions: 'ask' })
    phone.telegram.say('ASK[node one.mjs]')
    await arrives(phone.telegram, 'node one.mjs')
    const talk = await talkOf(host), waits = () => host.find('approval', (item) => item.sessionId === talk && item.body.resolution.state === 'pending')
    await host.follow(talk)
    await until('her to wait in the window too', waits)
    phone.telegram.press(phone.telegram.calls().flatMap(({ body }) => body.reply_markup?.inline_keyboard.flat() ?? []).find(({ callback_data, text }) => callback_data?.startsWith('p:') && /allow|yes/i.test(text))!.text)
    await arrives(phone.telegram, 'I may.')
    assert.equal(waits(), undefined)

    phone.telegram.say('ASK[node two.mjs]')
    await arrives(phone.telegram, 'node two.mjs')
    const item = await until('her to wait again', waits)
    await host.act('agentSession.respondToApproval', talk, { itemId: item.itemId, expectedRevision: item.revision, optionId: item.body.options.find(({ intent }: { intent?: string }) => intent === 'reject_once').id })
    await arrives(phone.telegram, 'I may not.')
    await arrives(phone.telegram, /node two\.mjs[^]*✓ .* in Daoris/)
    await host.close()
  })

  test('puts what only the person can decide to them there too, once, and knows what is answered', async (t) => {
    const at = place('phone-asks'), phone = await openPhone(), host = await openHost(t, at, played(at, phone))
    t.after(phone.close)
    const botId = await onTelegram(host, phone), { sessionId } = await host.orca('bots.session.start', { botId })
    await host.follow(sessionId)
    await host.say(sessionId, 'RUN[orca bot item add --title "The hall" && orca bot item set 1 --status needs-you --ask "Which day?" --option Friday --option Monday]')
    await until('it to be there', () => host.find('message', (item) => item.sessionId === sessionId && item.body.role === 'assistant' && textOf(item).startsWith('It ran:')))
    await arrives(phone.telegram, /The hall[^]*Which day\?\n1\. Friday\n2\. Monday/)
    phone.telegram.say('the second')
    const { heard } = await heardWith(at, 'the second')
    assert.match(heard, /Item 1: \*\*The hall\*\*\n\nWhich day\?\n1\. Friday\n2\. Monday/)
    await host.close()
    const again = await openHost(t, at, played(at, phone))
    phone.telegram.say('still there?')
    await arrives(phone.telegram, 'claude heard: still there?')
    assert.equal(phone.telegram.came().filter((one) => one.includes('Which day?')).length, 1)
    await again.close()
  })

  test('is reached through the proxy the person set, and hears what was written while the computer was off', async (t) => {
    const at = place('phone-proxy'), phone = await openPhone(), asked: string[] = []
    // Telegram is nowhere but behind this.
    const proxy = createServer((from, to) => {
      asked.push(from.url!)
      from.pipe(request(from.url!.replace('http://telegram.invalid', phone.env.ORCA_TELEGRAM_API_BASE_URL), { method: from.method, headers: { ...from.headers, host: '127.0.0.1' } }, (answer) => { to.writeHead(answer.statusCode!, answer.headers); answer.pipe(to) }).on('error', () => to.destroy()))
    })
    await new Promise<void>((done) => proxy.listen(0, '127.0.0.1', done))
    t.after(() => { proxy.closeAllConnections(); proxy.close(); return phone.close() })
    const away = { ...played(at, phone), ORCA_TELEGRAM_API_BASE_URL: 'http://telegram.invalid' }, host = await openHost(t, at, away)
    await host.call('companion.add', { name: 'Ann', maker: 'claude' })
    await host.call('plugin.open', { plugin: 'telegram' })
    await step(host, 'telegram', 'key')
    await press(host, 'telegram', 'next', { key: TOKEN })
    // What went wrong is said where the key was put in, with the way to where a proxy is set.
    const { all } = await step(host, 'telegram', 'key')
    assert.ok(all.some((part) => part.is === 'text' && part.tone === 'danger') && all.some((part) => part.is === 'press' && part.press.goes === 'proxy'))
    await host.call('settings.change', { proxy: `http://127.0.0.1:${(proxy.address() as AddressInfo).port}` })
    await press(host, 'telegram', 'next', { key: TOKEN })
    phone.telegram.say((await step(host, 'telegram', 'claim')).all.flatMap((part) => (part.is === 'copy' ? part.text : []))[0]!)
    await arrives(phone.telegram, 'Ann')
    assert.ok(asked.length && asked.every((url) => url.startsWith('http://telegram.invalid/bot')))
    await host.close()
    phone.telegram.say('while you were off')
    const again = await openHost(t, at, away)
    await arrives(phone.telegram, 'claude heard: while you were off')
    await again.close()
  })

  test('is on Feishu once a code was scanned, answers there, and is not any more when the person takes her off', async (t) => {
    const at = place('phone-feishu'), phone = await openPhone(), host = await openHost(t, at, played(at, phone))
    t.after(phone.close)
    await host.call('companion.add', { name: 'Ann', maker: 'claude', permissions: 'ask' })
    await host.call('plugin.open', { plugin: 'feishu' })
    const code = await comes('the code', async () => partsOf((await stands(host, 'feishu')).sheet?.parts).find((part) => part.is === 'code'))
    assert.match(code.is === 'code' ? code.url : '', /^https:\/\/open\.feishu\.cn\//)
    phone.feishu.scan()
    await step(host, 'feishu', 'there')
    assert.deepEqual((await stands(host, 'feishu')).rows.map(({ id }) => id), [APP])
    await phone.feishu.server.waitForClient(APP)
    await phone.feishu.say('ASK[node one.mjs]')
    await arrives(phone.feishu, 'node one.mjs')
    const talk = await talkOf(host)
    assert.equal((await host.call('companion.list'))[0].elsewhere[talk], 'lark')
    await host.follow(talk)
    const { body: { options } } = await until('her to wait in the window too', () => host.find('approval', (item) => item.sessionId === talk))
    await phone.feishu.press(options.find(({ intent }: { intent?: string }) => intent === 'allow_once').label)
    await arrives(phone.feishu, 'I may.')
    // The line goes and comes back by itself.
    phone.feishu.server.forceDisconnect(APP)
    await phone.feishu.server.waitForClient(APP)
    await phone.feishu.say('again')
    await arrives(phone.feishu, 'claude heard: again')
    await press(host, 'feishu', 'off', {}, APP)
    assert.deepEqual([(await told(host, 'bots.lark.state')).apps, (await stands(host, 'feishu')).rows.map(({ id }) => id === APP)], [[], [false]])
    await host.close()
  })
})
