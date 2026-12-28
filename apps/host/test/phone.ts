// A phone with Telegram and Feishu on it, for a host that is told to find both on this computer. Their servers are Orca's own stand-ins. Here is what a person
// does there: writes, sends a picture, presses a button, scans a code.
import { bundleAsTheyAre } from '@daoris/refs/build'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'

const FOLDER = join(import.meta.dirname, '..', '..', '..', '_fixtures', 'phones')
export const TOKEN = '7000000001:AAF-stand-in-for-a-key-of-BotFather-0001', BOT = '7000000001', HANDLE = 'ann_home_bot'
export const APP = 'cli_a1b2c3d4e5f60001', SECRET = 'stand-in-for-a-secret'
export type Somebody = { id: number; name: string }
export const ME: Somebody = { id: 4242, name: 'Robin' }, SAM: Somebody = { id: 5151, name: 'Sam' }
const inFeishu = ({ id }: Somebody) => `ou_${id}`
/** A group in Feishu that both of them and Ann are in. */
export const ROUND = 'oc_round'

let bundled: Promise<any> | undefined
async function servers(): Promise<any> {
  mkdirSync(FOLDER, { recursive: true })
  // Several tests can ask at once, each in a process of its own.
  const outfile = join(FOLDER, `servers-${process.pid}.cjs`)
  await bundleAsTheyAre({ entry: 'orca-phones', outfile })
  return createRequire(import.meta.url)(outfile)
}

export async function openPhone() {
  const { FakeTelegramServer, FakeLarkServer } = await (bundled ??= servers()), telegram = new FakeTelegramServer(), feishu = new FakeLarkServer()
  await Promise.all([telegram.start(), feishu.start()])
  telegram.registerBot(TOKEN, { id: Number(BOT), is_bot: true, first_name: 'Ann', username: HANDLE, can_join_groups: true, can_read_all_group_messages: true })
  feishu.registerApp({ appId: APP, appSecret: SECRET, botOpenId: 'ou_ann', botName: 'Ann', chats: [{ chatId: ROUND, name: 'Round table', members: [ME, SAM].map((one) => ({ openId: inFeishu(one), name: one.name })) }] })

  // Scanning makes the application, on a server of its own that Orca has at a fixed address: see ./watch.mjs.
  let scanned: Somebody | undefined
  const accounts = createServer(async (request, response) => {
    const asked = new URLSearchParams(Buffer.concat(await request.toArray()).toString()).get('action')
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify(asked === 'begin' ? { device_code: 'one', verification_uri_complete: 'https://open.feishu.cn/page/launcher?user_code=ANN1-HOME', expires_in: 600, interval: 1 } : asked !== 'poll' ? {} : scanned ? { client_id: APP, client_secret: SECRET, user_info: { open_id: inFeishu(scanned), name: scanned.name, tenant_brand: 'feishu' } } : { error: 'authorization_pending' }))
  })
  await new Promise<void>((done) => accounts.listen(0, '127.0.0.1', done))

  // Above those that the server gives what comes from a companion: by that Orca tells that something was written after what it is to answer.
  let ids = 1_000_000
  const now = () => Math.floor(Date.now() / 1000), person = ({ id, name }: Somebody) => ({ id, is_bot: false, first_name: name })
  type Sent = { method: string; body: { text?: string; reply_markup?: { inline_keyboard: { text: string; callback_data?: string }[][] } } }
  const calls = (): Sent[] => telegram.recordedCalls
  type Op = { kind: string; messageId: string; content?: string }
  /** Every button on a card of Feishu's, wherever it stands in it. */
  const buttons = (one: any): { label: string; value: object }[] => (!one || typeof one !== 'object' ? [] : [...(one.tag === 'button' ? [{ label: one.text?.content ?? '', value: one.value ?? one.behaviors?.find((it: any) => it.value)?.value }] : []), ...Object.values(one).flatMap(buttons)])
  const cards = () => (feishu.ops as Op[]).flatMap(({ kind, messageId, content }) => (kind !== 'delete' && content ? [{ messageId, card: JSON.parse(content), content }] : []))

  return {
    env: { ORCA_TELEGRAM_API_BASE_URL: telegram.baseUrl as string, ORCA_LARK_API_BASE_URL: feishu.baseUrl as string, STAND_IN_ACCOUNTS: `http://127.0.0.1:${(accounts.address() as AddressInfo).port}` },
    telegram: {
      server: telegram,
      say(text: string, from = ME, { group, photo, ...more }: { group?: string; photo?: Uint8Array; [name: string]: unknown } = {}): void {
        const id = ids++
        if (photo) telegram.addDownloadableFile(TOKEN, `photo-${id}`, `photos/${id}.png`, photo)
        telegram.pushUpdate(TOKEN, { message: { message_id: id, from: person(from), chat: group ? { id: -1001, type: 'supergroup', title: group } : { id: from.id, type: 'private' }, date: now(), ...(photo ? { caption: text, photo: [{ file_id: `photo-${id}`, file_unique_id: `u${id}`, width: 64, height: 64, file_size: photo.length }] } : { text }), ...more } })
      },
      /** Every text that came there, in order, as it was sent or changed. */
      came: (): string[] => calls().flatMap(({ method, body }) => (method === 'sendMessage' || method === 'editMessageText' ? (body.text ?? []) : [])),
      calls,
      press(label: string, from = ME): void {
        const { body, data } = calls().flatMap(({ body }) => (body.reply_markup?.inline_keyboard ?? []).flat().flatMap(({ text, callback_data: data }) => (text === label && data ? [{ body, data }] : []))).at(-1)!
        telegram.pushUpdate(TOKEN, { callback_query: { id: randomUUID(), from: person(from), chat_instance: '1', data, message: { message_id: 1, chat: { id: from.id, type: 'private' }, date: now(), text: body.text } } })
      }
    },
    feishu: {
      server: feishu,
      scan: (who = ME) => void (scanned = who),
      say: (text: string, from = ME, more: object = {}): Promise<unknown> => feishu.pushEvent(APP, 'im.message.receive_v1', { sender: { sender_id: { open_id: inFeishu(from) }, sender_type: 'user' }, message: { message_id: `om_in_${ids++}`, chat_id: `oc_${from.id}`, chat_type: 'p2p', message_type: 'text', content: JSON.stringify({ text }), create_time: String(Date.now()), ...more } }),
      /** Said in that group, to Ann by her name. */
      call(text: string, from = ME): Promise<unknown> { return this.say(`@_user_1 ${text}`, from, { chat_id: ROUND, chat_type: 'group', mentions: [{ key: '@_user_1', id: { open_id: 'ou_ann' }, name: 'Ann' }] }) },
      /** All that stands there, card or text, as it came. */
      came: (): string[] => cards().map(({ content }) => content),
      press(label: string, from = ME): Promise<unknown> {
        const { messageId, value } = cards().flatMap(({ messageId, card }) => buttons(card).flatMap(({ label: its, value }) => (its === label ? [{ messageId, value }] : []))).at(-1)!
        return feishu.pushEvent(APP, 'card.action.trigger', { operator: { open_id: inFeishu(from) }, action: { tag: 'button', value }, context: { open_message_id: messageId, open_chat_id: `oc_${from.id}` } })
      }
    },
    close: async (): Promise<void> => void (await Promise.all([telegram.close(), feishu.close(), new Promise((done) => accounts.close(done))]))
  }
}
export type Phone = Awaited<ReturnType<typeof openPhone>>
