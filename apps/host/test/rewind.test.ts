// Going back to before a turn, and deleting a conversation, with each maker's agent.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { addAccount, AGENTS, alive, elsewhere, lines, openHost, place, textOf, until } from './host.ts'

// Two at a time: each starts git some 150 times, and Orca begins a turn without a point where saving it takes more than 5 seconds.
describe('going back to before a turn, and then deleting it all', { concurrency: 2, timeout: 240_000 }, () => {
  // Claude and Codex on one account, on the next, and after a restart, which is when Orca shares folders between accounts. And all of
  // it again for a person whose variables name other folders. ./host.ts sees that everything of theirs is left alone.
  const CASES: [string, boolean][] = [...AGENTS.map((agent): [string, boolean] => [agent, false]), ['claude', true], ['codex', true]]
  for (const [agent, named] of CASES) test(`${agent}${named ? ', with folders of the person\'s named in the environment' : ''}`, async (t) => {
    const at = place(`rewind-${agent}${named ? '-named' : ''}`)
    const nextAccount = async (email: string) => {
      if (agent === 'claude' || agent === 'codex') await host.call('accounts.select', { agent, accountId: await addAccount(host, at, agent, email) })
    }
    // A folder inside a repository, as one package of many is. Orca saves a point to go back to before each turn there.
    const workspace = at('workspace', 'part')
    mkdirSync(workspace)
    const file = (name: string) => at('workspace', 'part', name)
    const read = (name: string) => existsSync(file(name)) && readFileSync(file(name), 'utf8')
    const git = (...args: string[]) => execFileSync('git', args, { cwd: workspace, encoding: 'utf8' })
    execFileSync('git', ['init', '--quiet'], { cwd: at('workspace') })
    git('-c', 'user.name=test', '-c', 'user.email=test@example.invalid', 'commit', '--quiet', '--allow-empty', '--message', 'start')
    writeFileSync(file('notes.txt'), 'the person wrote this')
    const open = () => openHost(t, at, { STAND_IN_REPORT: at('report.json'), STAND_IN_PERSON: at('person.txt'), ...(named ? elsewhere(at) : {}) })
    let host = await open()
    await nextAccount('one@example.invalid')
    const sessionId = await host.begin(agent, (await host.call('project.open', { path: workspace })).workspace)

    const said = () => [...host.items.values()].filter(({ body }) => body.kind === 'message' && body.role === 'user')
    /** Has the agent write these files, and says which message that was. */
    async function turn(writes: Record<string, string>): Promise<string> {
      const text = JSON.stringify({ writes })
      await host.say(sessionId, text)
      const { itemId } = await until('the message', () => said().find((item) => textOf(item) === text))
      await until('the files', () => Object.entries(writes).every(([name, content]) => read(name) === content))
      await until('the turn to end', () => host.statuses.get(sessionId).status === 'idle')
      return itemId
    }
    await turn({ 'a.txt': 'one' })
    await nextAccount('two@example.invalid')
    const second = await turn({ 'a.txt': 'two', 'b.txt': 'new' })
    writeFileSync(file('notes.txt'), 'the person went on')
    writeFileSync(at('workspace', 'elsewhere.txt'), 'and here')

    const before = await host.call('talk.rewindCheckpoint', { sessionId, itemId: second })
    assert.ok(before.canRestoreFiles, `${before.reason}\n${host.log()}`)
    assert.deepEqual(before.files, [
      { path: 'a.txt', change: 'overwritten' },
      { path: 'b.txt', change: 'deleted' },
      { path: 'notes.txt', change: 'overwritten' }
    ])
    writeFileSync(file('notes.txt'), 'the person went on and on')
    await assert.rejects(host.call('talk.rewind', { sessionId, itemId: second, restoreFiles: true, seen: before.seen }), /not as they were/)
    assert.equal(read('notes.txt'), 'the person went on and on')

    const { seen } = await host.call('talk.rewindCheckpoint', { sessionId, itemId: second })
    assert.equal((await host.call('talk.rewind', { sessionId, itemId: second, restoreFiles: true, seen })).filesRestored, true, host.log())
    assert.deepEqual([read('a.txt'), read('b.txt'), read('notes.txt')], ['one', false, 'the person wrote this'])
    await until('the later messages to be gone', () => said().length === 1)
    const points = () => git('for-each-ref', '--format=%(refname)', 'refs/orca').split('\n').filter(Boolean)
    const last = points().find((ref) => ref.endsWith('/now'))
    assert.equal(existsSync(at('workspace', 'elsewhere.txt')), true, 'what is outside the workspace stays')
    assert.equal(git('show', `${last}:./notes.txt`), 'the person went on and on', 'what was replaced can still be had')

    await host.close()
    host = await open()
    await host.follow(sessionId)
    const third = await turn({ 'a.txt': 'three' })
    const { knows, heard } = lines(at('report.json')).at(-1)
    const known = JSON.stringify([knows, heard.at(-1)])
    assert.ok(known.includes('one') && !known.includes('two'), `the agent goes on from there: ${known}`)
    await host.call('talk.rewind', { sessionId, itemId: third, restoreFiles: false })
    await until('the last message to be gone', () => said().length === 1)
    assert.equal(read('a.txt'), 'three', 'the files stay when only the conversation goes back')

    assert.equal((await host.orca('agentSession.delete', { sessionId })).outcome, 'deleted')
    await until('its points to be gone', () => points().length === 0)
    // Windows may by now have given the numbers of the earlier ones to other programs.
    assert.equal(alive(lines(at('report.json')).at(-1).pid), false, 'its agent is gone')
    await host.close()
  })

  // What one maker's agent can go back to of what was said to another's is what the window offers: see backTo in packages/refs.
  for (const [last, earlier] of [['grok', 'gone'], ['claude', 'gone'], ['codex', 'refused']] as const) test(`${last}, to before words that were said to another maker's agent`, async (t) => {
    const at = place(`rewind-switched-${last}`), host = await openHost(t, at, { STAND_IN_REPORT: at('report.json'), STAND_IN_PERSON: at('person.txt') })
    for (const agent of ['claude', 'codex']) await host.call('accounts.select', { agent, accountId: await addAccount(host, at, agent, `${agent}@example.invalid`) })
    const begun = last === 'codex' ? 'codex' : 'claude', sessionId = await host.begin(begun, (await host.call('project.open', { path: at('workspace') })).workspace)
    const said = () => [...host.items.values()].filter(({ body }) => body.kind === 'message' && body.role === 'user')
    for (const [n, agent] of [begun, begun === 'codex' ? 'claude' : 'codex', last].entries()) {
      await host.say(sessionId, JSON.stringify({ writes: { 'a.txt': `words ${n}` } }), n ? { targetSelection: { agent, options: {} } } : {})
      await until(`turn ${n}`, () => said().length === n + 1 && host.statuses.get(sessionId)?.status === 'idle' && host.statuses.get(sessionId)?.agent === agent)
    }
    const { rewind } = await host.orca('agentSession.options', { sessionId })
    assert.deepEqual([rewind.supported, !!rewind.portable], [true, last === 'grok'])
    const first = said().find((item) => textOf(item).includes('words 0'))!.itemId, back = host.call('talk.rewind', { sessionId, itemId: first })
    if (earlier === 'refused') await assert.rejects(back, /agent_session_rewind:invalid-target/)
    else { await back; await until('all of it to be gone', () => said().length === 0) }
    assert.equal(await host.call('talk.wentBack', { sessionId, itemId: first }), earlier === 'gone')
    await host.close()
  })

  // The conversation goes back before the files do, and the host can end in between.
  for (const agent of ['claude', 'codex']) test(`${agent}, ended in the middle of it`, async (t) => {
    const at = place(`rewind-half-${agent}`), workspace = at('workspace'), many = Array.from({ length: 40 }, (_, n) => `many/${n}.txt`)
    const read = (name: string) => existsSync(at('workspace', name)) && readFileSync(at('workspace', name), 'utf8')
    const git = (...args: string[]) => execFileSync('git', args, { cwd: workspace, encoding: 'utf8' })
    git('init', '--quiet')
    git('-c', 'user.name=test', '-c', 'user.email=test@example.invalid', 'commit', '--quiet', '--allow-empty', '--message', 'start')
    mkdirSync(at('workspace', 'many'))
    const open = () => openHost(t, at, { STAND_IN_REPORT: at('report.json'), STAND_IN_PERSON: at('person.txt') })
    let host = await open()
    await host.call('accounts.select', { agent, accountId: await addAccount(host, at, agent, 'one@example.invalid') })
    const sessionId = await host.begin(agent, (await host.call('project.open', { path: workspace })).workspace)
    const said = () => [...host.items.values()].filter(({ body }) => body.kind === 'message' && body.role === 'user')
    async function turn(content: string): Promise<string> {
      const text = JSON.stringify({ writes: Object.fromEntries(many.map((name) => [name, content])) })
      await host.say(sessionId, text)
      const { itemId } = await until('the message', () => said().find((item) => textOf(item) === text))
      await until('the files', () => many.every((name) => read(name) === content))
      await until('the turn to end', () => host.statuses.get(sessionId).status === 'idle')
      return itemId
    }
    /** Has it go back with the files, and leaves it at that. */
    async function goBack(itemId: string): Promise<void> {
      const { seen, files, reason } = await host.call('talk.rewindCheckpoint', { sessionId, itemId })
      assert.equal(files?.length, many.length, `${reason}\n${host.log()}`)
      void host.call('talk.rewind', { sessionId, itemId, restoreFiles: true, seen }).catch(() => {})
    }
    const halves = async () => (await host.call('talk.halves')).halves.map((half: any) => [half.sessionId, half.itemId])
    const again = async () => { host = await open(); await host.follow(sessionId); await until('what was said', () => said().length) }

    await turn('one')
    const second = await turn('two')
    assert.deepEqual(await halves(), [])
    await goBack(second)
    await until('the first of the files to be back', () => many.some((name) => read(name) === 'one'))
    await host.kill()
    await again()
    assert.deepEqual(await halves(), [[sessionId, second]], host.log())
    assert.equal(said().length, 1, 'the conversation went back')
    // Another one waits until the person has said what is to become of this.
    const earlier = said()[0]!.itemId, ref = (name: string) => git('for-each-ref', '--format=%(refname) %(objectname)', 'refs/orca').split('\n').find((one) => one.includes(`/${name} `)), kept = ref('now')
    assert.deepEqual(await Promise.all([second, earlier].map((itemId) => host.call('talk.wentBack', { sessionId, itemId }))), [true, false])
    assert.equal((await host.call('talk.rewindCheckpoint', { sessionId, itemId: earlier })).reason, 'half-way')
    await assert.rejects(host.call('talk.rewind', { sessionId, itemId: earlier }), /agent_session_rewind:half-way/)
    assert.deepEqual([await halves(), ref('now')], [[[sessionId, second]], kept])
    const { seen, canRestoreFiles } = await host.call('talk.rewindCheckpoint', { sessionId, itemId: second })
    assert.ok(canRestoreFiles)
    writeFileSync(at('workspace', many[0]!), 'the person went on')
    await assert.rejects(host.call('talk.finishRewind', { sessionId, seen }), /not as they were/)
    const now = await host.call('talk.rewindCheckpoint', { sessionId, itemId: second })
    await host.call('talk.finishRewind', { sessionId, seen: now.seen })
    assert.ok(many.every((name) => read(name) === 'one'), 'the rest of the files are back')
    assert.deepEqual(await halves(), [])
    assert.equal(git('show', `${git('for-each-ref', '--format=%(refname)', 'refs/orca').split('\n').find((ref) => ref.endsWith('/now'))}:./many/7.txt`), 'two', 'what was there before all of it can still be had')

    // Closed as the window closes it, the host is done with it first.
    await goBack(await turn('three'))
    await host.close()
    assert.ok(many.every((name) => read(name) === 'one'))
    await again()
    assert.deepEqual(await halves(), [])

    const last = await turn('four')
    await goBack(last)
    await until('the first of the files to be back', () => many.some((name) => read(name) === 'one'))
    await host.kill()
    await again()
    assert.deepEqual(await halves(), [[sessionId, last]])
    const left = many.map(read)
    await host.call('talk.finishRewind', { sessionId, stay: true })
    assert.deepEqual([many.map(read), await halves()], [left, []], 'they stay as they are, and nobody asks again')
    await host.close()
  })
})
