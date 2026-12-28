import assert from 'node:assert/strict'
import test from 'node:test'
import { computer } from '../src/computer.ts'
import { openPlugins, type Event, type Host, type Manifest, type Plugin } from '../src/index.ts'

const soon = () => new Promise((next) => setTimeout(next, 0))
/** One that does nothing but write down what it hears, and the host it was given. */
function made(id: string, more: Partial<Manifest> = {}, hears: (event: Event, host: Host) => Promise<string | void> | string | void = () => {}) {
  const heard: string[] = [], had: Host[] = []
  const plugin: Plugin = { manifest: { id, name: id, does: '', wants: '', icon: 'puzzle', ...more }, start: (host) => { had.push(host); return (event) => { heard.push(event.is); return hears(event, host) } } }
  return { plugin, heard, had }
}
/** `breaks` is what cannot be done as long as it is in there. */
function opened(plugins: readonly Plugin[], open: readonly string[] = []) {
  const did: string[] = [], errors: unknown[] = [], breaks = new Set<string>(), told: (string | undefined)[] = []
  const may = (what: string) => { if (breaks.has(what)) throw new Error(`cannot ${what}`) }
  let kept = open
  const its = openPlugins({ plugins, opened: open, keep: (ids) => { may('keep'); kept = ids }, ask: async (method) => method, wake: (name, on, why) => { did.push(`${name} ${on ? 'wakes' : 'sleeps'}`); if (!on) told.push(why) }, forget: async (name) => { may('forget'); did.push(`${name} is forgotten`) }, changed() {}, failed: (error) => void errors.push(error) })
  /** Whether each is open, and why something of it is left. */
  const stands = () => its.list().map(({ isOpen, left }) => (left === undefined ? isOpen : left))
  return { its, did, errors, breaks, told, kept: () => kept, stands }
}
const says = { kind: 'ask', place: 'a', from: 'ann', to: ['person'], text: 'When?' }

test('one that is not open runs nothing, tells nobody anything and hears nothing, and one that is closed is as if it never was', async () => {
  const one = made('one', { name: { 'zh-CN': '电话', en: 'Phone' }, wakes: ['phone'], hears: ['ask'], tells: 'You can be called.' }), { its, did, kept, told } = opened([one.plugin])
  its.start()
  await its.said(says)
  await soon()
  // What it could not be rid of last time goes now.
  assert.deepEqual([one.had.length, one.heard, did.splice(0), its.tells(), its.list().map(({ isOpen }) => isOpen)], [0, [], ['phone sleeps', 'phone is forgotten'], [], [false]])

  await its.open({ plugin: 'one' })
  one.had[0]!.show({ rows: [{ id: 'a', name: 'A' }] })
  await its.said(says)
  await its.said({ ...says, kind: 'post' })
  await its.press({ plugin: 'one', does: 'join' })
  assert.deepEqual([one.heard, did, kept(), its.tells().length, its.list()[0]!.rows.length], [['opened', 'said', 'pressed'], ['phone wakes'], ['one'], 1, 1])

  await its.close({ plugin: 'one' })
  // What it still does by itself is nobody's to see.
  one.had[0]!.show({ rows: [{ id: 'b', name: 'B' }] })
  await its.said(says)
  assert.deepEqual([one.heard.slice(3), did.slice(1), kept(), its.tells(), its.list()[0]!.rows], [['closed', 'ends'], ['phone sleeps', 'phone is forgotten'], [], [], []])
  // An agent that reaches for it is told what the person can open, by the name it has there.
  assert.match(told.at(-1)!, /电话.*Phone/)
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

test('one is open, closed or not quite gone as it is said to be, whatever could not be written down or deleted, and that can be tried again', async () => {
  const one = made('one', { wakes: ['phone'] }), { its, did, breaks, kept, stands } = opened([one.plugin])
  breaks.add('keep')
  await assert.rejects(its.open({ plugin: 'one' }), /cannot keep/)
  assert.deepEqual([stands(), one.had.length, did], [[false], 0, []])
  breaks.clear()
  await its.open({ plugin: 'one' })
  breaks.add('keep')
  await assert.rejects(its.close({ plugin: 'one' }), /cannot keep/)
  assert.deepEqual([stands(), kept(), did], [[true], ['one'], ['phone wakes']])
  await one.had[0]!.ask('bots.list').catch((error: Error) => assert.match(error.message, /does not say/))

  breaks.clear()
  breaks.add('forget')
  await assert.rejects(its.close({ plugin: 'one' }), /cannot forget/)
  assert.deepEqual([stands(), kept(), did.slice(1)], [['cannot forget'], [], ['phone sleeps']])
  // It would go on with what is left there.
  await assert.rejects(its.open({ plugin: 'one' }), /cannot forget/)
  assert.deepEqual([stands(), one.had.length], [['cannot forget'], 1])
  breaks.clear()
  await its.close({ plugin: 'one' })
  assert.deepEqual([stands(), did.at(-1)], [[false], 'phone is forgotten'])
})

test('one asks nothing but what it says it asks, and one that does not start holds up nobody, can be tried again, and has no say from the time before', async () => {
  const one = made('one', { asks: ['bots.list', 'bots.phone.*'] }), had: Host[] = []
  let isBroken = true
  const bad: Plugin = { manifest: { ...one.plugin.manifest, id: 'bad' }, start(host) { had.push(host); if (isBroken) throw new Error('it is broken'); return () => {} } }, { its, errors } = opened([bad, one.plugin], ['bad', 'one'])
  its.start()
  await soon()
  const [host] = one.had
  assert.deepEqual([await host!.ask('bots.list'), await host!.ask('bots.phone.state')], ['bots.list', 'bots.phone.state'])
  await assert.rejects(host!.ask('bots.delete'), /does not say/)
  assert.deepEqual([its.list().map(({ error }) => error), errors.length], [['it is broken', undefined], 1])
  isBroken = false
  await its.open({ plugin: 'bad' })
  assert.equal(its.list()[0]!.error, undefined)
  assert.equal(await had[1]!.ask('bots.list'), 'bots.list')
  await assert.rejects(had[0]!.ask('bots.list'), /closed/)
})

test('what somebody is at with something that was woken is shown in their conversation, for a while after the last time', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const other = made('other', { wakes: ['phone'] }), { its } = opened([computer, other.plugin], ['computer', 'other']), at = () => its.list()[0]!.at, turn = async () => { for (let n = 0; n < 20; n++) await null }
  its.start()
  await turn()
  its.used({ name: 'computer', on: 'Notes', session: 'a' })
  await turn()
  assert.deepEqual([at(), other.heard], [[{ session: 'a', text: '“Notes”' }], []])
  t.mock.timers.tick(15_000)
  its.used({ name: 'computer', on: 'Notes', session: 'a' })
  await turn()
  t.mock.timers.tick(15_000)
  assert.equal(at()!.length, 1)
  t.mock.timers.tick(6_000)
  assert.deepEqual(at(), [])
})

test('whatever is said is brought to the person by one of them, the others hear that it was, and that none could because it failed is told', async () => {
  const reached: (string | undefined)[] = []
  let answers: () => string | void = () => 'calls'
  const one = made('one', { hears: ['ask'] }, (event) => (event.is === 'said' ? answers() : undefined)), two = made('two', { hears: ['ask'] }, (event) => { if (event.is === 'said') reached.push(event.said.reached) }), { its, errors } = opened([one.plugin, two.plugin], ['one', 'two'])
  its.start()
  await soon()
  assert.equal(await its.said(says), 'calls')
  answers = () => {}
  assert.equal(await its.said(says), undefined)
  answers = () => { throw new Error('no line') }
  await assert.rejects(its.said(says), /no line/)
  assert.deepEqual([reached, errors.length], [['calls', undefined, undefined], 1])
})
