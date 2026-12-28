import assert from 'node:assert/strict'
import test from 'node:test'
import { openPlugins, type Event, type Host, type Manifest, type Plugin } from '../src/index.ts'

const soon = () => new Promise((next) => setTimeout(next, 0))
/** One that does nothing but write down what it hears, and the host it was given. */
function made(id: string, more: Partial<Manifest> = {}, hears: (event: Event, host: Host) => Promise<void> | void = () => {}) {
  const heard: string[] = [], had: Host[] = []
  const plugin: Plugin = { manifest: { id, name: id, does: '', wants: '', icon: 'puzzle', ...more }, start: (host) => { had.push(host); return (event) => { heard.push(event.is); return hears(event, host) } } }
  return { plugin, heard, had }
}
function opened(plugins: readonly Plugin[], open: readonly string[] = []) {
  const did: string[] = [], errors: unknown[] = []
  let kept = open
  const its = openPlugins({ plugins, opened: open, keep: (ids) => { kept = ids }, ask: async (method) => method, wake: (name, on) => void did.push(`${name} ${on ? 'wakes' : 'sleeps'}`), forget: async (name) => void did.push(`${name} is forgotten`), changed() {}, failed: (error) => void errors.push(error) })
  return { its, did, errors, kept: () => kept }
}

test('one that is not open runs nothing, tells nobody anything and hears nothing, and one that is closed is as if it never was', async () => {
  const one = made('one', { wakes: ['phone'], hears: ['ask'], tells: 'You can be called.' }), { its, did, kept } = opened([one.plugin])
  const says = { kind: 'ask', place: 'a', from: 'ann', to: ['person'], text: 'When?' }
  its.start()
  its.said(says)
  await soon()
  assert.deepEqual([one.had.length, one.heard, did, its.tells(), its.list().map(({ isOpen }) => isOpen)], [0, [], [], [], [false]])

  await its.open({ plugin: 'one' })
  one.had[0]!.show({ rows: [{ id: 'a', name: 'A' }] })
  its.said(says)
  its.said({ ...says, kind: 'post' })
  await its.press({ plugin: 'one', does: 'join' })
  await soon()
  assert.deepEqual([one.heard, did, kept(), its.tells().length, its.list()[0]!.rows.length], [['opened', 'pressed', 'said'], ['phone wakes'], ['one'], 1, 1])

  await its.close({ plugin: 'one' })
  // What it still does by itself is nobody's to see.
  one.had[0]!.show({ rows: [{ id: 'b', name: 'B' }] })
  its.said(says)
  await soon()
  assert.deepEqual([one.heard.slice(3), did.slice(1), kept(), its.tells(), its.list()[0]!.rows], [['closed', 'ends'], ['phone sleeps', 'phone is forgotten'], [], [], []])
  await assert.rejects(one.had[0]!.ask('bots.list'), /closed/)
})

test('one that cannot take back what it set up stays open, and what two of them want sleeps with the last', async () => {
  let isStuck = true
  const one = made('one', { wakes: ['phone'] }, ({ is }) => { if (is === 'closed' && isStuck) throw new Error('no line') }), two = made('two', { wakes: ['phone'] }), { its, did, kept } = opened([one.plugin, two.plugin], ['one', 'two'])
  its.start()
  await soon()
  await assert.rejects(its.close({ plugin: 'one' }), /no line/)
  assert.deepEqual([kept(), its.list().map(({ isOpen }) => isOpen)], [['one', 'two'], [true, true]])
  isStuck = false
  await its.close({ plugin: 'one' })
  assert.ok(!did.includes('phone sleeps'))
  await its.close({ plugin: 'two' })
  assert.deepEqual(did.slice(-2), ['phone sleeps', 'phone is forgotten'])
})

test('one asks nothing but what it says it asks, and one that does not start holds up nobody and can be tried again', async () => {
  const one = made('one', { asks: ['bots.list', 'bots.phone.*'] })
  let isBroken = true
  const bad: Plugin = { manifest: { ...one.plugin.manifest, id: 'bad' }, start() { if (isBroken) throw new Error('it is broken'); return () => {} } }, { its, errors } = opened([bad, one.plugin], ['bad', 'one'])
  its.start()
  await soon()
  const [host] = one.had
  assert.deepEqual([await host!.ask('bots.list'), await host!.ask('bots.phone.state')], ['bots.list', 'bots.phone.state'])
  await assert.rejects(host!.ask('bots.delete'), /does not say/)
  assert.deepEqual([its.list().map(({ error }) => error), errors.length], [['it is broken', undefined], 1])
  isBroken = false
  await its.open({ plugin: 'bad' })
  assert.equal(its.list()[0]!.error, undefined)
})
