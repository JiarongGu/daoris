// A companion: what they are told goes on being remembered after a start and with another maker's model, comes back once it has left the page, and a night
// puts it in order.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { AT_ONCE, lines, openHost, place, textOf, until } from './host.ts'

type Host = Awaited<ReturnType<typeof openHost>>
const played = (at: (...path: string[]) => string, more: Record<string, string> = {}) => ({ STAND_IN_SCRIPT: join(import.meta.dirname, 'acts.mjs'), STAND_IN_LOG: at('acts.jsonl'), ...more })
const answered = (host: Host, sessionId: string, text: string) => until(`"${text}"`, () => host.find('message', (item) => item.sessionId === sessionId && item.body.role === 'assistant' && textOf(item).includes(text)))
/** An answer is there a moment before its turn is over, and until then a companion is busy. */
const isDone = (host: Host, sessionId: string) => until('the turn to be over', () => host.statuses.get(sessionId)?.status === 'idle')
const pageOf = (at: (...path: string[]) => string) => at('data', 'state', 'bots', 'ann', 'MEMORY.md')
async function open(host: Host, botId: string): Promise<string> {
  const { sessionId } = await host.orca('bots.chat.open', { botId })
  await host.follow(sessionId)
  return sessionId
}

describe('a companion', { concurrency: AT_ONCE, timeout: 90_000 }, () => {
  test('still knows it after a start and with another maker\'s model, also what has left the page', async (t) => {
    const at = place('companion-knows'), host = await openHost(t, at, played(at))
    const { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true })
    const chat = await open(host, bot.id)
    // As she does herself: she writes it on her page.
    const page = pageOf(at), write = (line: string) => host.say(chat, `RUN["${process.execPath}" -e "require('fs').appendFileSync('MEMORY.md','- 2026-12-28: ${line}\\n')"]`)
    await write('The cat is called Miso')
    await answered(host, chat, 'It ran:')
    const kept = async () => (await host.call('companion.remembers', { companion: bot.id })).memories.map(({ text, by }: any) => [text, by])
    for (const deadline = Date.now() + 10_000; !(await kept()).length; await new Promise((next) => setTimeout(next, 50))) assert.ok(Date.now() < deadline, host.log())
    assert.deepEqual(await kept(), [['The cat is called Miso', 'they themselves']])
    await host.close()

    const again = await openHost(t, at, played(at))
    assert.equal((await again.orca('bots.update', { botId: bot.id, updates: { agent: 'codex' } })).bot.agent, 'codex')
    const { sessionId } = await again.orca('bots.session.start', { botId: bot.id })
    await again.follow(sessionId)
    await again.say(sessionId, 'who is Miso?')
    await answered(again, sessionId, 'codex heard: who is Miso?')
    const { told } = lines(at('acts.jsonl')).at(-1)
    assert.match(told, /You are Ann\./)
    assert.match(told, /- 2026-12-28 The cat is called Miso/)
    assert.match(told, /A companion: somebody of your own/)
    assert.doesNotMatch(told, /--offer (<slack|github|google)/, 'nothing can be connected here, so she is not told to offer it')
    await again.close()

    // A page is not all there is. What a night took off it comes back once it is spoken of, and what is on it is not said twice.
    const night = JSON.stringify({ keep: [{ text: 'Likes short answers', replaces: [] }], end: [], page: [] }), third = await openHost(t, at, played(at, { STAND_IN_NIGHT: night }))
    await third.orca('bots.tidyUp.now', { botId: bot.id })
    await until('the page to be put in order', () => !readFileSync(page, 'utf8').includes('Miso'), 30_000)
    const last = await open(third, bot.id)
    await third.say(last, 'what is the cat called?')
    const { heard } = await until('her to be told', () => lines(at('acts.jsonl')).find((one) => one.heard?.includes('what is the cat called?')))
    assert.match(heard, /You also remember this, which is not in MEMORY\.md:\n- 2026-12-28: The cat is called Miso/)
    await third.close()
  })

  test('what was said here is found by any word of it, whoever it was said to, and nothing that was said outside Daoris', async (t) => {
    const at = place('companion-search')

    const host = await openHost(t, at, played(at)), { workspace } = await host.call('project.open', { path: at('workspace') })
    const { id } = await host.call('companion.add', { name: 'Ann', maker: 'claude' }), { sessionId: hers } = await host.orca('bots.session.start', { botId: id }), alone = await host.begin('codex', workspace)
    await host.follow(hers)
    await host.say(hers, 'Marmalade for the hall, 周五带橘子酱')
    await host.say(alone, 'and "marmalade" for the 100% boat')
    const find = async (query: string) => (await host.call('talk.search', { query })).map(({ session }: { session: string }) => session).toSorted()
    await Promise.all([hers, alone].map((sessionId) => until('it to be in the book', () => host.find('message', (item) => item.sessionId === sessionId && item.body.role === 'user'))))
    // The person said it to their own Claude too.
    assert.deepEqual(await find('marmalade'), [hers, alone].toSorted())
    assert.deepEqual([await find('private'), await find('橘子'), await find('"marm'), await find('0% BOAT'), await find('hall boat'), await find('blocks')], [[], [hers], [alone], [alone], [], []])
    assert.match((await host.call('talk.search', { query: '橘子' }))[0]!.said, /周五带橘子酱/)
    assert.deepEqual((await host.call('talk.search', { query: 'marmalade', among: [alone] })).map(({ session }: { session: string }) => session), [alone])

    // Written as it was said it is found, whatever letters those are, and what no window shows is not.
    await host.say(alone, 'the ÉCOLE is shut')
    await answered(host, alone, 'the ÉCOLE is shut')
    await host.say(hers, 'SAY[NO_REPLY]')
    await until('her to say nothing', () => host.find('message', (item) => item.sessionId === hers && item.body.role === 'assistant' && textOf(item) === 'NO_REPLY'))
    assert.deepEqual([await find('ÉCOLE'), await find('école'), await find('NO_REPLY')], [[alone], [alone], [hers]], 'the person said that word, and it is found as theirs')
    assert.match((await host.call('talk.search', { query: 'NO_REPLY' }))[0]!.said, /SAY/)
    // In a room everybody is told more than was said there, and only what was said counts.
    const { id: kai } = await host.call('companion.add', { name: 'Kai', maker: 'codex' }), { group } = await host.orca('bots.groups.create', { name: 'Books', botIds: [id, kai] })
    await host.call('room.say', { groupId: group.id, text: 'Receipts go in the blue box.', to: [id] })
    const member = group.members[0].sessionId
    await until('her to answer', () => host.statuses.get(member)?.lastAssistantMessage)
    assert.deepEqual([await find('receipts'), await find('responding in the shared group')], [[member], []])
    await host.close()
  })

  test('looks around only once the person wants it, has the tools there are for everybody, and stays as the person has it', async (t) => {
    const at = place('companion-begins'), host = await openHost(t, at, played(at)), { id } = await host.call('companion.add', { name: 'Ann', maker: 'claude' });
    const begins = async (of: Host) => (await of.call('companion.list')).map(({ lookAround, tools }: any) => [lookAround?.on, tools])
    for (const deadline = Date.now() + 10_000; JSON.stringify(await begins(host)) !== '[[false,true]]'; await new Promise((next) => setTimeout(next, 50))) assert.ok(Date.now() < deadline, host.log())
    await host.orca('bots.update', { botId: id, updates: { lookAround: { on: true } } })
    await host.orca('bots.tools.setHostMcpServers', { botId: id, enabled: false })
    await host.close()
    const again = await openHost(t, at, played(at))
    assert.deepEqual(await begins(again), [[true, false]])
    await again.close()
  })

  test('has a tool there is for everybody wherever the person has it on, by the project a conversation is about', async (t) => {
    const at = place('companion-tools'), host = await openHost(t, at, played(at)), about: string[] = []
    for (const name of ['kitchen', 'ledger']) {
      mkdirSync(at(name))
      about.push((await host.call('project.open', { path: at(name) })).project)
    }
    const { id } = await host.call('companion.add', { name: 'Ann', maker: 'claude' }), [kitchen, ledger] = about
    const { server: { id: maps } } = await host.orca('mcpServers.add', { source: 'npx -y @example/maps', name: 'maps' })
    /** Whether her agent was started with it, in a new conversation about that. */
    const has = async (project: string | undefined, words: string) => {
      const { sessionId } = await host.orca('bots.session.start', { botId: id })
      await host.call('project.about', { id: sessionId, project })
      await host.follow(sessionId)
      await host.say(sessionId, words)
      return (await until(words, () => lines(at('acts.jsonl')).find((one) => one.heard?.includes(words)))).tools.includes('maps')
    }
    await host.orca('mcpServers.setWorkspaces', { id: maps, workspaces: { later: true, on: [], off: [ledger] } })
    assert.deepEqual([await has(ledger, 'the books'), await has(kitchen, 'the soup'), await has(undefined, 'the weather')], [false, true, true])
    await host.orca('mcpServers.setWorkspaces', { id: maps, workspaces: { later: false, on: [kitchen], off: [] } })
    assert.deepEqual([await has(kitchen, 'the bread'), await has(undefined, 'the news')], [true, false])
    await host.close()
  })

  test('goes over nothing at night where the person had it turned off as she came', async (t) => {
    const at = place('companion-no-nights'), host = await openHost(t, at, played(at)), nights = async (more: object) => { const { id } = await host.call('companion.add', { name: 'Ann', maker: 'claude', ...more }); return (await host.orca('bots.tidyUp.get', { botId: id })).tidyUp.setting.on }
    assert.deepEqual([await nights({ nights: false }), await nights({ name: 'Kai' })], [false, true])
    await host.close()
  })

  test('goes over the day at night, and it can be taken back', async (t) => {
    const at = place('companion-night')
    const host = await openHost(t, at, played(at, { STAND_IN_NIGHT: JSON.stringify({ keep: [{ text: 'Lives in Basel', replaces: [1] }], end: [], page: [2] }) }))
    const { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), page = pageOf(at)
    for (const text of ['Lives in Bern', 'Likes short answers']) await host.orca('bots.memory.edit', { botId: bot.id, text })
    const chat = await open(host, bot.id)
    await host.say(chat, 'We moved to Basel.')
    await answered(host, chat, 'claude heard: We moved to Basel.')
    await isDone(host, chat)
    await host.orca('bots.tidyUp.now', { botId: bot.id })
    await until('the page to be put in order', () => readFileSync(page, 'utf8').includes('Basel'), 30_000)
    const { heard } = lines(at('acts.jsonl')).find((one) => one.heard.startsWith('It is night'))
    assert.match(heard, /\[1\] \(on the page\).*Lives in Bern/)
    assert.match(heard, /They: We moved to Basel\./)
    assert.ok(!readFileSync(page, 'utf8').includes('Bern'))
    const { memories } = await host.call('companion.remembers', { companion: bot.id })
    assert.deepEqual(memories.map(({ text, replacedBy }: any) => [text, replacedBy]), [['Lives in Bern', 3], ['Likes short answers', undefined], ['Lives in Basel', undefined]])

    // The person puts one right, and says why.
    await host.call('companion.keep', { companion: bot.id, text: 'Likes to hear all of it', replaces: 2, why: 'short ones left too much out' })
    const { memories: now } = await host.call('companion.remembers', { companion: bot.id })
    assert.deepEqual(now.map(({ text, replacedBy, why, isOnPage }: any) => [text, replacedBy, why, isOnPage]).slice(1), [['Likes short answers', 4, 'short ones left too much out', false], ['Lives in Basel', undefined, undefined, true], ['Likes to hear all of it', undefined, undefined, true]])
    await host.close()
  })

  test('of the work in a project a night is told whose that is, and of work where nothing is to be kept it hears nothing', async (t) => {
    const at = place('companion-night-project'), host = await openHost(t, at, played(at, { STAND_IN_NIGHT: '{"keep":[],"end":[],"page":[]}' }))
    const { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), { bot: kai } = await host.orca('bots.create', { name: 'Kai', agent: 'codex', takingOver: true })
    const about: Record<string, string> = {}
    for (const name of ['kitchen', 'ledger']) {
      mkdirSync(at(name))
      about[name] = (await host.call('project.open', { path: at(name) })).project
    }
    await host.call('project.change', { project: about.ledger, memory: 'none' })
    for (const [project, words] of [[about.kitchen, 'Dates go day first.'], [about.ledger, 'Invoices go out on Friday.'], [undefined, 'We moved to Basel.']] as const) {
      const { sessionId } = await host.orca('bots.session.start', { botId: bot.id })
      await host.call('project.about', { id: sessionId, project })
      await host.follow(sessionId)
      await host.say(sessionId, words)
      await answered(host, sessionId, words)
    }
    // A room is about one as well.
    const { group } = await host.orca('bots.groups.create', { name: 'Books', botIds: [bot.id, kai.id] })
    await host.call('project.about', { id: group.id, project: about.ledger })
    await host.call('room.say', { groupId: group.id, text: 'Receipts go in the blue box.', to: [bot.id] })
    await until('her to have it', () => lines(at('acts.jsonl')).find((one) => one.heard?.includes('blue box')))
    await until('everybody to be done', () => ![...host.statuses.values()].some(({ status }) => status === 'working'))
    await host.orca('bots.tidyUp.now', { botId: bot.id })
    const { heard } = await until('the night', () => lines(at('acts.jsonl')).find((one) => one.heard.startsWith('It is night')), 30_000)
    assert.match(heard, /They: We moved to Basel\./)
    assert.match(heard, /### .*at work on the project "kitchen"\nThey: Dates go day first\./)
    assert.doesNotMatch(heard, /Invoices|Friday|blue box|ledger/)
    await host.close()
  })

  test('woken with the person\'s choice she is told one thing only: to say what came of it in the conversation', async (t) => {
    const at = place('companion-woken'), host = await openHost(t, at, played(at)), { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'codex', takingOver: true }), chat = await open(host, bot.id)
    const run = async (command: string) => { await host.say(chat, `RUN[${command}]`); await until(command, () => lines(at('acts.jsonl')).find((one) => one.command === command)) }
    await run('orca bot item add --title "Notice" --done-means "Sent"')
    await run('orca bot item set 1 --status needs-you --ask "Which day?" --option "Saturday" --option "Sunday"')
    const { items: [{ uid, question }] } = await host.orca('bots.items.owner.list', { botId: bot.id, needsYouOnly: true, everyone: true })
    await host.orca('bots.items.owner.comment', { botId: bot.id, item: uid, questionId: question.eventId, requestId: randomUUID(), text: 'Which day? → Sunday' })
    const { heard, told } = await until('her to be woken', () => lines(at('acts.jsonl')).find((one) => one.heard?.includes('answered your question')), 30_000)
    assert.match(heard, /if this needs an answer, give it in this conversation/)
    for (const words of [heard, told]) assert.doesNotMatch(words, /give it on the item|Answer item mail on the item/)
    await host.close()
  })

  test('a night that cannot put it on the page changes nothing of what is remembered', async (t) => {
    const at = place('companion-page-away')
    const host = await openHost(t, at, played(at, { STAND_IN_AWAY: '1', STAND_IN_NIGHT: JSON.stringify({ keep: [{ text: 'Lives in Basel', replaces: [1] }], end: [], page: [] }) }))
    const { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), page = pageOf(at)
    await host.orca('bots.memory.edit', { botId: bot.id, text: 'Lives in Bern' })
    await host.orca('bots.tidyUp.now', { botId: bot.id })
    const failure = async () => (await host.orca('bots.tidyUp.get', { botId: bot.id })).tidyUp
    for (const deadline = Date.now() + 30_000; !(await failure()).error; await new Promise((next) => setTimeout(next, 100))) assert.ok(Date.now() < deadline, host.log())
    renameSync(page.replace(/md$/, 'away'), page)
    const { memories } = await host.call('companion.remembers', { companion: bot.id })
    assert.deepEqual(memories.map(({ text, until, isOnPage }: any) => [text, until, isOnPage]), [['Lives in Bern', undefined, true]])
    await host.close()
  })
})
