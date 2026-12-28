// What waits for the person, and where each of it got to them: nothing twice, nothing lost, and nothing said to be there that is not.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Bot, BotItem } from '@daoris/refs/orca'
import { openAsks } from '../src/asks.ts'
import type { Settings } from '../src/settings.ts'
import { until } from './host.ts'

const soon = () => new Promise((next) => setTimeout(next, 10))
/** `brings` is what becomes of one that is told: the application it got to the person in, nothing where nobody could bring it, or an error. */
function opened({ apps = ['calls'], brought = {} }: { apps?: string[]; brought?: Settings['brought'] } = {}) {
  const bot = { id: 'ann', name: 'Ann', paused: false, notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true } } as Bot, items: BotItem[] = [], told: string[] = []
  const its = { bot, items, told, apps, brings: (): string | undefined => 'calls', now: { brought } as unknown as Settings }
  let hears = (_: object) => {}
  const asks = openAsks({
    orca: { runtime: { parts: { bots: { bots: { list: () => [bot] } } } }, call: async () => ({ items }), follow: ((_: string, __: object, hear: typeof hears) => { hears = hear; return () => {} }) as never },
    kernel: { tell({ id }) { told.push(id!); void Promise.resolve().then(its.brings).then((app) => asks.came(id!, app), () => asks.came(id!, undefined, true)) } },
    settings: { get now() { return its.now }, change: (what) => { its.now = { ...its.now, ...what } } }, appsOf: () => its.apps, around: ({ text }) => text
  })
  const wants = (n: number, id = `e${n}`) => { items[n - 1] = { uid: `${n}`, number: n, version: n, owner: { botId: 'ann' }, title: `No. ${n}`, status: 'needs_you', chat: { id: 'c' }, question: { eventId: id, text: 'When?' } } as BotItem; return happens() }
  /** Something happened to one of them. */
  const happens = async () => { hears({ type: 'botsChanged', kinds: ['items'] }); await soon() }
  return { ...asks, its, wants, happens }
}

test('what nobody could bring to the person is brought once that can be, and what got there is not brought again, also after a start', async () => {
  const { its, wants, happens, again, waits } = opened({ brought: { e1: 'calls' } })
  await wants(1)
  assert.deepEqual(its.told, [])
  its.brings = () => undefined
  await wants(2)
  assert.deepEqual([its.told.splice(0), its.now.brought], [['e2'], { e1: 'calls' }])
  its.brings = () => 'calls'
  await again()
  await soon()
  await happens()
  assert.deepEqual([its.told, its.now.brought], [['e2'], { e1: 'calls', e2: 'calls' }])
  // Asked anew it is another one.
  await wants(1, 'e3')
  assert.deepEqual([its.told, its.now.brought], [['e2', 'e3'], { e2: 'calls', e3: 'calls' }])
  assert.match((await waits(its.bot, 'calls'))!, /Item 1, version 1: \*\*No\. 1\*\*\n\nWhen\?\n\nItem 2/)
  assert.equal(await waits(its.bot, 'mail'), undefined)
})

test('what failed is tried again by itself', async () => {
  const { its, wants, close } = opened()
  let isDown = true
  its.brings = () => { if (isDown) throw new Error('it was not saved'); return 'calls' }
  await wants(1)
  assert.deepEqual([its.told, its.now.brought ?? {}], [['e1'], {}])
  isDown = false
  await until('it to be brought', () => its.now.brought.e1)
  assert.deepEqual(its.told, ['e1', 'e1'])
  close()
})

test('nothing is brought for a companion at rest or one the person wants to hear nothing of, and what is not there any more is not said to be', async () => {
  const { its, wants, happens, waits } = opened()
  its.bot.paused = true
  await wants(1)
  Object.assign(its.bot, { paused: false, notifications: { ...its.bot.notifications, needsPermission: false } })
  await happens()
  assert.deepEqual([its.told, await waits(its.bot, 'calls')], [[], undefined])
  its.bot.notifications!.needsPermission = true
  await happens()
  assert.deepEqual(its.told, ['e1'])
  // The person took her off there, and has her somewhere else.
  its.apps = []
  await happens()
  assert.deepEqual(its.now.brought, {})
  its.apps = ['mail']
  its.brings = () => 'mail'
  await happens()
  assert.deepEqual([its.told, its.now.brought], [['e1', 'e1'], { e1: 'mail' }])
})
