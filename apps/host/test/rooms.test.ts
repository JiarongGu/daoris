// Companions at work in a room, on agents of different makers, as a window would have them: over the host's own input and output.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, test, type TestContext } from 'node:test'
import { addAccount, limit, lines, makerOf, openHost, place, saved, until, type Limits } from './host.ts'

const env = (at: (...path: string[]) => string) => ({
  STAND_IN_SCRIPT: join(import.meta.dirname, 'notice.mjs'),
  STAND_IN_LOG: at('log.jsonl'),
  STAND_IN_BROKEN: at('broken'),
  STAND_IN_HELD: at('held'),
  STAND_IN_PERSON: at('person.txt'),
  STAND_IN_LIMITS: at('limits.json'),
  STAND_IN_GO: at('go')
})

/** Wren and Kai, a role for each maker, and a dinner: a project with no folder. The person has said that they are to be asked, or nothing
 *  of it yet. */
async function house(t: TestContext, name: string, isAsked = true) {
  const at = place(`rooms-${name}`)
  limit(at, {})
  const open = () => openHost(t, at, env(at), '--allow-net')
  const host = await open()
  if (isAsked) await host.call('person.allow', { permissions: 'ask' })
  const add = async (is: string, what: object, at = host): Promise<number> => (await at.call(`${is}.add`, what)).id
  const wren = await add('companion', { name: 'Wren', nature: 'Few words.' })
  const kai = await add('companion', { name: 'Kai', nature: 'Counts twice.' })
  const role = (maker: string, more: object = {}, at = host) => add('role', { name: `writes with ${maker}`, work: 'Write what the house is told.', maker, ...more }, at)
  const dinner = await add('project', { name: 'dinner', rules: 'It is for the whole house.' })
  return { at, open, host, wren, kai, role, dinner, log: () => lines(at('log.jsonl')) }
}

type Host = Awaited<ReturnType<typeof openHost>>
const seatOf = (seats: { id: number; name: string }[], name: string) => seats.find((seat) => seat.name === name)!.id
/** What was said in the room first that is like that. Where nothing is for so long, it fails with what there is in the room by then. */
const said = async (host: Host, room: number, text: RegExp, ms = 30_000) => {
  for (const deadline = Date.now() + ms; ; await new Promise((next) => setTimeout(next, 50))) {
    const { said, seats } = await host.call('room.read', { room }), found = said.find((one: any) => text.test(one.text))
    if (found) return found
    if (Date.now() < deadline) continue
    const nameOf = (id: number) => seats.find((seat: any) => seat.id === id)?.name ?? 'the person'
    const there = said.map(({ from, text, stopped, failed, handed }: any) => `${nameOf(from)}: ${JSON.stringify(handed ?? text)}${stopped ? ' (stopped)' : failed ? ' (failed)' : ''}`)
    const atWork = seats.filter(({ since }: any) => since).map(({ name, waits }: any) => `(${name} ${waits ? 'waits for an account' : 'is at work'})`)
    throw new Error([`waited ${ms} ms for ${text}, and in the room there is`, ...there, ...atWork].join('\n  '))
  }
}

test('two makers write and check a notice, a step is asked about, and a killed host takes it up again', { timeout: 60_000 }, async (t) => {
  const { open, host: first, wren, kai, role, dinner, log, at } = await house(t, 'notice')
  const checks = await role('codex')
  const writes = await role('claude', { askFirst: kai })
  const { id: room, seats } = await first.call('room.open', { project: dinner, seats: [{ companion: wren, role: writes }, { companion: kai, role: checks }] })
  await first.call('room.say', { room, text: 'Write a notice for the dinner. Put it up.', to: [seatOf(seats, 'Wren')] })

  const asked = () => first.notices.findLast(({ method, params }) => method === 'person.waiting' && params.waiting.length)?.params.waiting[0]
  const waiting = await until('the question to reach the person', asked)
  assert.deepEqual([waiting.name, waiting.detail.command, waiting.detail.mayChange], ['Wren', 'put-up notice.txt', true])
  assert.match(waiting.notes[0].text, /rather leave it to them/)
  assert.equal(log().find((one) => one.asked).asked, 'Yes, the 3rd.')
  await first.kill()

  const second = await open()
  const [still] = (await second.call('person.waiting')).waiting
  assert.equal(still.seq, waiting.seq)
  const deny = still.options.find(({ label }: any) => label === 'Deny').id
  await second.call('person.answer', { question: still.seq, choice: deny })
  assert.equal((await said(second, room, /not up/)).text, 'Dinner on Saturday the 3rd. It is not up.')
  await second.call('room.say', { room, text: 'Check it, Kai.', to: [seatOf(seats, 'Kai')] })
  assert.equal((await said(second, room, /Checked/)).text, 'Checked: the day is right.')

  assert.ok(!log().some((one) => one.ran), 'what was refused is not done')
  assert.equal(log().filter((one) => one.asked).length, 1, 'Kai is asked once')
  assert.deepEqual((await second.call('person.waiting')).waiting, [], 'and so is the person')

  // What Kai decides is settled, and need not reach the person, though Kai says something before.
  await second.call('room.say', { room, text: 'Water the plants.', to: [seatOf(seats, 'Wren')] })
  await said(second, room, /^They are watered\.$/)
  assert.equal((await second.call('room.read', { room })).asked.at(-1).answer, 'Allow\nThey are dry.')
  assert.ok(second.notices.some(({ method, params }) => method === 'room.writing' && params.room === room))
  await second.close()
  assert.deepEqual(lines(at('watch.jsonl')).flatMap((line) => line.refused ?? []), [])
})

test('where nobody has said what they may do they do it without a word, and one that never asks works all the same, but whoever still has to ask goes on in its place', { timeout: 60_000 }, async (t) => {
  const { host, wren, kai, role, log } = await house(t, 'unsaid', false)
  const allowed = async () => { const { permissions, permissionsChosen } = await host.call('cast.list'); return [permissions, permissionsChosen] }
  assert.deepEqual(await allowed(), ['full-access', false])
  const { id: room, seats } = await host.call('room.open', { seats: [{ companion: wren, role: await role('claude') }, { companion: kai, role: await role('codex') }] }), seat = seatOf(seats, 'Wren')
  const say = (text: string) => host.call('room.say', { room, text, to: [seat] })
  await say('Write a notice for the dinner. Put it up.')
  await said(host, room, /It is up\.$/)
  assert.ok(!host.notices.some(({ method, params }) => method === 'person.waiting' && params.waiting.length))

  await host.call('person.allow', { permissions: 'ask' })
  assert.deepEqual(await allowed(), ['ask', true])
  const stays = async () => (await host.call('room.read', { room })).seats.find(({ id }: any) => id === seat).stays, by = () => log().findLast(({ heard }) => heard).agent
  await host.call('room.choose', { seat, maker: 'pi' })
  await say('What day is the dinner?')
  await said(host, room, /the 3rd\.$/)
  assert.deepEqual([await stays(), by()], [true, 'claude'])
  await host.call('room.choose', { seat, maker: 'pi', permissions: 'full-access' })
  await say('Check it.')
  await said(host, room, /^Checked/)
  assert.deepEqual([await stays(), by()], [undefined, 'pi'])

  // Whoever comes later may do no more than the person said for all who are there, and for others it is as it was.
  const comes = async (room: number, more: object = {}) => {
    const { seat: id } = await host.call('room.bring', { room, role: await role('claude', more) })
    return (await host.call('room.read', { room })).seats.find((one: any) => one.id === id).choice
  }
  const { id: strict } = await host.call('room.open', { seats: [{ companion: wren, role: await role('claude'), choice: { permissions: 'accept-edits' } }] })
  await host.call('person.allow', { permissions: 'full-access' })
  assert.deepEqual([await comes(strict), await comes(strict, { permissions: 'ask' }), await comes(room)], [{ permissions: 'accept-edits' }, undefined, undefined])
  await host.call('person.allow', { permissions: 'ask' })

  // A role can be its own, whatever the person says for everybody.
  const { id: other } = await host.call('room.open', { seats: [{ companion: wren, role: await role('pi') }] })
  await host.call('room.say', { room: other, text: 'What day is the dinner?' })
  await said(host, other, /^Dinner on Saturday/)
  assert.deepEqual(log().filter(({ agent }) => agent === 'pi').length, 2)
  await host.close()
})

test('a convention told to one maker\'s agent is used by the next one\'s, and after a correction only the new one is', { timeout: 60_000 }, async (t) => {
  const { host, wren, role, dinner, log } = await house(t, 'convention')
  const matter = async (maker: string) => (await host.call('room.open', { project: dinner, seats: [{ companion: wren, role: await role(maker) }] })).id
  const first = await matter('claude')
  await host.call('room.say', { room: first, text: 'From now on, dates in full.' })
  await said(host, first, /I will/)
  const isFollowed = ({ method, params }: { method: string; params: any }) => method === 'room.changed' && params.seats.some(({ session, since }: any) => session && since)
  assert.ok(host.notices.some(isFollowed), 'a window can follow the work while it is under way')

  const second = await matter('grok')
  await host.call('room.say', { room: second, text: 'Write a notice for the dinner.' })
  await said(host, second, /Dinner on Saturday, 3 January 2026/)
  await host.call('room.say', { room: second, text: 'No, dates short after all.' })
  await said(host, second, /I will/)
  assert.match(log().filter((one) => one.remember)[1].remember, /Not kept yet.*\n\[\d+\] Write dates in full/)

  const third = await matter('codex')
  await host.call('room.say', { room: third, text: 'Write a notice for the dinner.' })
  await said(host, third, /Dinner on Sat 3 Jan/)

  const { memories } = await host.call('memory.history', { project: dinner })
  const [before, now] = memories
  assert.deepEqual([before.text, before.heardFrom, before.by, before.replacedBy], ['Write dates in full.', 'the person', 'Wren', now.id])
  assert.deepEqual([now.text, now.until], ['Write dates short.', undefined])
  await host.call('memory.end', { project: dinner, id: now.id })
  await host.call('room.say', { room: third, text: 'Check it.' })
  await said(host, third, /Checked/)
  assert.match(log().at(-1).heard, /None of it holds any more:\n\[\d+\] Write dates short\.\n\n/)
  await host.close()
})

test('one whose account does not let it judge for itself asks every time and works, in a new conversation and in one that is there', { timeout: 60_000 }, async (t) => {
  const { open, host: first, wren, role, log } = await house(t, 'no-auto')
  const { id: room, seats: [{ id: seat }] } = await first.call('room.open', { seats: [{ companion: wren, role: await role('copilot', { permissions: 'auto' }) }] })
  const says = async (host: Host, text: string, where = room) => {
    const before = log().length
    await host.call('room.say', { room: where, text })
    await until('it to hear that', () => log().length > before || host.notices.find(({ params }) => params.message?.failed))
    while ((await host.call('room.read', { room: where })).seats[0].since) await new Promise((next) => setTimeout(next, 20))
  }
  await says(first, 'Write a notice for the dinner.')
  await says(first, 'Check it.')
  await first.close()

  // Opened again, Daoris knows nothing of it, and Orca looks only as a conversation begins. It is found as the agent starts, or at once
  // where one is there already.
  for (const isThere of [false, true]) {
    const host = await open(), offers = async () => (await host.call('makers.list')).find(({ agent }: any) => agent === 'copilot').permissions
    assert.ok((await offers()).includes('auto'))
    if (isThere) {
      await host.call('room.choose', { seat, permissions: 'ask' })
      await says(host, 'Check it.')
      await host.call('room.choose', { seat })
    }
    await says(host, 'What day is the dinner?')
    assert.deepEqual((await host.call('room.read', { room })).said.filter(({ failed }: any) => failed), [])
    assert.deepEqual(host.notices.findLast(({ method }) => method === 'makers.changed')?.params.makers, await host.call('makers.list'))
    assert.ok(!(await offers()).includes('auto'), 'nobody is offered what there is not')
    // It is told once, and again only where the person chose anew.
    const { items } = await host.call('agentSession.history', { sessionId: (await host.call('room.read', { room })).seats[0].session })
    assert.equal(items.filter(({ itemId }: any) => itemId.includes('auto-permission-fallback')).length, isThere ? 2 : 1)
    await host.close()
  }
  assert.deepEqual(log().map(({ mode }) => mode), Array(5).fill('off'))

  // One who goes there and comes back has it again, and so has everybody else with that maker.
  const host = await open(), { id: other, seats: [{ id: theirs }] } = await host.call('room.open', { seats: [{ companion: wren, role: await role('claude', { permissions: 'auto' }, host) }] })
  for (const maker of ['claude', 'copilot', 'claude']) {
    await host.call('room.choose', { seat: theirs, maker })
    await says(host, 'What day is the dinner?', other)
  }
  assert.deepEqual(log().slice(-3).map(({ agent, mode }) => [agent, mode]), [['claude', 'auto'], ['copilot', 'off'], ['claude', 'auto']])
  assert.ok((await host.call('makers.list')).find(({ agent }: any) => agent === 'claude').permissions.includes('auto'))
  await host.close()
})

test('an agent that did not start knows who it is once it does, and all that was said', { timeout: 60_000 }, async (t) => {
  const { at, host, wren, role, log } = await house(t, 'broken')
  writeFileSync(at('broken'), '')
  const { id: room } = await host.call('room.open', { seats: [{ companion: wren, role: await role('codex') }] })
  await host.call('room.say', { room, text: 'Write a notice for the dinner.' })
  await until('the failure', () => host.notices.find(({ params }) => params.message?.failed))
  rmSync(at('broken'))
  await host.call('room.say', { room, text: 'It is installed now.' })
  await said(host, room, /Dinner on Saturday/)
  assert.match(log()[0].heard, /Who you are: Wren[^]*Write a notice for the dinner\.[^]*It is installed now\.$/)

  // So with one that takes over. It is told all the same from whom, and of the failure once.
  const [{ id: seat }] = (await host.call('room.read', { room })).seats
  writeFileSync(at('broken'), '')
  await host.call('room.choose', { seat, maker: 'claude' })
  await host.call('room.say', { room, text: 'Check it.' })
  const { params: { message: { text: why } } } = await until('the second failure', () => host.notices.filter(({ params }) => params.message?.failed)[1])
  rmSync(at('broken'))
  await host.call('room.say', { room, text: 'What day is the dinner?' })
  await until('it to have answered', () => host.notices.filter(({ params }) => /^Dinner on Sat/.test(params.message?.text)).length === 2)
  const [handed] = await handings(host, room), { agent, heard, folders } = log()[1]
  assert.deepEqual([agent, handed.from, handed.to, heard.split(why).length], ['claude', 'codex', 'claude', 2])
  assert.ok(folders.includes(dirname(handed.file)), 'Claude may read what it was given')
  await host.close()
})

for (const [maker, next] of [['claude', 'codex'], ['codex', 'claude']] as const) test(`what ${maker} may do is what the person said last, also while its agent is still starting and as ${next}'s takes over, and words it was stopped before are told once`, { timeout: 60_000 }, async (t) => {
  const { at, host, wren, role, log } = await house(t, `starting-${maker}`)
  const { id: room, seats: [{ id: seat }] } = await host.call('room.open', { seats: [{ companion: wren, role: await role(maker, { permissions: 'full-access' }) }] })
  const say = (text: string) => host.call('room.say', { room, text }), modes = () => log().map(({ agent, mode }) => [agent, /bypass|danger/i.test(mode)])
  const wait = (time: number) => new Promise((next) => setTimeout(next, time))
  writeFileSync(at('held'), '')
  await say('Write a notice for the dinner.')
  await wait(1_000)
  await host.call('room.choose', { seat, permissions: 'ask' })
  rmSync(at('held'))
  await said(host, room, /Dinner on Saturday/)

  const seated = async () => (await host.call('room.read', { room })).seats[0]
  const takesOver = async (who: string) => { while ((await seated()).maker !== who) await wait(5) }
  const rests = async () => { while ((await seated()).since) await wait(20) }
  for (const [who, before, after] of [[next, 'full-access', 'ask'], [maker, 'ask', 'full-access']]) {
    await host.call('room.choose', { seat, maker: who, permissions: before })
    await say('What day is the dinner?')
    // Orca takes no change of a conversation from here until the agent is there.
    await takesOver(who!)
    await host.call('room.choose', { seat, maker: who, permissions: after })
    await rests()
  }
  assert.deepEqual(modes(), [[maker, false], [next, false], [maker, true]])

  // The second time its program is there, and Orca has not put it to the conversation yet.
  for (const [who, after] of [[next, 1_000], [maker, 60]] as const) {
    writeFileSync(at('held'), '')
    await host.call('room.choose', { seat, maker: who })
    await say(`Wait ${after}.`)
    await takesOver(who)
    await wait(after)
    await host.call('room.stop', { seat })
    await rests()
    // And said and stopped once more before that program is out of the way.
    await say(`Check it, ${after}.`)
    await wait(30)
    await host.call('room.stop', { seat })
    await rests()
    rmSync(at('held'))
    await say('What day is the dinner?')
    await rests()
    const since = log().filter(({ heard }) => heard?.includes(`Wait ${after}.`)), [{ agent, heard }] = since
    assert.deepEqual([since.length, agent, heard.split(`Wait ${after}.`).length, heard.split(`Check it, ${after}.`).length], [1, who, 2, 2])
  }
  await host.close()
})

test('one of a room that the person speaks to first after a restart has the room\'s tools', { timeout: 60_000 }, async (t) => {
  const { open, host: first, wren, role, log } = await house(t, 'spoken-to')
  const { id: room } = await first.call('room.open', { seats: [{ companion: wren, role: await role('codex') }] })
  await first.call('room.say', { room, text: 'Write a notice for the dinner.' })
  await said(first, room, /Dinner on Saturday/)
  await first.close()

  const second = await open()
  const { seats } = await second.call('room.read', { room })
  await second.call('agentSession.send', { sessionId: seats[0].session, text: 'What day is the dinner?' })
  await until('it to hear that', () => log().length === 2)
  assert.deepEqual(log()[1].tools, ['daoris'])
  await second.call('room.say', { room, text: 'I like dates in full.' })
  await said(second, room, /I will/)
  await second.close()
})

test('a role names its model and says what the work is, and what is changed of either holds from the next words in the same conversation, told once', { timeout: 60_000 }, async (t) => {
  const { host, wren, role, log } = await house(t, 'model')
  const { id: room } = await host.call('room.open', { seats: [{ companion: wren, role: await role('codex', { model: 'mini' }) }] })
  const session = async () => (await host.call('room.read', { room })).seats[0].session
  await host.call('room.say', { room, text: 'Write a notice for the dinner.' })
  await said(host, room, /Dinner on Saturday/)
  const before = await session()

  const [{ id }] = (await host.call('cast.list')).roles
  // One that is not listed is for the agent to take or refuse: a list can be old, or another project's.
  await host.call('role.change', { id, model: 'newer', work: 'Check what others write.' })
  await host.call('companion.change', { id: wren, nature: 'Many words.' })
  for (const [text, answer] of [['Check it.', /Checked/], ['What day is the dinner?', /Dinner on Saturday the 3rd\.$/]] as const) {
    await host.call('room.say', { room, text })
    while (log().length < (text === 'Check it.' ? 2 : 3)) await new Promise((next) => setTimeout(next, 20))
    await said(host, room, answer)
  }
  assert.equal(await session(), before)
  assert.deepEqual(log().map(({ model }) => model), ['mini', 'newer', 'newer'])
  assert.match(log()[0].heard, /^# Your work here[^]*Write what the house is told\.[^]*Few words\./)
  assert.match(log()[1].heard, /^This is new since you were last told[^]*Check what others write\.[^]*Many words\.[^]*the person: Check it\.$/)
  assert.equal(log()[2].heard, 'the person: What day is the dinner?')
  await host.close()
})

test('how hard one is to think is kept as the person chose it, and counts for nothing with a model that turns out to have no such level', { timeout: 60_000 }, async (t) => {
  const { host, wren, role } = await house(t, 'levels', false)
  const { id: room, seats: [{ id: seat }] } = await host.call('room.open', { seats: [{ companion: wren, role: await role('copilot'), choice: { model: 'stand/in', effort: 'high' } }] })
  /** What the person chose, and how hard its agent thought about these words. */
  const thinks = async (text: string, answer: RegExp) => {
    await host.call('room.say', { room, text })
    await said(host, room, answer)
    const { seats: [{ session, choice }] } = await host.call('room.read', { room })
    return [choice.effort, (await host.call('agentSession.options', { sessionId: session })).effort]
  }
  assert.deepEqual(await thinks('Write a notice for the dinner.', /Dinner on Saturday/), ['high', 'high'])
  // Chosen before its maker said what this one can do.
  await host.call('room.choose', { seat, model: 'stand/mini', effort: 'high' })
  await until('its levels', async () => (await host.call('agentSession.modelCatalog', { agent: 'copilot', model: 'stand/mini', waitForListing: true })).models.find(({ id }: any) => id === 'stand/mini')?.efforts)
  assert.deepEqual(await thinks('Check it.', /Checked/), ['high', 'low'])
})

for (const maker of ['claude', 'codex']) test(`what the person chooses for one room holds there from ${maker}'s next turn, in the same conversation, and a picture is shown to it`, { timeout: 60_000 }, async (t) => {
  const { host, wren, role, log } = await house(t, `choice-${maker}`)
  const does = await role(maker)
  const { id: room, seats: [{ id: seat }] } = await host.call('room.open', { seats: [{ companion: wren, role: does, choice: { effort: 'low' } }] })
  const now = async () => (await host.call('cast.list')).rooms[0]
  await host.call('room.say', { room, text: 'Write a notice for the dinner.' })
  await said(host, room, /Dinner on Saturday/)
  const { seats: [{ session }] } = await now()
  await until('the title', () => host.notices.some(({ method, params }) => method === 'room.changed' && params.title === 'About Write a notice'))

  // Chosen in the middle of a turn, it holds from the next, however long that one is.
  await host.call('room.say', { room, text: 'Look it up, at length.' })
  const [{ seq, options }] = (await until('the person to be asked', () => host.notices.find(({ method, params }) => method === 'person.waiting' && params.waiting.length))).params.waiting
  await host.call('room.choose', { seat, effort: 'high' })
  await host.call('person.answer', { question: seq, choice: options.find(({ label }: any) => /Deny|Reject/.test(label)).id })
  await said(host, room, /refused$/)

  await host.call('room.choose', { seat, model: 'mini', effort: 'high', permissions: 'full-access' })
  const files = [(await host.call('file.keep', { name: 'table.png', base64: Buffer.from('not much of a picture').toString('base64') })).path, (await host.call('file.keep', { name: 'guests.txt', from: import.meta.filename })).path]
  assert.equal(readFileSync(files[1]!, 'utf8'), readFileSync(import.meta.filename, 'utf8'))
  await host.call('room.say', { room, text: 'Check it.', files })
  assert.deepEqual((await said(host, room, /Check it/)).files, files)
  await said(host, room, /Checked/)
  assert.deepEqual(log().map(({ model, effort, pictures }) => [model, effort, pictures]), [['stand-in', 'low', 0], ['stand-in', 'low', 0], ['mini', 'high', 1]])
  const thought = (await host.call('agentSession.spent', { sessionId: session })).replies.map(({ effort }: any) => effort)
  assert.deepEqual([thought.at(-1), new Set(thought.slice(0, -1))], ['high', new Set(['low'])])
  assert.ok(log()[2].heard.endsWith(`Check it.\n[Shown with this: table.png]\n[A file that came with this: ${files[1]}]`))
  const { seats: [after] } = await now()
  assert.deepEqual([after.session, after.choice], [session, { model: 'mini', effort: 'high', permissions: 'full-access' }])
  const { model, effort, permission } = await host.call('agentSession.options', { sessionId: session })
  assert.deepEqual([model, effort, permission], ['mini', 'high', 'full-access'])

  const may = async () => (await host.call('agentSession.options', { sessionId: session })).permission
  await host.call('room.choose', { seat, model: 'mini' })
  assert.equal(await may(), 'ask', 'as the person says for everybody')
  await host.call('person.allow', { permissions: 'full-access' })
  assert.equal(await may(), 'full-access', 'and as they say then')

  // In the middle of a turn the agent goes on as it was let, and the conversation says so.
  await host.call('room.say', { room, text: 'Take your time.' })
  await until('it to be at it', () => log().length === 4)
  await host.call('room.choose', { seat, permissions: 'ask' })
  const isTold = async () => (await host.call('agentSession.history', { sessionId: session })).items.some(({ body }: any) => body.providerFrame?.kind === 'notice:permission-next-message')
  while (!(await isTold())) await new Promise((next) => setTimeout(next, 50))
  assert.ok((await now()).seats[0].since, 'it is not stopped for that')
  // The next words are where that turn ends, as any words in the middle of one are, and nothing has failed.
  await host.call('room.say', { room, text: 'Check it.' })
  await until('it to have dealt with them', () => host.notices.filter(({ params }) => /Checked/.test(params.message?.text)).length === 2)
  assert.doesNotMatch(log().at(-1).mode, /bypass|danger/i)
  assert.ok(!host.notices.some(({ params }) => params.message?.failed))

  // What each maker's agent took is known of all of them, with how hard that one thought, chosen or not.
  const other = maker === 'claude' ? 'codex' : 'claude', told = () => host.notices.filter(({ params }) => /^Dinner on Sat/.test(params.message?.text)).length
  for (const choice of [{ maker: other }, { maker, effort: 'low' }]) {
    const before = told()
    await host.call('room.choose', { seat, ...choice })
    await host.call('room.say', { room, text: 'What day is the dinner?' })
    await until('it to have answered', () => told() > before)
  }
  const each = (await host.call('agentSession.spent', { sessionId: session })).replies.map(({ agent, effort }: any) => `${agent} ${effort}`)
  assert.deepEqual(each.filter((one: string, at: number) => one !== each[at - 1]), [`${maker} low`, `${maker} high`, `${other} low`, `${maker} low`])
  await host.close()
})

test('words that are to wait are said once the agent is done, and what it left running is told of until it is stopped', { timeout: 60_000 }, async (t) => {
  const { host, wren, role, log } = await house(t, 'later')
  const { id: room, seats: [{ id: seat }] } = await host.call('room.open', { seats: [{ companion: wren, role: await role('claude') }] })
  const changed = () => host.notices.findLast(({ method }) => method === 'room.changed')?.params
  await host.call('room.say', { room, text: 'Take your time.' })
  await until('the agent to be at it', () => log().length === 1)
  for (const text of ['In blue.', 'Keep the oven on.']) await host.call('room.say', { room, text, later: true })
  const [{ id }] = changed().queue
  assert.equal((await host.call('room.takeBack', { room, id })).was.text, 'In blue.')
  await host.call('room.stop', { seat })
  await until('it to have stopped', () => host.notices.find(({ params }) => params.message?.stopped))
  assert.deepEqual([changed().queue.length, log().length], [1, 1])

  const { session } = changed().seats[0]
  await host.call('agentSession.subscribe', { sessionId: session })
  await host.call('room.sayNow', { room, id: changed().queue[0].id })
  await said(host, room, /It is on/)
  assert.deepEqual(changed().queue, [])
  const beside = () => host.beside.get(session)?.children?.map(({ kind, description, state, stoppable }: any) => ({ kind, description, state, stoppable }))
  await until('the command to be told of', () => beside()?.length)
  assert.deepEqual(beside(), [{ kind: 'command', description: 'oven --watch', state: 'working', stoppable: true }])
  await host.call('room.choose', { seat, maker: 'codex' })
  await host.call('room.say', { room, text: 'What day is the dinner?' })
  await new Promise((next) => setTimeout(next, 500))
  assert.equal(log().length, 2, 'they wait for the next one')
  await host.call('room.choose', { seat })
  await said(host, room, /Dinner on Saturday/)
  assert.deepEqual([log().length, log()[2].agent, beside()?.length], [3, 'claude', 1], 'who has them after all, with its command still going')
  await host.call('room.choose', { seat, maker: 'codex' })
  await host.call('room.say', { room, text: 'Check it.' })
  await host.call('agentSession.stopTask', { sessionId: session, taskId: host.beside.get(session).children[0].providerId })
  await until('the command to be gone', () => !beside()?.length)
  // Stopped just before the next one would have begun, and spoken to again.
  await host.call('room.stop', { seat })
  await until('it to have stopped again', () => host.notices.filter(({ params }) => params.message?.stopped)[1])
  await host.call('room.say', { room, text: 'Check it.' })
  await said(host, room, /Checked/)
  assert.deepEqual([log().length, log()[3].agent], [4, 'codex'])
  await host.close()
})

test('an agent that goes on by itself is at work as if called on: it is seen, asks for leave, is taken up again after the host was killed, and what it says is heard', { timeout: 60_000 }, async (t) => {
  const { open, host: first, wren, kai, role, log } = await house(t, 'wakes')
  const { id: room, seats } = await first.call('room.open', { seats: [{ companion: wren, role: await role('claude', { askFirst: kai }) }, { companion: kai, role: await role('codex') }] })
  await first.call('room.say', { room, text: 'Heat the oven.', to: [seatOf(seats, 'Wren')] })
  await said(first, room, /It is on/)
  const asked = () => first.notices.findLast(({ method, params }) => method === 'person.waiting' && params.waiting.length)?.params.waiting[0]
  const { seq, detail, notes } = await until('leave to be asked for', asked)
  assert.deepEqual([detail.command, notes.length], ['ring the-bell', 1])
  assert.ok((await first.call('room.read', { room })).seats[0].since, 'it is at work')
  await first.kill()

  const second = await open()
  const [{ options }] = (await second.call('person.waiting')).waiting
  await second.call('person.answer', { question: seq, choice: options.find(({ label }: any) => label === 'Allow').id })
  await said(second, room, /^It is hot\.$/)
  assert.deepEqual((await second.call('room.read', { room })).said.map(({ text }: any) => text), ['Heat the oven.', 'It is on.', 'It is hot.'])
  assert.match(log().at(-1).heard, /in the middle of what you were doing by yourself/)
  await second.call('room.say', { room, text: 'Check it.', to: [seatOf(seats, 'Kai')] })
  await said(second, room, /Checked/)
  assert.match(log().at(-1).heard, /Wren: It is hot\./)
  await second.close()
})

test('what the person says to an agent that has gone on by itself gets in, and both are answered once', { timeout: 60_000 }, async (t) => {
  const { host, wren, role } = await house(t, 'wakes-spoken')
  const { id: room } = await host.call('room.open', { seats: [{ companion: wren, role: await role('claude') }] })
  await host.call('room.say', { room, text: 'Heat the oven.' })
  const [{ seq, options }] = (await until('leave to be asked for', () => host.notices.find(({ method, params }) => method === 'person.waiting' && params.waiting.length))).params.waiting
  await host.call('room.say', { room, text: 'Check it.' })
  await host.call('person.answer', { question: seq, choice: options.find(({ label }: any) => label === 'Deny').id })
  await said(host, room, /Checked/)
  assert.deepEqual((await host.call('room.read', { room })).said.map(({ text }: any) => text), ['Heat the oven.', 'It is on.', 'Check it.', 'It is hot. I did not ring.', 'Checked: I have not seen it.'])
  await host.close()
})

describe('an agent that goes on by itself', { concurrency: true, timeout: 60_000 }, () => {
  const waiting = (host: Host) => until('leave to be asked for', () => host.notices.findLast(({ method, params }) => method === 'person.waiting' && params.waiting.length)?.params.waiting[0])
  const allow = async (host: Host, { seq, options }: any) => host.call('person.answer', { question: seq, choice: options.find(({ label }: any) => label === 'Allow').id })
  const texts = async (host: Host, room: number) => (await host.call('room.read', { room })).said.map(({ text }: any) => text)

  for (const isEarly of [false, true]) test(`does so as who it was, though the seat is given to another maker, who takes over with the next words${isEarly ? ', also where those were said before it woke' : ''}`, async (t) => {
    const { host, wren, role, log } = await house(t, `wakes-former-${isEarly}`)
    const { id: room, seats: [{ id: seat }] } = await host.call('room.open', { seats: [{ companion: wren, role: await role('claude') }] })
    await host.call('room.say', { room, text: 'Heat the oven.' })
    await said(host, room, /It is on/)
    const { session } = (await host.call('room.read', { room })).seats[0]
    await host.call('room.choose', { seat, maker: 'codex', permissions: 'full-access' })
    if (isEarly) await host.call('room.say', { room, text: 'Check it.' })
    const leave = await waiting(host)
    assert.equal((await host.call('agentSession.options', { sessionId: session })).permission, 'ask', 'what the next is let do is not for it')
    if (!isEarly) await host.call('room.say', { room, text: 'Check it.' })
    await allow(host, leave)
    await said(host, room, /Checked/)
    assert.deepEqual(await texts(host, room), ['Heat the oven.', 'It is on.', 'Check it.', 'It is hot.', '', 'Checked: I have not seen it.'])
    assert.equal(log().at(-1).agent, 'codex')
    assert.match(log().at(-1).heard, /oven --until-hot: was left running, and is done\]/)
    assert.match(log().at(-1).heard, /Wren: It is hot\.[^]*That was what came before[^]*\n\nthe person: Check it\.$/)
    while ((await host.call('agentSession.options', { sessionId: session })).permission !== 'full-access') await new Promise((next) => setTimeout(next, 20))
    await host.close()
  })

  test('is heard to the end where it stops for a while in the middle of its words', async (t) => {
    const { host, wren, role } = await house(t, 'wakes-in-two')
    const { id: room } = await host.call('room.open', { seats: [{ companion: wren, role: await role('claude') }] })
    await host.call('room.say', { room, text: 'Drop the plate.' })
    await said(host, room, /is swept/)
    assert.deepEqual(await texts(host, room), ['Drop the plate.', 'It fell.', 'Half of it', 'is swept.'])
    await host.close()
  })

  test('after a turn that failed is at work all the same, and takes words again after that', async (t) => {
    const { host, wren, role } = await house(t, 'wakes-failed')
    const { id: room } = await host.call('room.open', { seats: [{ companion: wren, role: await role('claude') }] })
    await host.call('room.say', { room, text: 'Burn the pie.' })
    const leave = await waiting(host)
    await host.call('room.say', { room, text: 'Check it.' })
    await allow(host, leave)
    await said(host, room, /Checked/)
    assert.deepEqual(await texts(host, room), ['Burn the pie.', 'The oven is out of reach.', 'Check it.', 'It is hot.', 'Checked: I have not seen it.'])
    await host.close()
  })

  test('tells the room of it, and a colleague who asks before it has said a word only what they asked', async (t) => {
    const { at, host, wren, kai, role } = await house(t, 'wakes-asked')
    const { id: room, seats } = await host.call('room.open', { seats: [{ companion: wren, role: await role('codex') }, { companion: kai, role: await role('claude') }] })
    await host.call('room.say', { room, text: 'Warm the oven.', to: [seatOf(seats, 'Kai')] })
    await said(host, room, /It is on/)
    const kais = () => host.notices.findLast(({ method }) => method === 'room.changed')!.params.seats.find(({ name }: any) => name === 'Kai')
    await until('it to be seen at work again', () => kais().since)
    await host.call('room.say', { room, text: 'Who brings a dish?', to: [seatOf(seats, 'Wren')] })
    while (!(await host.call('room.read', { room })).asked.length) await new Promise((next) => setTimeout(next, 50))
    writeFileSync(at('go'), '')
    await said(host, room, /At six/)
    assert.deepEqual(await texts(host, room), ['Warm the oven.', 'It is on.', 'Who brings a dish?', 'It is warm.', 'At six.\n\nEverybody brings a dish.'])
    await host.close()
  })
})

/** What another maker's agent was given of what came before it, as the room tells it. */
const handings = async (host: Host, room: number) => (await host.call('room.read', { room })).said.flatMap(({ handed }: any) => handed ?? [])

for (const [from, to] of [['claude', 'codex'], ['claude', 'grok']] as const) test(`${from} is given on to ${to} halfway: it waits for what is still going, goes on with what was found and asked, and may do no more; and back`, { timeout: 60_000 }, async (t) => {
  const { at, open, host: first, wren, kai, role, log } = await house(t, `given-on-${to}`)
  const { id: room, seats } = await first.call('room.open', { seats: [{ companion: wren, role: await role(from, { permissions: 'accept-edits' }) }, { companion: kai, role: await role('codex') }] })
  const seat = seatOf(seats, 'Wren'), heard = (what: RegExp) => log().filter((one) => what.test(one.heard ?? ''))
  const say = (host: Host, text: string) => host.call('room.say', { room, text, to: [seat] })
  await say(first, 'Bake from the notes.')
  for (const [n, answer] of ['Deny', 'Allow'].entries()) {
    const { seq, options } = await until('leave to be asked for', () => first.notices.filter(({ method, params }) => method === 'person.waiting' && params.waiting.length)[n]?.params.waiting[0])
    await first.call('person.answer', { question: seq, choice: options.find(({ label }: any) => label === answer).id })
  }
  await until('Kai to be asked', () => heard(/Is it enough/).length)
  await say(first, 'Where are you?')
  await said(first, room, /^Half of it is there\.$/)
  const now = async (host: Host) => (await host.call('room.read', { room })).seats.find(({ id }: any) => id === seat)
  const { session } = await now(first), may = async (host: Host) => (await host.call('agentSession.options', { sessionId: session })).permission
  await first.call('agentSession.subscribe', { sessionId: session })
  const going = () => first.beside.get(session)?.children?.find(({ settledAt }: any) => settledAt === undefined)
  await until('the command to be seen', going)

  await first.call('room.choose', { seat, maker: to })
  assert.deepEqual([(await first.call('room.handing', { seat, maker: to })).permission, await may(first)], ['ask', 'accept-edits'])
  // Both whom the words are for and what that one may do are thought better of while they wait.
  await first.call('room.choose', { seat, maker: 'opencode', permissions: 'full-access' })
  await say(first, 'Finish it.')
  await new Promise((next) => setTimeout(next, 1_000))
  assert.deepEqual([heard(/Finish it/).length, (await now(first)).maker, await may(first)], [0, from, 'accept-edits'], 'not while the command is still going')
  await first.call('room.choose', { seat, maker: to })
  await first.call('agentSession.stopTask', { sessionId: session, taskId: going().providerId })
  await said(first, room, /as soon as Kai has answered/)
  assert.deepEqual([(await now(first)).session, (await now(first)).maker, await may(first)], [session, to, 'ask'])

  const [{ heard: whole, agent, tools }] = heard(/Finish it/) as [any]
  assert.deepEqual([agent, tools], [to, ['daoris']])
  for (const once of ['the person (to Wren): Bake from the notes.', 'Eggs, a dozen.', 'Wren: Half of it is there.', '- Kai: Is it enough for twelve?', 'Who you are: Wren']) assert.equal(whole.split(once).length, 2, once)
  const [given] = await handings(first, room)
  assert.deepEqual([given.from, given.to, given.steps, given.shortened, given.lost, given.unknown, given.out], [from, to, 6, [], [], ['Bash oven --watch'], 1])
  assert.match(whole, /\[Bash taste --all: not done, leave was refused\][^]*\[Bash taste --all: done\][^]*\[Bash oven --watch: was left running, and was stopped before it was done/)
  const kept = readFileSync(given.file, 'utf8')
  assert.ok(whole.includes(given.file) && kept.includes('Sugar, one cup.'))
  await first.close()

  const second = await open()
  writeFileSync(at('go'), '')
  await said(second, room, /^Baked for twelve\.$/)
  assert.equal((await second.call('room.read', { room })).asked.length, 1, 'Kai is asked once')
  await second.call('room.choose', { seat })
  await say(second, 'How is it going?')
  await said(second, room, /from the beginning/)
  const back = log().at(-1)
  assert.deepEqual([back.agent, back.mode], [from, 'acceptEdits'], 'what the person lets it do holds from its first turn')
  assert.match(back.heard, /Eggs, a dozen\.[^]*Kai: Plenty\.[^]*Wren: Baked for twelve\.[^]*How is it going\?$/)
  while ((await may(second)) !== 'accept-edits') await new Promise((next) => setTimeout(next, 20))
  assert.equal(readFileSync(given.file, 'utf8'), kept, 'what one was given stays as it was then')
  await second.close()
})

for (const to of ['codex', 'claude', 'grok']) test(`a long room goes over to a model of ${to}'s that holds little: once that is known it is measured first, and what is cut stands whole in the file`, { timeout: 60_000 }, async (t) => {
  const { at, host, wren, role, log } = await house(t, `given-less-${to}`)
  const from = to === 'claude' ? 'codex' : 'claude'
  const { id: room, seats: [{ id: seat }] } = await host.call('room.open', { seats: [{ companion: wren, role: await role(from) }] })
  // Of so long a one Orca keeps no more than the beginning and the end.
  const book = to === 'grok' ? 'Read the older book.' : 'Read the old book.'
  await host.call('room.say', { room, text: book })
  await said(host, room, /^It is long\.$/)
  await host.call('room.choose', { seat, maker: to, model: to === 'grok' ? 'stand/mini' : 'mini' })
  await host.call('room.say', { room, text: 'What day is the dinner?' })
  await said(host, room, /Dinner on Saturday/)
  const given = await handings(host, room), { heard } = log().at(-1)
  const [last] = given.slice(-1)
  assert.deepEqual([given.length, last.shortened.length], [to === 'grok' ? 1 : 2, 1], 'nobody had said how much it holds')
  assert.ok(heard.includes(`the person: ${book}`) && heard.includes('The first line.') && heard.length < 6_000)
  assert.ok(readFileSync(last.file, 'utf8').split('Then it goes on.').length > 1_500)
  assert.deepEqual([last.lost.length, /only its beginning and its end were kept/.test(heard)], to === 'grok' ? [1, true] : [0, false])
  // Claude asks leave to read a file anywhere else.
  if (to === 'claude') assert.ok(log().at(-1).folders.includes(dirname(last.file)))
  assert.deepEqual((await host.call('room.read', { room })).said.filter(({ failed }: any) => failed), [])

  if (to !== 'grok') {
    await until('it to be said how much it holds', () => existsSync(at('data', 'windows.json')) && readFileSync(at('data', 'windows.json'), 'utf8').includes('4000'))
    for (const choice of [{ maker: from }, { maker: to, model: 'mini' }]) {
      await host.call('room.choose', { seat, ...choice })
      const { length } = log()
      await host.call('room.say', { room, text: 'Check it.' })
      await until('it to be answered', () => log().length > length && host.notices.filter(({ params }) => /Checked/.test(params.message?.text)).length === (choice.model ? 2 : 1))
    }
    assert.deepEqual((await handings(host, room)).slice(given.length).map(({ to, holds }: any) => [to, holds]), [[from, undefined], [to, 4_000]])
  }
  await host.close()
})

test('a long talk goes over to a model that holds a quarter of it: it is given less until it fits, and every one of the person\'s words is still there', { timeout: 60_000 }, async (t) => {
  const { host, wren, role, log } = await house(t, 'given-least')
  const BEDS = `${'🌱'.repeat(150)}${'and what to plant in it. '.repeat(130)}`
  const { id: room, seats: [{ id: seat }] } = await host.call('room.open', { seats: [{ companion: wren, role: await role('claude') }] })
  const checked = () => host.notices.filter(({ params }) => /Checked/.test(params.message?.text)).length
  for (let n = 1; n <= 16; n++) {
    await host.call('room.say', { room, text: `Bed ${n}. We talked ${BEDS} Check it.` })
    while (checked() < n) await new Promise((next) => setTimeout(next, 10))
  }
  await host.call('room.choose', { seat, maker: 'codex', model: 'mini' })
  await host.call('room.say', { room, text: 'What day is the dinner?' })
  // What is said while it finds out how much fits is not lost.
  while (!(await handings(host, room)).length) await new Promise((next) => setTimeout(next, 10))
  await host.call('room.say', { room, text: 'Check it.' })
  await said(host, room, /Dinner on Saturday/)
  await until('the rest to be answered', () => checked() === 17)
  const { heard } = log().find((one) => one.agent === 'codex')
  for (let n = 1; n <= 16; n++) assert.ok(heard.includes(`the person: Bed ${n}. We talked`))
  assert.ok(heard.isWellFormed(), 'no letter is cut in half')
  assert.ok((await handings(host, room)).length > 2)

  // What cannot be made to fit is told as that, and is not in the way of what comes next.
  await host.call('room.say', { room, text: 'Many words. '.repeat(2_000) })
  assert.match((await until('it to be told', () => host.notices.find(({ params }) => params.message?.failed))).params.message.text, /than this model holds/)
  await host.call('room.say', { room, text: 'Check it.' })
  await until('it to be answered', () => checked() === 18)
  await host.close()
})

test('what one is taught goes along to another project and another maker, and is gone once the person takes it back', { timeout: 60_000 }, async (t) => {
  const { host, wren, role, dinner } = await house(t, 'taught')
  const matter = async (maker: string, project?: number) => (await host.call('room.open', { project, seats: [{ companion: wren, role: await role(maker) }] })).id
  const first = await matter('claude', dinner)
  const { seq } = await host.call('room.say', { room: first, text: 'Say it first.' })
  await said(host, first, /^I will\.$/)

  const other = await matter('codex')
  const ask = async (answer: RegExp) => {
    await host.call('room.say', { room: other, text: 'How is it going?' })
    await said(host, other, answer)
  }
  await ask(/^Done, and here is the rest/)
  const [kept] = (await host.call('memory.history', { companion: wren })).memories
  const { person } = await host.call('cast.list')
  assert.deepEqual([kept.heardFrom, kept.from], ['the person', { room: first, by: person, text: 'Say it first.' }])
  assert.equal(Number(kept.message), seq)
  // Put another way by the person, it is still what they said there. Taken back, it holds no more, and why stays on record.
  const { kept: id } = await host.call('memory.keep', { companion: wren, text: 'Says how it came out first.', message: seq, replaces: [kept.id] })
  await host.call('memory.end', { companion: wren, id, why: 'Not any more.' })
  await ask(/from the beginning/)
  const [before, now] = (await host.call('memory.history', { companion: wren })).memories
  assert.deepEqual([before.replacedBy, now.by, now.from.text, now.whyEnded, !!now.until], [id, 'the person', 'Say it first.', 'Not any more.', true])
  await host.close()
})

for (const [begin, note] of [['Keep the oven on.', ''], ['Light the oven.', 'It went out.\n\n']] as const) test(`words said just as an agent takes note by itself of what a restart cut off are answered in the room, once, ${note ? 'with what it says of it' : 'and the note is not heard of'}`, { timeout: 60_000 }, async (t) => {
  const { open, host: first, wren, role } = await house(t, `notes-${note.length}`)
  const { id: room, seats: [{ id: seat }] } = await first.call('room.open', { seats: [{ companion: wren, role: await role('claude') }] })
  await first.call('room.say', { room, text: begin })
  const { text: done } = await said(first, room, /^It is (on|lit)/)
  await first.close()

  const second = await open()
  await second.call('room.say', { room, text: 'What day is the dinner?' })
  await until('it to be done', () => second.notices.findLast(({ method }) => method === 'room.said')?.params.message.from === seat)
  await new Promise((next) => setTimeout(next, 500))
  assert.deepEqual((await second.call('room.read', { room })).said.map(({ text }: any) => text), [begin, done, 'What day is the dinner?', `${note}Dinner on Saturday the 3rd.`])
  await second.close()
})

describe('an account used up in the middle of a turn', { concurrency: true, timeout: 100_000 }, () => {
  const ONE = 'one@example.invalid'
  const TWO = 'two@example.invalid'
  const HOUR = 3_600_000
  /** Wren in a room, with these accounts of the maker's, told to write a notice. */
  async function begin(t: TestContext, name: string, agent: string, limits: () => Limits) {
    const rig = await house(t, `${name}-${agent}`)
    const until = limits()
    for (const email of Object.keys(until)) await addAccount(rig.host, rig.at, agent, email)
    limit(rig.at, limits())
    const role = await rig.role(agent)
    const { id: room, seats } = await rig.host.call('room.open', { seats: [{ companion: rig.wren, role }] })
    await rig.host.call('room.say', { room, text: 'Write a notice for the dinner.' })
    return { ...rig, wrens: role, room, seat: seats[0].id }
  }
  const waits = (host: Host) => host.notices.findLast(({ method }) => method === 'room.waits')?.params.waits
  const failures = (host: Host) => host.notices.filter(({ params }) => params.message?.failed)
  const seconds = (at: number) => Math.ceil(at / 1000) * 1000

  for (const agent of ['claude', 'codex']) test(`${agent}: the next one that is signed in goes on, and the room hears one answer`, async (t) => {
    const { host, room, log } = await begin(t, 'next', agent, () => ({ [ONE]: Date.now() + HOUR, [TWO]: 'signed out', 'three@example.invalid': 0 }))
    assert.equal((await said(host, room, /Dinner/)).text, 'Let me see.\n\nDinner on Saturday the 3rd.')
    assert.deepEqual(failures(host), [])
    assert.equal(log().filter(({ heard }) => /Write a notice/.test(heard)).length, 1)
    await host.close()
  })

  for (const agent of ['claude', 'codex']) test(`${agent}: with none that is signed in, the room says as whom to sign in, and goes on when told to`, async (t) => {
    const { at, host, room } = await begin(t, 'nobody', agent, () => ({ [ONE]: Date.now() + HOUR, [TWO]: 'signed out' }))
    const failed = await until('it to be said', () => failures(host)[0], 25_000)
    assert.match(failed.params.message.text, /^Sign in to two@example\.invalid again: The agent is not signed in/)
    limit(at, {})
    await addAccount(host, at, agent, TWO, (await makerOf(host, agent)).accounts.find(({ email }: any) => email === TWO).accountId)
    await host.call('room.say', { room, text: 'Go on.' })
    await said(host, room, /Dinner on Saturday/)
    assert.equal(failures(host).length, 1)
    await host.close()
  })

  for (const next of ['grok', 'pi']) test(`nobody waits for room on it once the seat is ${next}'s, who goes on at the next words`, async (t) => {
    const { host, room, seat, wrens, log } = await begin(t, `former-${next}`, 'codex', () => ({ [ONE]: Date.now() + HOUR }))
    await until('it to wait', () => waits(host))
    await host.call('role.change', { id: wrens, maker: next })
    if (next === 'pi') {
      // One that never asks is not given what still has to be asked about. So that waits on, until the person lets go of asking.
      assert.ok(waits(host) && (await host.call('room.read', { room })).seats[0].stays)
      await host.call('room.choose', { seat, permissions: 'full-access' })
    }
    await until('it to have stopped', () => host.notices.find(({ params }) => params.message?.stopped), 5_000)
    await assert.rejects(host.call('room.tryAgain', { seat }), /nobody waits/)
    await host.call('room.say', { room, text: 'Go on.' })
    await said(host, room, /Dinner on Saturday/)
    assert.deepEqual([log().at(-1).agent, waits(host), host.statuses.at(-1).usageLimitContinue], [next, null, undefined])
    assert.match(log().at(-1).heard, /Write a notice for the dinner\.[^]*stopped by the person[^]*the person: Go on\.$/)
    await host.close()
  })

  test('nor where another maker was chosen while one was still at work, and its account runs out only then', async (t) => {
    const { at, host, wren, kai, role, dinner, log } = await house(t, 'leaves')
    await addAccount(host, at, 'claude', ONE)
    const { id: room, seats } = await host.call('room.open', { project: dinner, seats: [{ companion: wren, role: await role('claude') }, { companion: kai, role: await role('grok') }] }), seat = seatOf(seats, 'Wren')
    await host.call('room.say', { room, text: 'Ask Kai when we eat, and remember where.', to: [seat] })
    await until('Kai to be asked', () => log().some(({ heard }) => /Wren asks you/.test(heard)))
    await host.call('room.choose', { seat, maker: 'grok' })
    limit(at, { [ONE]: Date.now() + HOUR })
    writeFileSync(at('go'), '')
    await until('it to have stopped', () => host.notices.find(({ params }) => params.message?.stopped))
    await host.call('room.say', { room, text: 'Go on.', to: [seat] })
    await said(host, room, /Dinner on Saturday/)
    assert.match(log().at(-1).heard, /the person \(to Wren\): Go on\.$/)
    assert.deepEqual([log().at(-1).agent, waits(host), failures(host)], ['grok', null, []])
    await host.close()
  })

  // Orca does not go on with a turn once something was said after it. The words are on their way as the limit ends it. They reach the
  // agent on the account that ran out, or on the next, which may have gone on with the first thing by then.
  for (const agent of ['claude', 'codex']) test(`${agent}: used up just as the person speaks, it is not told as a failure`, async (t) => {
    const { at, host, wren, kai, role, dinner, log } = await house(t, `speaks-${agent}`)
    for (const email of [ONE, TWO]) await addAccount(host, at, agent, email)
    const { id: room, seats } = await host.call('room.open', { project: dinner, seats: [{ companion: wren, role: await role(agent) }, { companion: kai, role: await role('grok') }] })
    const say = (text: string) => host.call('room.say', { room, text, to: [seatOf(seats, 'Wren')] })
    const heard = (what: RegExp) => log().filter((one) => what.test(one.heard)).length
    await say('Ask Kai when we eat, and remember where.')
    await until('Kai to be asked', () => heard(/Wren asks you/))
    limit(at, { [ONE]: Date.now() + HOUR })
    await say('Everybody brings a dish.')
    // On the next it asks Kai again, who has kept it waiting until now.
    await until('it to be cut off', () => log().some(({ both }) => both))
    writeFileSync(at('go'), '')
    await until('it to hear them', () => heard(/brings a dish\.$/))
    await said(host, room, /Dinner on Saturday|At six\.\n\nEverybody brings a dish/)
    // Where they were not what it was cut off at, they have an answer of their own, whichever comes first.
    if (!log().some(({ cut }) => /brings a dish\.$/.test(cut))) await said(host, room, /At six\.\n\nEverybody brings a dish/)
    assert.deepEqual(failures(host), [])
    assert.deepEqual([heard(/brings a dish\.$/), heard(/Wren asks you/)], [1, 1])
    await host.close()
  })

  for (const agent of ['claude', 'codex']) test(`${agent}: the room sees until when it waits, also after the host was killed, and then hears the answer`, async (t) => {
    let free = 0
    const { open, host: first, room, log } = await begin(t, 'waits', agent, () => ({ [ONE]: (free = Date.now() + 20_000), [TWO]: free + HOUR }))
    const wanted = { maker: agent, until: seconds(free) }
    await until('it to be said', () => waits(first)?.until === wanted.until, 25_000)
    assert.deepEqual((await first.call('room.read', { room })).seats[0].waits, wanted)
    await saved()
    await first.kill()

    const second = await open()
    await until('it to be said again', () => waits(second)?.until === wanted.until)
    // Orca reads the limits once more before it goes on, up to half a minute after there is room.
    await said(second, room, /Dinner on Saturday/, 60_000)
    assert.equal(log().filter(({ heard }) => /Write a notice/.test(heard)).length, 1, 'the agent is not told again')
    assert.ok(Date.now() >= free, 'not before there is room')
    assert.equal(waits(second), null)
    assert.deepEqual([...failures(first), ...failures(second)], [])
    await second.close()
  })

  for (const agent of ['claude', 'codex']) test(`${agent}: tried again while it waits, it waits on, or goes on once there is room`, async (t) => {
    const { at, host, room, seat, log } = await begin(t, 'again', agent, () => ({ [ONE]: Date.now() + HOUR, [TWO]: Date.now() + HOUR }))
    await host.call('accounts.subscribe')
    const times = () => host.notices.filter(({ method, params }) => method === 'room.waits' && params.waits).length
    await until('it to wait', () => waits(host), 25_000)
    await until('the accounts to be told as used up', () => host.accounts.at(-1)?.find((maker: any) => maker.agent === agent).accounts.every(({ usedUp }: any) => usedUp))
    await host.call('room.tryAgain', { seat })
    await until('it to wait again', () => times() > 1 && waits(host), 25_000)
    limit(at, {})
    const before = log().length
    // What the person says while its program is still starting is heard after that.
    writeFileSync(at('held'), '')
    const tries = [1, 2, 3].map(() => host.call('room.tryAgain', { seat }))
    await host.call('room.say', { room, text: 'Check it.' })
    await new Promise((next) => setTimeout(next, 500))
    assert.ok((await host.call('room.read', { room })).seats[0].since, 'it is at work, and can be stopped')
    rmSync(at('held'))
    await Promise.all(tries)
    for (const answer of [/Dinner on Saturday/, /Checked/]) await said(host, room, answer)
    await until('it to be done', () => host.statuses.at(-1).status === 'idle')
    assert.equal(log().length, before + 2, 'pressed more than once, it is told once')
    await until('the account to be told with room, before the time that its maker gave', () => !host.accounts.at(-1)?.find((maker: any) => maker.agent === agent).accounts.find(({ selected }: any) => selected).usedUp)
    assert.equal(log().filter(({ heard }) => /Write a notice/.test(heard)).length, 1, 'the agent is not told again')
    assert.deepEqual(failures(host), [])
    await assert.rejects(host.call('room.tryAgain', { seat }), /nobody waits/)
    await host.close()
  })

  for (const agent of ['claude', 'codex']) test(`${agent}: stopped while it waits, it does not go on by itself`, async (t) => {
    const { at, host, room, seat } = await begin(t, 'stopped', agent, () => ({ [ONE]: Date.now() + HOUR, [TWO]: Date.now() + HOUR }))
    await until('it to wait', () => waits(host))
    await host.call('room.stop', { seat })
    const { text } = (await until('it to have stopped', () => host.notices.find(({ params }) => params.message?.stopped), 5_000)).params.message
    // Once it is known that the other has nothing left either, that one is not tried.
    assert.match(text, /^Let me see\.(\n\nLet me see\.)?$/, 'as far as it got')
    assert.equal(waits(host), null)
    await until('Orca to let it be', () => host.statuses.at(-1).usageLimitContinue?.state === 'cancelled')
    limit(at, {})
    await host.call('room.say', { room, text: 'What day is the dinner?' })
    await said(host, room, /Dinner on Saturday the 3rd\.$/)
    await host.close()
  })
})

describe('leave for a tool', { concurrency: true, timeout: 60_000 }, () => {
  for (const agent of ['grok', 'opencode', 'codex', 'claude']) test(`${agent}: the person is not asked about the room's own, and is about another server's of the same name`, async (t) => {
    const { host, wren, role } = await house(t, `tools-${agent}`)
    const { id: room } = await host.call('room.open', { seats: [{ companion: wren, role: await role(agent) }] })
    const asked = () => host.notices.filter(({ method, params }) => method === 'person.waiting' && params.waiting.length)
    await host.call('room.say', { room, text: 'I like dates in full.' })
    await said(host, room, /I will/)
    assert.deepEqual(asked(), [])
    await host.call('room.say', { room, text: 'Look it up.' })
    const [{ seq, options }] = (await until('the person to be asked', () => asked()[0])).params.waiting
    await host.call('person.answer', { question: seq, choice: options.find(({ label }: any) => /Deny|Reject/.test(label)).id })
    await said(host, room, /^refused$/)
    await host.close()
  })
})

describe('leave to write a file', { concurrency: true, timeout: 60_000 }, () => {
  // 300 lines are more than Claude puts into its question, and 1200 more than a colleague is given to read.
  for (const [agent, count] of [['grok', 300], ['opencode', 300], ['codex', 300], ['claude', 300], ['claude', 1200]] as const) test(`${agent}, ${count} lines: the colleague and the person see which file and what goes into it`, async (t) => {
    const { at, host, wren, kai, role, log } = await house(t, `writes-${agent}-${count}`)
    const { id: room, seats } = await host.call('room.open', { seats: [{ companion: wren, role: await role(agent, { askFirst: kai }) }, { companion: kai, role: await role('codex') }] })
    await host.call('room.say', { room, text: `Write ${count} lines.`, to: [seatOf(seats, 'Wren')] })
    const [{ text, detail, notes }] = (await until('the person to be asked', () => host.notices.find(({ method, params }) => method === 'person.waiting' && params.waiting.length))).params.waiting

    const [file, whole] = [at('data', 'rooms', String(room), 'notice.txt'), 'Dinner for everybody.\n'.repeat(count)].map((one) => JSON.stringify(one)) as [string, string]
    const { heard } = log().find((one) => /yours to decide/.test(one.heard))
    assert.ok(heard.includes(file))
    assert.ok(heard.includes(count === 300 ? whole : '\\n[Cut here, after 20000 of 26400 characters. The person is shown all of it'))
    assert.match(notes[0].text, /leave it to them/)
    // Grok's question has a title of its own making, and that alone proves nothing.
    assert.deepEqual([detail.calls.length, detail.certain], [1, agent !== 'grok'])
    for (const part of [file, whole]) assert.ok(JSON.stringify(detail.calls[0].input).includes(part))
    if (agent === 'claude') assert.deepEqual([text, detail.tool], ['Allow Write? notice.txt', 'Write'])
    await host.close()
  })

  // Its question has the file for a title and nothing else, and of so long a text Orca keeps only the beginning.
  test('opencode: a question is not taken for one about another call on the same file', async (t) => {
    const { host, wren, role } = await house(t, 'writes-beside')
    const { id: room } = await host.call('room.open', { seats: [{ companion: wren, role: await role('opencode') }] })
    await host.call('room.say', { room, text: 'Write 1200 lines beside a read.' })
    const [{ detail }] = (await until('the person to be asked', () => host.notices.find(({ method, params }) => method === 'person.waiting' && params.waiting.length))).params.waiting
    assert.deepEqual([detail.certain, detail.mayChange, detail.calls.map(({ name }: any) => name)], [false, true, ['read', 'write']])
    await host.close()
  })
})

describe('in the middle of a turn', { concurrency: true, timeout: 60_000 }, () => {
  // Claude drops its work to hear them, and Codex hears them only once it comes to its next step.
  for (const agent of ['claude', 'codex']) test(`${agent}: the person is heard at once, and what it asks a colleague and remembers is not cut off by it`, async (t) => {
    const { at, host, wren, kai, role, dinner, log } = await house(t, `own-tools-${agent}`)
    const own = await role(agent)
    const { id: room, seats } = await host.call('room.open', { project: dinner, seats: [{ companion: wren, role: own }, { companion: kai, role: own }] })
    const say = (text: string) => host.call('room.say', { room, text, to: [seatOf(seats, 'Wren')] })
    const heard = (what: RegExp) => log().filter((one) => what.test(one.heard?.split('\n\n').at(-1)))
    await say('Ask Kai when we eat, and remember where.')
    await until('Kai to be asked', () => heard(/^Wren asks you/).length)
    await say('Everybody brings a dish.')
    await until('Wren to hear it', () => heard(/brings a dish/).length)
    // Codex hears them the moment the last of its tools is done, which is before it has said what those told it.
    const { both: [asked, kept] } = await until('what its tools told it', () => log().find((one) => one.both))
    assert.match(asked, /^Kai is still working on it\. Ask again in the same words/)
    assert.equal(kept, 'Kept as 1.')
    writeFileSync(at('go'), '')
    await said(host, room, /^At six\.\n\nEverybody brings a dish\.$/)
    assert.equal(heard(/^Wren asks you/).length, 1)
    await host.close()
  })

  // What an agent cannot take yet waits in Orca's queue. It reaches the agent once, whatever comes first.
  for (const [agent, fate] of [['codex', 'answered'], ['grok', 'killed'], ['claude', 'stopped'], ['codex', 'failed'], ['grok', 'failed'], ['claude', 'cancelled']] as const) test(`words said while ${agent} waits for leave, and is then ${fate}`, async (t) => {
    const { open, host: first, wren, kai, role, log } = await house(t, `waits-${fate}-${agent}`)
    const writes = await role(agent)
    const { id: room, seats } = await first.call('room.open', { seats: [{ companion: wren, role: writes }, { companion: kai, role: writes }] })
    const say = async (host: Host, text: string) => (await host.call('room.say', { room, text, to: [seatOf(seats, 'Wren')] })).seq
    await say(first, fate === 'failed' ? 'Fail it.' : 'Write a notice for the dinner. Put it up.')
    await until('the question', () => first.notices.some(({ method }) => method === 'person.waiting'))
    const seq = await say(first, 'Check it.')
    const { seats: now } = await first.call('room.read', { room })
    for (let waits; !waits?.length; ) waits = (await first.call('agentSession.history', { sessionId: now[0].session })).queuedMessages
    if (fate === 'killed') await first.kill()
    const host = fate === 'killed' ? await open() : first
    if (fate === 'stopped') {
      await host.call('room.stop', { seat: seatOf(seats, 'Wren') })
      const { unheard } = (await until('it to have stopped', () => host.notices.find(({ params }) => params.message?.stopped))).params.message
      assert.deepEqual(unheard, [seq])
      await say(host, 'What day is the dinner?')
      await said(host, room, /Dinner on Saturday the 3rd\.$/)
    } else {
      const [{ seq: question, options }] = (await host.call('person.waiting')).waiting
      if (fate === 'cancelled') await host.call('agentSession.cancel', { sessionId: now[0].session })
      else await host.call('person.answer', { question, choice: options.find(({ label }: any) => /Deny|Reject/.test(label)).id })
      if (fate === 'failed') await until('the failure', () => host.notices.find(({ params }) => params.message?.failed))
      else if (fate !== 'cancelled') await said(host, room, /^Dinner on Saturday the 3rd\. It is not up\.$/)
      if (fate !== 'killed') assert.equal((await said(host, room, /^Checked: /)).re, seq)
    }
    assert.equal(log().filter(({ heard }) => heard?.includes('Check it.')).length, 1)
    assert.deepEqual((await host.call('agentSession.history', { sessionId: now[0].session })).queuedMessages ?? [], [])
    await host.close()
  })

  for (const agent of ['grok', 'opencode', 'codex', 'claude']) test(`${agent}: the person's words get in, and stopping it stops nobody else`, async (t) => {
    const { host, wren, kai, role, log } = await house(t, `middle-${agent}`)
    const own = await role(agent)
    const { id: room, seats } = await host.call('room.open', { seats: [{ companion: wren, role: own }, { companion: kai, role: own }] })
    await host.call('room.say', { room, text: 'Take your time.' })
    await until('both to be at it', () => log().length === 2)
    await host.call('room.say', { room, text: 'Check it.', to: [seatOf(seats, 'Wren')] })
    await until('Wren to hear more', () => log().length === 3)
    assert.match(log()[2].heard, /^the person \(to Wren\): Check it\.$/)
    const told = () => host.notices.filter(({ method }) => method === 'room.said').map(({ params }) => params.message)
    // What it had said by then is an answer as well, and the room has both.
    const hers = () => told().filter(({ from }) => from === seatOf(seats, 'Wren')).map(({ text, goesOn }) => [text, goesOn])
    await until('Wren to have answered', () => hers().length === 2)
    assert.deepEqual(hers(), [['Thinking', true], ['Checked: I have not seen it.', undefined]])
    // A window that looks on hears of it, and the room goes on hearing.
    const { seats: now } = await host.call('room.read', { room })
    await host.call('agentSession.subscribe', { sessionId: now.find((seat: any) => seat.name === 'Kai').session })
    await until('the window to see it', () => host.streamed.includes('Thinking'))
    await host.call('room.stop', { seat: seatOf(seats, 'Kai') })
    const { from, text } = await until('Kai to have stopped', () => told().find(({ stopped }) => stopped))
    assert.deepEqual([from, text], [seatOf(seats, 'Kai'), 'Thinking'])
    await host.call('room.say', { room, text: 'Check it.', to: [seatOf(seats, 'Kai')] })
    await until('Kai to hear of both', () => /Wren: Thinking\n\nWren: Checked: /.test(log()[3]?.heard))
    await host.close()
    assert.equal(told().filter(({ stopped, failed }) => stopped || failed).length, 1)
  })
})
