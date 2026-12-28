// A companion: what they are told goes on being remembered after a start and with another maker's model, comes back once it has left the page, and a night
// puts it in order.
import assert from 'node:assert/strict'
import { openMemories } from '@daoris/character'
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

    // A page is not all there is. What a night noted comes back once it is spoken of, once, and what is on the page is not said twice.
    const night = JSON.stringify({ changes: [], own: [{ what: 'fact', text: 'The cat eats only fish', source: '@nothing but fish', quote: 'nothing but fish' }] }), third = await openHost(t, at, played(at, { STAND_IN_NIGHT: night }))
    const last = await open(third, bot.id)
    await third.say(last, 'That cat takes nothing but fish.')
    await answered(third, last, 'nothing but fish')
    await isDone(third, last)
    await third.orca('bots.tidyUp.now', { botId: bot.id })
    const noted = async () => (await third.call('companion.remembers', { companion: bot.id })).memories.some(({ is }: any) => is === 'note')
    for (const deadline = Date.now() + 30_000; !(await noted()); await new Promise((next) => setTimeout(next, 100))) assert.ok(Date.now() < deadline, third.log())
    const { sessionId: anew } = await third.orca('bots.session.start', { botId: bot.id }), hears = async (words: string) => { await third.say(anew, words); return (await until('her to be told', () => lines(at('acts.jsonl')).find((one) => one.session === anew && one.heard?.endsWith(words)))).heard }
    await third.follow(anew)
    assert.match(await hears('what does the cat eat?'), /You also remember this, which is not in MEMORY\.md, each by its number:\n- \[\d+\] [-\d]+: The cat eats only fish \(made of \[\d+\]/)
    await isDone(third, anew)
    assert.doesNotMatch(await hears('and the cat, does it eat fish?'), /You also remember/, 'she was told already')
    await isDone(third, anew)
    // What either of them said she finds in its own words, whoever's model she had then, and it is hers alone.
    const finds = async (sessionId: string, order: string) => { await third.say(sessionId, order); return (await until(order, () => lines(at('acts.jsonl')).findLast((one) => one.session === sessionId && one.used && order.includes(one.used)))).answer }
    assert.match(await finds(anew, 'USE[memory_look_back {"topic":"Miso"}]'), /the person: who is Miso\?[^\n]*\n- [-\d]+ you: codex heard: who is Miso\?/)
    const alone = await third.begin('claude')
    assert.match(await finds(alone, 'USE[memory_lookup {"query":"Miso"}]'), /there is no tool called memory_lookup/)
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

  test('goes over the day at night by whom the person has do it, leaves what they wrote, and it can be taken back', async (t) => {
    const at = place('companion-night'), night = { changes: [{ kind: 'rule', text: 'Letters go to the new address in Basel', evidence: ['@We moved to Basel', '@Letters are for'], page: true }], own: [{ what: 'fact', text: 'Lives in Basel', source: '@We moved to Basel', quote: 'moved to Basel', page: true }], over: [{ source: '@Lives in Bern', because: '@We moved to Basel', why: '' }, { source: '@Likes short answers', because: '@We moved to Basel', why: '' }] }
    const host = await openHost(t, at, played(at, { STAND_IN_NIGHT: JSON.stringify(night) }))
    const { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), page = pageOf(at), chat = await open(host, bot.id)
    await host.orca('bots.memory.edit', { botId: bot.id, text: 'Likes short answers' })
    await host.say(chat, `RUN["${process.execPath}" -e "require('fs').appendFileSync('MEMORY.md','- 2026-12-20: Lives in Bern\\n')"]`)
    await answered(host, chat, 'It ran:')
    await isDone(host, chat)
    for (const words of ['We moved to Basel.', 'Letters are for you to write.']) { await host.say(chat, words); await answered(host, chat, `claude heard: ${words}`); await isDone(host, chat) }
    await host.call('companion.change', { id: bot.id, nights: { by: { agent: 'codex' }, check: { agent: 'claude' } } })
    const was = readFileSync(page, 'utf8'), stands = async () => (await host.call('companion.remembers', { companion: bot.id })).memories.filter(({ until }: any) => !until).map(({ is, text, isOnPage }: any) => [is, text, isOnPage])
    const before = await stands()
    await host.orca('bots.tidyUp.now', { botId: bot.id })
    await until('the page to be put in order', () => readFileSync(page, 'utf8').includes('Basel'), 30_000)
    const asked = lines(at('acts.jsonl')).filter((one) => one.heard?.includes('It is night') || one.heard?.startsWith('Independently'))
    assert.deepEqual(asked.map(({ agent, tools }) => [agent, tools]), [['codex', []], ['claude', []]])
    assert.match(asked[0].heard, /"by":"the person"[^\n]*"text":"We moved to Basel\."/)
    assert.match(readFileSync(page, 'utf8'), /Letters go to the new address in Basel[^]*Lives in Basel[^]*Likes short answers/)
    assert.ok(!readFileSync(page, 'utf8').includes('Bern'))
    // The page is written a moment before the memory is.
    for (const deadline = Date.now() + 10_000; (await stands()).length < 3; await new Promise((next) => setTimeout(next, 50))) assert.ok(Date.now() < deadline, host.log())
    assert.deepEqual((await stands()).toSorted(), [['dream', 'Letters go to the new address in Basel', true], ['fact', 'Likes short answers', true], ['note', 'Lives in Basel', true]])
    const { nights: [last] } = await host.call('companion.nights', { companion: bot.id })
    assert.deepEqual([last.by, last.made.length, last.over.map(({ text }: any) => text)], ['Codex', 2, ['Lives in Bern']])
    assert.deepEqual(await host.call('companion.undoNight', { companion: bot.id, night: last.id }), { isPageBack: true })
    assert.equal(readFileSync(page, 'utf8'), was)
    assert.deepEqual(await stands(), before)

    // The person puts one right, and says why.
    const { memories } = await host.call('companion.remembers', { companion: bot.id }), { id } = memories.find(({ text }: any) => text === 'Likes short answers')
    await host.call('companion.keep', { companion: bot.id, text: 'Likes to hear all of it', replaces: id, why: 'short ones left too much out' })
    const now = (await host.call('companion.remembers', { companion: bot.id })).memories, next = now.find(({ text }: any) => text === 'Likes to hear all of it')
    assert.deepEqual(now.filter(({ text }: any) => /^Likes/.test(text)).map(({ text, replacedBy, why, isOnPage }: any) => [text, replacedBy, why, isOnPage]), [['Likes short answers', next.id, 'short ones left too much out', false], ['Likes to hear all of it', undefined, undefined, true]])
    await host.close()
  })

  test('comes back to what is not settled on its day by herself, once', async (t) => {
    const at = place('companion-due'), host = await openHost(t, at, played(at)), { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), chat = await open(host, bot.id)
    const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString('sv')
    await host.say(chat, `USE[memory_unsettled {"matter":"Wait for the letter, then change part three","from":"${yesterday}"}]`)
    await until('it to be noted', () => lines(at('acts.jsonl')).findLast((one) => one.used))
    await isDone(host, chat)
    await host.close()
    const again = await openHost(t, at, played(at)), times = async () => (await again.orca('automation.list')).automations
    for (const deadline = Date.now() + 10_000; !(await times()).length; await new Promise((next) => setTimeout(next, 50))) assert.ok(Date.now() < deadline, again.log())
    const [{ bot: whose, once, prompt }] = await times()
    assert.deepEqual([whose, once.by > Date.now() - 60_000], [{ botId: bot.id, runsIn: 'chat', resultsTo: 'chat' }, true])
    assert.match(prompt, /- \[\d+\] Wait for the letter, then change part three/)
    await again.close()
    const third = await openHost(t, at, played(at))
    await third.call('companion.remembers', { companion: bot.id })
    assert.ok((await third.orca('automation.list')).automations.length < 2)
    await third.close()
  })

  test('goes on with a memory that was there before, in the file it is in, and has her own again once the person wants that', async (t) => {
    const at = place('companion-moves-in'), host = await openHost(t, at, played(at)), file = at('theirs.db'), before = openMemories(file, () => ({ file, task: 'steward', engine: 'old' }))
    await before.learn('companion/x', { text: 'Quotes begin with the total', by: 'the person', always: true })
    await before.close()
    const { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), holds = async () => (await host.call('companion.remembers', { companion: bot.id })).memories.map(({ id, text, isOnPage }: any) => [id, text, isOnPage])
    assert.deepEqual(await host.call('companion.memoryNames', { file }), { names: [{ engine: 'old', task: 'steward', entries: 1 }] })
    await assert.rejects(host.call('companion.haveMemory', { companion: bot.id, place: { file, task: 'somebody', engine: 'old' } }), /nobody has that name/)
    await host.call('companion.haveMemory', { companion: bot.id, place: { file, task: 'steward', engine: 'old' } })
    assert.deepEqual(await holds(), [[1, 'Quotes begin with the total', true]])
    const chat = await open(host, bot.id)
    await host.say(chat, 'We moved to Basel.')
    await answered(host, chat, 'claude heard')
    await isDone(host, chat)
    await holds()
    assert.equal((await host.call('companion.memoryNames', { file })).names[0].entries, 3, 'what is said now is kept there')
    await host.call('companion.haveMemory', { companion: bot.id, place: null })
    assert.deepEqual((await holds()).map(([, text]: any) => text), [])
    await host.close()
  })

  test('of the work in a project a night is told whose that is, and where nothing is to be kept she knows that she worked there and nothing of it', async (t) => {
    const at = place('companion-night-project'), host = await openHost(t, at, played(at, { STAND_IN_NIGHT: '{"changes":[]}' }))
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
    const { heard } = await until('the night', () => lines(at('acts.jsonl')).find((one) => one.heard?.includes('It is night')), 30_000)
    assert.match(heard, /"text":"We moved to Basel\."/)
    assert.match(heard, /"text":"Dates go day first\."[^\n]*"project":"kitchen"/)
    assert.doesNotMatch(heard, /Friday|blue box/)
    const { memories } = await host.call('companion.remembers', { companion: bot.id }), there = memories.filter(({ is }: any) => is === 'lived')
    assert.deepEqual(there.map(({ about }: any) => about.project), ['ledger', 'ledger'], 'alone and in a room')
    assert.doesNotMatch(JSON.stringify(there), /Friday|blue box/, 'and not in the words of the person, by which it goes until it has a name')
    await host.close()
  })

  test('woken with the person\'s choice she is told one thing only: to say what came of it in the conversation, and once it is over it is something she went through', async (t) => {
    const at = place('companion-woken'), host = await openHost(t, at, played(at)), { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'codex', takingOver: true }), chat = await open(host, bot.id)
    const run = async (command: string) => { await host.say(chat, `RUN[${command}]`); await until(command, () => lines(at('acts.jsonl')).find((one) => one.command === command)) }
    await run('orca bot item add --title "Notice" --done-means "Sent"')
    await run('orca bot item set 1 --status needs-you --ask "Which day?" --option "Saturday" --option "Sunday"')
    const { items: [{ uid, question }] } = await host.orca('bots.items.owner.list', { botId: bot.id, needsYouOnly: true, everyone: true })
    await host.orca('bots.items.owner.comment', { botId: bot.id, item: uid, questionId: question.eventId, requestId: randomUUID(), text: 'Which day? → Sunday' })
    const { heard, told } = await until('her to be woken', () => lines(at('acts.jsonl')).find((one) => one.heard?.includes('answered your question')), 30_000)
    assert.match(heard, /if this needs an answer, give it in this conversation/)
    for (const words of [heard, told]) assert.doesNotMatch(words, /give it on the item|Answer item mail on the item/)
    await isDone(host, chat)
    // Once it is over she has gone through it: what it was, what was wanted, and how it came out.
    await run('orca bot item done 1 --note "Sent on Friday"')
    const { memories } = await host.call('companion.remembers', { companion: bot.id })
    assert.deepEqual(memories.map(({ is, text, about }: any) => [is, text, about]), [['lived', 'Notice — Sent on Friday', { outcome: 'done', wanted: 'Sent' }]])
    await host.close()
  })

  test('a night that cannot put it on the page changes nothing of what is remembered', async (t) => {
    const at = place('companion-page-away')
    const host = await openHost(t, at, played(at, { STAND_IN_AWAY: '1', STAND_IN_NIGHT: JSON.stringify({ changes: [], own: [{ what: 'fact', text: 'Lives in Basel', source: '@We moved', quote: 'moved to Basel', page: true }], over: [{ source: '@Lives in Bern', because: '@We moved', why: '' }] }) }))
    const { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), page = pageOf(at)
    const chat = await open(host, bot.id)
    await host.say(chat, `RUN["${process.execPath}" -e "require('fs').appendFileSync('MEMORY.md','- 2026-12-20: Lives in Bern\\n')"]`)
    await answered(host, chat, 'It ran:')
    await isDone(host, chat)
    await host.say(chat, 'We moved to Basel.')
    await answered(host, chat, 'claude heard: We moved to Basel.')
    await isDone(host, chat)
    await host.orca('bots.tidyUp.now', { botId: bot.id })
    const failure = async () => (await host.orca('bots.tidyUp.get', { botId: bot.id })).tidyUp
    for (const deadline = Date.now() + 30_000; !(await failure()).error; await new Promise((next) => setTimeout(next, 100))) assert.ok(Date.now() < deadline, host.log())
    renameSync(page.replace(/md$/, 'away'), page)
    const { memories } = await host.call('companion.remembers', { companion: bot.id })
    assert.deepEqual(memories.map(({ text, until, isOnPage }: any) => [text, until, isOnPage]), [['Lives in Bern', undefined, true]])
    await host.close()
  })
})
