// A companion: what they are told goes on being remembered after a start and with another maker's model, and comes back once it has left the page. Where the person
// wants it, they dream over it at night.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, test as one, type TestContext } from 'node:test'
import { openMemories } from '@daoris/character'
import { graphMemory, sqliteStores } from 'lyntai'
import { AT_ONCE, lines, openHost, place, textOf, until } from './host.ts'

type Host = Awaited<ReturnType<typeof openHost>>
const played = (at: (...path: string[]) => string, more: Record<string, string> = {}) => ({ STAND_IN_SCRIPT: join(import.meta.dirname, 'acts.mjs'), STAND_IN_LOG: at('acts.jsonl'), ...more })
const answered = (host: Host, sessionId: string, text: string) => until(`"${text}"`, () => host.find('message', (item) => item.sessionId === sessionId && item.body.role === 'assistant' && textOf(item).includes(text)))
/** An answer is there a moment before its turn is over, and until then a companion is busy. */
const isDone = (host: Host, sessionId: string) => until('the turn to be over', () => host.statuses.get(sessionId)?.status === 'idle')
const pageOf = (at: (...path: string[]) => string) => at('data', 'state', 'bots', 'ann', 'MEMORY.md')
/** What she is given back by a tool of hers. */
async function finds(host: Host, at: (...path: string[]) => string, sessionId: string, order: string): Promise<string> {
  const before = lines(at('acts.jsonl')).length
  await host.say(sessionId, order)
  const { answer } = await until(order, () => lines(at('acts.jsonl')).slice(before).find((one) => one.session === sessionId && one.used))
  await isDone(host, sessionId)
  return answer
}
const eventually = async (what: string, host: Host, is: () => Promise<boolean>, seconds = 10) => { for (const deadline = Date.now() + seconds * 1000; !(await is()); await new Promise((next) => setTimeout(next, 50))) assert.ok(Date.now() < deadline, `${what}\n${host.log()}`) }
async function open(host: Host, botId: string): Promise<string> {
  const { sessionId } = await host.orca('bots.chat.open', { botId })
  await host.follow(sessionId)
  return sessionId
}

/** Each may take so long by itself, from when it is begun. A limit of the whole group would have those that had to wait for their turn stopped along with one that hangs. */
const test = (name: string, run: (t: TestContext) => Promise<void>) => one(name, { timeout: 90_000 }, run)

describe('a companion', { concurrency: AT_ONCE }, () => {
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

    // A page is not all there is. What was dreamt comes back once it is spoken of, once, and what is on the page is not said twice.
    const night = JSON.stringify({ changes: [{ kind: 'topic', text: 'The cat Miso eats only fish', evidence: ['@takes nothing but fish', '@who is Miso'] }] }), third = await openHost(t, at, played(at, { STAND_IN_NIGHT: night }))
    const last = await open(third, bot.id)
    await third.say(last, 'That cat takes nothing but fish.')
    await answered(third, last, 'nothing but fish')
    await isDone(third, last)
    await third.orca('bots.tidyUp.now', { botId: bot.id })
    const noted = async () => (await third.call('companion.remembers', { companion: bot.id })).memories.some(({ is }: any) => is === 'dream')
    for (const deadline = Date.now() + 30_000; !(await noted()); await new Promise((next) => setTimeout(next, 100))) assert.ok(Date.now() < deadline, third.log())
    const { sessionId: anew } = await third.orca('bots.session.start', { botId: bot.id }), hears = async (words: string) => { await third.say(anew, words); return (await until('her to be told', () => lines(at('acts.jsonl')).find((one) => one.session === anew && one.heard?.endsWith(words)))).heard }
    await third.follow(anew)
    assert.match(await hears('what does the cat eat?'), /You also remember this, which is not in MEMORY\.md:\n- (That cat takes nothing but fish\.|who is Miso\?) \(the person, [^\n]*\n[^]*- The cat Miso eats only fish\n/, 'led by some of the very words it is of')
    await isDone(third, anew)
    assert.doesNotMatch(await hears('and the cat, does it eat fish?'), /The cat Miso eats only fish/, 'she was told already')
    await isDone(third, anew)
    // What either of them said she finds in its own words, whoever's model she had then, and it is hers alone.
    const finds = async (sessionId: string, order: string) => { await third.say(sessionId, order); return (await until(order, () => lines(at('acts.jsonl')).findLast((one) => one.session === sessionId && one.used && order.includes(one.used)))).answer }
    assert.match(await finds(anew, 'USE[memory_look_back {"topic":"Miso"}]'), /who is Miso\? \([^\n]*the person, [^\n]*\n- [-\d]+ [:\d]+ codex heard: who is Miso\? \([^\n]*they themselves, /)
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
    const [there] = await host.call('talk.search', { query: '橘子' }), row = await host.find('message', (item) => item.sessionId === hers && item.body.role === 'user')
    assert.match(there!.said, /周五带橘子酱/)
    assert.equal(there!.line, row!.itemId, 'and where it stands')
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

  test('called something else she is as she was, also in what she wrote of herself meanwhile', async (t) => {
    const at = place('companion-named'), host = await openHost(t, at), { id } = await host.call('companion.add', { name: 'Ann', nature: 'Calm.', maker: 'claude' }), find = async () => (await host.call('companion.list')).find((one: any) => one.id === id)
    const soul = join((await find()).folder, 'SOUL.md')
    writeFileSync(soul, readFileSync(soul, 'utf8').replace('Calm.', 'Calm. Likes tea.'))
    await host.call('companion.change', { id, name: 'Anna' })
    const { name, nature } = await find()
    assert.deepEqual([name, nature, readFileSync(soul, 'utf8').split('\n')[0]], ['Anna', 'Calm. Likes tea.', '# Anna'])
    await host.close()
  })

  test('has what she is asked remembered with her answer, so that the question is not what she finds as she looks', async (t) => {
    const at = place('companion-asked'), host = await openHost(t, at, played(at)), { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), chat = await open(host, bot.id)
    await host.say(chat, '画册用纸定了雅粉，封面用深蓝，因为浅色的在店里容易脏。')
    await answered(host, chat, '封面用深蓝')
    await isDone(host, chat)
    // No three signs of the question are in what was said, so by the longer words the question alone would be found.
    const { sessionId } = await host.orca('bots.session.start', { botId: bot.id })
    await host.follow(sessionId)
    const found = JSON.parse(await finds(host, at, sessionId, '画册封面定的什么颜色 USE[memory_lookup {"query":"画册封面"}]')).items.map(({ headline }: any) => headline), { heard } = lines(at('acts.jsonl')).find((one) => one.session === sessionId && one.heard)
    assert.match(heard, /which is not in MEMORY\.md:\n[^]*封面用深蓝[^]*画册封面定的什么颜色 USE/)
    assert.ok(found.some((one: string) => one.includes('封面用深蓝')) && !found.some((one: string) => one.includes('什么颜色')), found.join('\n'))
    // Once it is answered both are there, wherever she is asked next.
    const { sessionId: next } = await host.orca('bots.session.start', { botId: bot.id })
    await host.follow(next)
    assert.match(await finds(host, at, next, 'USE[memory_look_back {"topic":"画册封面定的什么颜色"}]'), /画册封面定的什么颜色[^\n]*the person/)
    await host.close()
  })

  test('looks around and dreams only once the person wants it, has the tools there are for everybody, and stays as the person has it', async (t) => {
    const at = place('companion-begins'), host = await openHost(t, at, played(at)), { id } = await host.call('companion.add', { name: 'Ann', maker: 'claude' })
    // Another way in, as one that another of them proposed.
    const { bot: kai } = await host.orca('bots.create', { name: 'Kai', agent: 'codex', takingOver: true })
    const begins = async (of: Host) => Promise.all((await of.call('companion.list')).map(async ({ id, lookAround, tools, dreams }: any) => [lookAround?.on, tools, dreams && (await of.orca('bots.tidyUp.get', { botId: id })).tidyUp.setting.on]))
    for (const deadline = Date.now() + 10_000; JSON.stringify(await begins(host)) !== '[[false,true,false],[false,true,false]]'; await new Promise((next) => setTimeout(next, 50))) assert.ok(Date.now() < deadline, host.log())
    await host.orca('bots.update', { botId: id, updates: { lookAround: { on: true }, tidyUp: { on: true } } })
    await host.orca('bots.update', { botId: kai.id, updates: { tidyUp: { every: 'week' } } })
    await host.orca('bots.tools.setHostMcpServers', { botId: id, enabled: false })
    await host.close()
    const again = await openHost(t, at, played(at))
    assert.deepEqual(await begins(again), [[true, false, true], [false, true, false]])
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

  test('dreams by whom the person has do it, leaves her page and what she noted as they were, and it can be taken back', async (t) => {
    const at = place('companion-night'), host = await openHost(t, at, played(at, { STAND_IN_NIGHT: JSON.stringify({ changes: [{ kind: 'rule', text: 'Letters go to the new address in Basel', evidence: ['@We moved to Basel', '@Letters are for'] }, { kind: 'link', text: 'Both are of the move', use: 'Write to Basel', evidence: ['@We moved to Basel', '@Letters are for'] }] }) }))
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
    await eventually('the night to be over', host, async () => (await stands()).length > before.length, 30)
    const asked = lines(at('acts.jsonl')).filter((one) => /^(Refine memory|Independently)/.test(one.heard))
    assert.deepEqual(asked.map(({ agent, tools }) => [agent, tools]), [['codex', []], ['claude', []]])
    assert.match(asked[0].heard, /"kind":"the person","date":"[-\d]+","text":"We moved to Basel\."/)
    assert.match(asked[0].heard, /"text":"Likes short answers"/, 'what is noted is gone over as well')
    assert.deepEqual([await stands(), readFileSync(page, 'utf8')], [[...before, ['dream', 'Letters go to the new address in Basel', false]], was])
    const { nights: [last] } = await host.call('companion.nights', { companion: bot.id })
    assert.deepEqual([last.by, last.isLast, last.made.length, last.links.map(({ between }: any) => between)], ['Codex', true, 1, [['We moved to Basel.', 'Letters are for you to write.']]])
    // One of it alone can be taken back as well, and comes back as what it was.
    const [{ id: dreamt }] = last.made
    await host.call('companion.takeBack', { companion: bot.id, id: dreamt })
    assert.deepEqual(await stands(), before)
    await host.call('companion.restore', { companion: bot.id, id: dreamt })
    assert.deepEqual([(await stands()).length, readFileSync(page, 'utf8')], [before.length + 1, was])
    // It says so in the conversation they always have, and how much it was.
    await until('it to be said', () => host.find('status', (item) => item.sessionId === chat && item.body.tidyUp?.changes === 2))
    await host.call('companion.undoNight', { companion: bot.id, night: last.id })
    assert.deepEqual([await stands(), readFileSync(page, 'utf8')], [before, was])
    await assert.rejects(host.call('companion.undoNight', { companion: bot.id, night: last.id }), /only the last night/)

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
    assert.match(prompt, /- Wait for the letter, then change part three/)
    const matter = async (of: Host) => (await of.call('companion.remembers', { companion: bot.id })).memories.find(({ is }: any) => is === 'matter')
    assert.equal((await matter(again)).raised, undefined, 'that it is to be brought up is not that it was')
    // Orca looks once a minute. What is begun by hand counts for nothing there and would be begun once more at its time, so it is taken away here, as Orca does by itself
    // with one that it has begun. Else she can be at it again as the third one starts, and that she said it is found out only a minute later.
    const [{ id }] = await times(), asked = () => lines(at('acts.jsonl')).filter((one) => one.heard?.includes('Today is the day')).length
    await again.follow(chat)
    await again.orca('automation.runNow', { id })
    await answered(again, chat, 'claude heard: ')
    await isDone(again, chat)
    await again.orca('automation.delete', { id })
    await again.close()
    const third = await openHost(t, at, played(at))
    await eventually('it to count', third, async () => !!(await matter(third)).raised)
    assert.deepEqual([(await third.orca('automation.list')).automations, asked()], [[], 1], 'and it is not brought up twice')
    await third.close()
  })

  test('goes on with a memory that was there before, in the file it is in, and has her own again once the person wants that', async (t) => {
    const at = place('companion-moves-in'), host = await openHost(t, at, played(at)), file = at('theirs.db'), before = sqliteStores(file)
    await graphMemory('old', before.graph).remember({ taskKey: 'steward', scope: 'app', content: 'Quotes begin with the total', metadata: { by: 'Lena' } })
    before.close()
    const { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), holds = async () => (await host.call('companion.remembers', { companion: bot.id })).memories.map(({ id, text, by, isOnPage }: any) => [id, text, by, isOnPage]), chat = await open(host, bot.id)
    assert.deepEqual(await host.call('companion.memoryNames', { file }), { names: [{ engine: 'old', task: 'steward', entries: 1, by: [{ name: 'Lena', entries: 1 }] }] })
    const says = async (words: string) => { await host.say(chat, words); await answered(host, chat, `claude heard: ${words}`); await isDone(host, chat) }
    await says('My sister is called Ida.')
    await host.call('companion.keep', { companion: bot.id, text: 'Likes tea' })
    const own = readFileSync(pageOf(at), 'utf8')
    await assert.rejects(host.call('companion.haveMemory', { companion: bot.id, place: { file, task: 'somebody', engine: 'old' } }), /nobody has that name/)
    const had = { file, task: 'steward', engine: 'old', person: 'Lena', self: 'Mo' }
    assert.deepEqual(await host.call('companion.haveMemory', { companion: bot.id, place: had }), { copy: `${file}.before` })
    assert.deepEqual(await holds(), [[1, 'Quotes begin with the total', 'the person', true]])
    assert.ok(!readFileSync(pageOf(at), 'utf8').includes('tea'), 'the page goes with the memory')
    await says('We moved to Basel.')
    await holds()
    const there = sqliteStores(file)
    assert.deepEqual(there.graph.exportTask('old', 'steward', undefined).nodes.map(({ content, metadata }) => [content, metadata?.by]), [['Quotes begin with the total', 'Lena'], ['We moved to Basel.', 'Lena'], ['claude heard: We moved to Basel.', 'Mo']], 'only what is said from then on is kept there, by the names it has')
    there.close()
    await host.call('companion.haveMemory', { companion: bot.id, place: null })
    assert.deepEqual((await holds()).map(([, text, by, isOnPage]: any) => [text, by, isOnPage]), [['Likes tea', 'the person', true]])
    assert.equal(readFileSync(pageOf(at), 'utf8'), own)
    const found = await finds(host, at, chat, 'USE[memory_look_back {"topic":"Basel"}]')
    assert.doesNotMatch(found, /We moved/, 'and none of it comes back along')

    // What was dreamt there comes to mind, and is no line of her page.
    const dreamt = at('dreamt.db'), theirs = openMemories(dreamt)
    await theirs.hears('companion/other', { id: 'cats', lines: ['The cat is Miso', 'It eats only fish'].map((text, nth) => ({ id: String(nth), by: 'person', text, at: new Date() })) })
    await theirs.learn('companion/other', { text: 'Has a cat', by: 'the person' })
    const night = await theirs.night('companion/other', { check: false, by: 'nobody' })
    for (let asked = await night.next(); asked;) asked = await night.next(JSON.stringify({ changes: [{ kind: 'topic', text: 'Miso eats only fish', evidence: [{ source: 1 }, { source: 2 }] }] }))
    await night.keep()
    await theirs.close()
    await host.call('companion.haveMemory', { companion: bot.id, place: { file: dreamt, task: 'companion/other' } })
    assert.deepEqual((await holds()).map(([, text, , isOnPage]: any) => [text, isOnPage]), [['Has a cat', true], ['Miso eats only fish', false]])
    await host.call('companion.haveMemory', { companion: bot.id, place: null })

    // Whoever has the very same is told of, and a file that went away is not begun anew.
    const { id: kai } = await host.call('companion.add', { name: 'Kai', maker: 'codex' })
    for (const companion of [bot.id, kai]) await host.call('companion.haveMemory', { companion, place: had })
    assert.deepEqual((await host.call('companion.list')).map(({ sharesMemoryWith, isMemoryGone }: any) => [sharesMemoryWith, isMemoryGone]), [[['Kai'], false], [['Ann'], false]])
    await host.close()
    renameSync(file, `${file}.away`)
    const again = await openHost(t, at, played(at))
    assert.deepEqual((await again.call('companion.list')).map(({ isMemoryGone }: any) => isMemoryGone), [true, true])
    await assert.rejects(again.call('companion.remembers', { companion: bot.id }), /not there any more/)
    await again.follow(chat)
    await again.say(chat, 'Where do we live?')
    assert.match((await until('her to be told', () => lines(at('acts.jsonl')).find((one) => one.heard?.endsWith('Where do we live?')))).heard, /cannot be read now/)
    assert.ok(!existsSync(file))
    await again.call('companion.haveMemory', { companion: bot.id, place: null })
    assert.deepEqual((await again.call('companion.remembers', { companion: bot.id })).memories.map(({ text }: any) => text), ['Likes tea'])
    await again.close()
  })

  test('dreams of the work in a project, and of one where nothing is to be kept she knows that she worked there and nothing else', async (t) => {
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
    const { heard } = await until('the night', () => lines(at('acts.jsonl')).find((one) => one.heard?.startsWith('Refine memory')), 30_000)
    assert.match(heard, /"kind":"the person","text":"We moved to Basel\."/)
    assert.match(heard, /"kind":"the person","text":"Dates go day first\."/)
    assert.doesNotMatch(heard, /Friday|blue box/)
    const { memories } = await host.call('companion.remembers', { companion: bot.id })
    assert.deepEqual(memories.map(({ is, text, about, isBare }: any) => [is, text, about, isBare]), [['lived', 'Worked on the project ledger', { project: 'ledger' }, true]], 'that she was at it that day, alone and in a room, and nothing else')
    await host.close()
  })

  test('two whose night is due at once and who are asked the very same are each asked by whom the person chose', async (t) => {
    const night = { changes: [{ kind: 'topic', text: 'The harbour house is ours and has a red door', evidence: ['@SAY[It is ours', '@SAY[It has a red door'] }] }, at = place('companion-two-nights'), host = await openHost(t, at, played(at, { STAND_IN_NIGHT: JSON.stringify(night) })), both: string[] = []
    for (const [name, agent, by] of [['Ann', 'claude', 'codex'], ['Kai', 'codex', 'claude']] as const) {
      const { id } = await host.call('companion.add', { name, maker: agent }), chat = await open(host, id)
      await host.call('companion.change', { id, nights: { by: { agent: by }, check: false } })
      for (const words of ['It is ours, the harbour house.', 'It has a red door.']) { await host.say(chat, `SAY[${words}]`); await answered(host, chat, words); await isDone(host, chat) }
      both.push(id)
    }
    await Promise.all(both.map((botId) => host.orca('bots.tidyUp.now', { botId })))
    const noted = async () => (await Promise.all(both.map((companion) => host.call('companion.remembers', { companion })))).map(({ memories }) => memories.map(({ text }: any) => text))
    await eventually('both nights to be over', host, async () => (await noted()).every((texts) => texts.length === 1), 30)
    const asked = lines(at('acts.jsonl')).filter((one) => one.heard?.startsWith('Refine memory'))
    assert.deepEqual([asked.map(({ agent }) => agent).toSorted(), asked[0].heard === asked[1].heard], [['claude', 'codex'], true])
    assert.deepEqual((await Promise.all(both.map((companion) => host.call('companion.nights', { companion })))).map(({ nights }) => nights.map(({ by }: any) => by)), [['Codex'], ['Claude']])
    await host.close()
  })

  test('with a page that is too full lets go of its oldest, which she still knows, and nobody is asked about it', async (t) => {
    const at = place('companion-by-day'), host = await openHost(t, at, played(at)), { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), chat = await open(host, bot.id), page = () => readFileSync(pageOf(at), 'utf8')
    await host.orca('bots.memory.edit', { botId: bot.id, text: 'Likes short answers' })
    writeFileSync(at('more.cjs'), "require('fs').appendFileSync('MEMORY.md', Array.from({ length: 62 }, (_, n) => '- 2026-11-' + String(10 + Math.floor(n / 4)) + ' The locker number ' + (100 + n) + ' is ours').join('\\n') + '\\n')")
    await host.say(chat, `RUN["${process.execPath}" "${at('more.cjs')}"]`)
    await answered(host, chat, 'It ran:')
    await isDone(host, chat)
    await eventually('the oldest to go', host, async () => (page().match(/^- /gm) ?? []).length === 60)
    assert.ok(page().includes('Likes short answers') && !/number 10[0-2] /.test(page()) && page().includes('number 103 '), page())
    const { memories } = await host.call('companion.remembers', { companion: bot.id }), holds = memories.filter(({ until }: any) => !until)
    assert.equal(holds.length, 63)
    const { sessionId } = await host.orca('bots.session.start', { botId: bot.id })
    await host.follow(sessionId)
    await host.say(sessionId, 'Whose is locker number 101?')
    assert.match((await until('her to be told', () => lines(at('acts.jsonl')).find((one) => one.heard?.endsWith('Whose is locker number 101?')))).heard, /which is not in MEMORY\.md[^]*The locker number 101 is ours/)
    assert.ok(!lines(at('acts.jsonl')).some((one) => /^(Refine memory|Independently)/.test(one.heard)), 'and nobody was asked')
    await host.close()
  })

  test('of a project where nothing more is to be kept nothing gets onto her page or into what she remembers, also later, and what was there before stays', async (t) => {
    const at = place('companion-shut'), host = await openHost(t, at, played(at)), { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true })
    mkdirSync(at('ledger'))
    const { project } = await host.call('project.open', { path: at('ledger') }), { sessionId } = await host.orca('bots.session.start', { botId: bot.id }), page = () => readFileSync(pageOf(at), 'utf8')
    await host.call('project.about', { id: sessionId, project })
    await host.follow(sessionId)
    const write = async (line: string) => { const before = lines(at('acts.jsonl')).length; await host.say(sessionId, `RUN["${process.execPath}" -e "require('fs').appendFileSync('MEMORY.md','- 2026-12-28 ${line}\\n')"]`); await until('it to run', () => lines(at('acts.jsonl')).slice(before).find((one) => one.command)); await isDone(host, sessionId) }
    const texts = async () => (await host.call('companion.remembers', { companion: bot.id })).memories.filter(({ until }: any) => !until).map(({ text }: any) => text)
    const uses = async (order: string) => JSON.parse(await finds(host, at, sessionId, `USE[${order}]`))
    await uses('memory_unsettled {"matter":"Wait for the offer of the joiner"}')
    await write('Quotes begin with the total')
    await eventually('it to be remembered', host, async () => (await texts()).includes('Quotes begin with the total'))
    await host.orca('bots.memory.edit', { botId: bot.id, text: 'Likes tea' })
    const was = page()
    await host.call('project.change', { project, memory: 'none' })
    assert.equal(page(), was)
    assert.deepEqual((await texts()).toSorted(), ['Likes tea', 'Quotes begin with the total', 'Wait for the offer of the joiner'])
    // Something from before can be settled, and why is something new.
    const { items: [offer] } = await uses('memory_lookup {"query":"offer joiner"}')
    assert.equal((await uses(`memory_end {"ref":"${offer.ref}","revision":"${offer.revision}","reason":"Juniper was cheaper"}`)).status, 'Applied')
    const { sessionId: lotus } = await host.orca('bots.session.start', { botId: bot.id })
    await host.call('project.about', { id: lotus, project })
    await host.follow(lotus)
    await host.say(lotus, 'Lotus is the password.')
    await answered(host, lotus, 'Lotus is the password.')
    await isDone(host, lotus)
    const runs = async (command: string) => { await host.say(lotus, `RUN[${command}]`); await until(command, () => lines(at('acts.jsonl')).find((one) => one.command === command)); await isDone(host, lotus) }
    await runs('orca bot item add --title "The Lotus order"')
    await write('Juniper is the only supplier')
    await eventually('it to go again', host, async () => !page().includes('Juniper'))
    await host.say(sessionId, 'Invoices go to Cedar Street.')
    await answered(host, sessionId, 'claude heard: Invoices go to Cedar Street.')
    await isDone(host, sessionId)
    await host.call('project.change', { project, memory: 'daoris' })
    assert.equal(page(), was)
    assert.deepEqual((await texts()).toSorted(), ['Likes tea', 'Quotes begin with the total', 'Worked on the project ledger'])
    for (const talk of [sessionId, lotus]) { await host.say(talk, 'Go on then.'); await answered(host, talk, 'claude heard: Go on then.'); await isDone(host, talk) }
    // She does not say its name now, when what she says is kept again.
    await runs('orca bot item done 1 --note "It came" > done.txt')
    const home = await open(host, bot.id)
    assert.match(await finds(host, at, home, 'USE[memory_lookup {"query":"go on then"}]'), /Go on then/)
    assert.doesNotMatch(await finds(host, at, home, 'USE[memory_lookup {"query":"invoices cedar juniper supplier"}]'), /Cedar Street|Juniper is/)
    // Nor is any of it in what is noted beside the rest, such as the name that Orca gave the conversation.
    const db = new DatabaseSync(at('data', 'memory.db'), { readOnly: true }), all = JSON.stringify([db.prepare('SELECT * FROM lyntai_memory_node').all(), db.prepare('SELECT * FROM lyntai_memory_node_meta').all()], (_, value) => (typeof value === 'bigint' ? String(value) : value))
    db.close()
    assert.equal(all.match(/"content":"Go on then\."/g)?.length, 2)
    assert.doesNotMatch(all, /Lotus|Juniper|Cedar/)
    await host.close()
  })

  test('what the person goes back to before, or deletes, she has not heard any more, and what broke off she never said', async (t) => {
    const at = place('companion-unsaid'), host = await openHost(t, at, played(at)), { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), home = await open(host, bot.id), { sessionId } = await host.orca('bots.session.start', { botId: bot.id })
    await host.follow(sessionId)
    const says = async (words: string) => { await host.say(sessionId, words); await answered(host, sessionId, `claude heard: ${words}`); await isDone(host, sessionId) }, topic = async () => (await finds(host, at, home, 'USE[memory_look_back {"topic":"harbour"}]'))
    await says('The harbour house is ours.')
    await says('The lantern at the harbour is broken.')
    await host.say(sessionId, 'SLOWLY, about the harbour')
    await answered(host, sessionId, 'I am at it.')
    await host.act('agentSession.cancel', sessionId)
    await isDone(host, sessionId)
    const all = await topic()
    assert.match(all, /lantern at the harbour is broken[^]*SLOWLY, about the harbour/)
    assert.doesNotMatch(all, /I am at it/)
    const { itemId } = host.find('message', (item) => item.sessionId === sessionId && item.body.role === 'user' && textOf(item).includes('lantern'))!
    await host.call('talk.rewind', { sessionId, itemId })
    const after = await topic()
    assert.match(after, /harbour house is ours/)
    assert.doesNotMatch(after, /is broken/)
    await says('The harbour is closed in winter.')
    assert.match(await topic(), /closed in winter/)
    assert.equal((await host.orca('agentSession.delete', { sessionId })).outcome, 'deleted')
    assert.doesNotMatch(await topic(), /house is ours|closed in winter/)
    await host.close()
  })

  test('where one conversation cannot be kept the others are, and what is gone goes, and it is kept once that can be done', async (t) => {
    const at = place('companion-one-fails'), host = await openHost(t, at, played(at)), { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), talks: string[] = []
    const says = async (words: string) => { const { sessionId } = await host.orca('bots.session.start', { botId: bot.id }); await host.follow(sessionId); talks.push(sessionId); await host.say(sessionId, words); await answered(host, sessionId, words); await isDone(host, sessionId) }, listens = () => host.call('companion.remembers', { companion: bot.id })
    await says('The birch goes.')
    await listens()
    const db = new DatabaseSync(at('data', 'memory.db'), { timeout: 5000 }), said = () => db.prepare("SELECT content FROM lyntai_memory_node WHERE scope = 'said' AND content NOT LIKE 'claude heard%' ORDER BY id").all().map(({ content }) => content)
    db.exec("CREATE TRIGGER full BEFORE INSERT ON lyntai_memory_node WHEN NEW.content LIKE '%hemlock%' BEGIN SELECT RAISE(ABORT, 'the disk is full'); END")
    await says('The hemlock stays.')
    await says('The maple stays.')
    await host.orca('agentSession.delete', { sessionId: talks[0] })
    await listens()
    assert.deepEqual(said(), ['The maple stays.'])
    db.exec('DROP TRIGGER full')
    await listens()
    assert.deepEqual(said(), ['The maple stays.', 'The hemlock stays.'])
    db.close()
    await host.close()
  })

  test('what the person puts right is right on the page and in what she remembers, or neither has changed and they are told', async (t) => {
    const at = place('companion-both'), host = await openHost(t, at, played(at)), { bot } = await host.orca('bots.create', { name: 'Ann', agent: 'claude', takingOver: true }), companion = bot.id, page = () => readFileSync(pageOf(at), 'utf8')
    const stands = async () => (await host.call('companion.remembers', { companion })).memories.filter(({ until }: any) => !until).map(({ id, text, isOnPage }: any) => ({ id, text, isOnPage }))
    await host.call('companion.keep', { companion, text: 'Dinner is at seven' })
    const [{ id }] = await stands(), was = [page(), await stands()], db = new DatabaseSync(at('data', 'memory.db'))
    db.exec("CREATE TRIGGER no_more BEFORE INSERT ON lyntai_memory_node BEGIN SELECT RAISE(ABORT, 'the disk is full'); END; CREATE TRIGGER no_end BEFORE UPDATE OF ended_reason ON lyntai_memory_node BEGIN SELECT RAISE(ABORT, 'the disk is full'); END")
    await assert.rejects(host.call('companion.keep', { companion, text: 'Dinner is at eight', replaces: id }), /could not be kept, and all is as it was: the disk is full/)
    await assert.rejects(host.call('companion.takeBack', { companion, id }), /the disk is full/)
    assert.deepEqual([page(), await stands()], was)
    db.exec('DROP TRIGGER no_more; DROP TRIGGER no_end')
    db.close()
    await host.call('companion.keep', { companion, text: 'Dinner is at eight', replaces: id })
    assert.deepEqual((await stands()).map(({ text, isOnPage }: any) => [text, isOnPage]), [['Dinner is at eight', true]])
    await host.call('companion.takeBack', { companion, id: (await stands())[0].id, why: 'it changes every day' })
    assert.deepEqual([await stands(), /Dinner/.test(page())], [[], false])
    // Somebody else's word is the person's own once they say the same, on the page as well.
    appendFileSync(pageOf(at), '- 2026-12-28 Supper is cold · from: Telegram, Sam\n')
    await host.call('companion.keep', { companion, text: 'Supper is cold' })
    assert.match(page(), /^- 2026-12-28 Supper is cold$/m)
    assert.deepEqual((await host.call('companion.remembers', { companion })).memories.filter(({ until }: any) => !until).map(({ text, by }: any) => [text, by]), [['Supper is cold', 'the person']])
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
})
