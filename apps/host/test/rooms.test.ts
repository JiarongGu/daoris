// Several in a room: one hands work to the other and it comes back there, all of them stop, and the arrangement says who does it.
import assert from 'node:assert/strict'
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { AT_ONCE, addAccount, lines, openHost, place, until } from './host.ts'

type Host = Awaited<ReturnType<typeof openHost>>
const played = (at: (...path: string[]) => string) => ({ STAND_IN_SCRIPT: join(import.meta.dirname, 'acts.mjs'), STAND_IN_LOG: at('acts.jsonl'), STAND_IN_PERSON: at('person.txt') })

async function openRoom(host: Host, ...who: [name: string, agent: string][]) {
  const bots: Record<string, any> = {}
  for (const [name, agent] of who) bots[name] = (await host.orca('bots.create', { name, agent, takingOver: true })).bot
  const { group } = await host.orca('bots.groups.create', { name: 'The kitchen', botIds: Object.values(bots).map(({ id }) => id) })
  const read = async () => (await host.orca('bots.groups.read', { groupId: group.id, includeReplies: true })).messages as any[]
  return {
    bots, group, read,
    /** As the window says it, to those that were chosen there. */
    say: (text: string, ...to: string[]) => host.call('room.say', { groupId: group.id, text, to: to.map((name) => bots[name].id) }),
    /** All that was answered there, by whom, once it has come to so much. */
    async answers(count: number): Promise<string[]> {
      for (const deadline = Date.now() + 30_000; ; await new Promise((next) => setTimeout(next, 100))) {
        const messages = await read(), said = messages.flatMap(({ turns }) => turns.flatMap(({ botName, reply }: any) => (reply ? `${botName}: ${reply}` : [])))
        if (said.length >= count) return said
        if (Date.now() > deadline) throw new Error(`only this was said: ${JSON.stringify(messages)}\n${host.log()}`)
      }
    }
  }
}

describe('a room', { concurrency: AT_ONCE, timeout: 90_000 }, () => {
  test('one hands work to another maker\'s agent, and what came of it is in the room', async (t) => {
    const at = place('room-hands'), host = await openHost(t, at, played(at)), room = await openRoom(host, ['Ann', 'claude'], ['Kai', 'codex'])
    // Somebody who is not there listens in.
    const { bot: lou } = await host.orca('bots.create', { name: 'Lou', agent: 'claude', takingOver: true })
    await host.call('companion.listens', { companion: lou.id, to: [room.group.id] })
    await room.say('@Ann HAND[Kai: write the notice]')
    assert.deepEqual(await room.answers(2), ['Ann: @Kai write the notice', 'Kai: codex did what it was handed.'])

    const { sessionId } = await host.orca('bots.chat.open', { botId: lou.id })
    await host.say(sessionId, 'what did you hear?')
    const heard = await until('Lou to be told', () => lines(at('acts.jsonl')).find((one) => one.heard?.includes('what did you hear?')))
    assert.match(heard.heard, /You listen in on others[^]*The person to Ann: @Ann HAND\[Kai: write the notice\]\nAnn to Kai: @Kai write the notice/)
    await host.close()
  })

  test('begun anew it is about the same project, and has nothing of what was said before', async (t) => {
    const at = place('room-anew'), host = await openHost(t, at, played(at)), room = await openRoom(host, ['Ann', 'claude'], ['Kai', 'codex']), { project } = await host.call('project.open', { path: at('workspace') }), groupId = room.group.id
    await host.call('project.change', { project, rules: 'Write it short' })
    await host.call('project.about', { id: groupId, project })
    await room.say('Lentils tonight', 'Ann')
    await room.answers(1)
    const { threadId } = await host.orca('bots.groups.newThread', { groupId })
    await host.call('room.say', { groupId, threadId, text: 'Bread tomorrow', to: [room.bots.Kai.id] })
    const heard = await until('Kai to be told', () => lines(at('acts.jsonl')).find((one) => one.heard?.includes('Bread tomorrow')))
    assert.match(heard.heard, /Write it short/)
    assert.doesNotMatch(heard.heard, /Lentils/)
    assert.equal((await room.read()).length, 1, 'nor does the room have what was said there')
    await host.close()
  })

  test('what one answers late, below what was said since, goes with what it answers', async (t) => {
    const at = place('room-late'), host = await openHost(t, at, played(at)), room = await openRoom(host, ['Ann', 'claude'], ['Kai', 'codex']), { project } = await host.call('project.open', { path: at('workspace') })
    await host.call('project.change', { project, memory: 'none' })
    await host.call('project.about', { id: room.group.id, project })
    await room.say(`RUN["${process.execPath}" -e "setTimeout(() => console.log('The key is red'), 5000)"]`, 'Ann')
    await room.say('Good morning', 'Kai')
    await room.answers(1)
    // Asked while nothing was to be kept, it is answered once it is again.
    await host.call('project.change', { project, memory: 'daoris' })
    await room.answers(2)
    await room.say('The door is blue', 'Kai')
    await room.answers(3)
    const late = (await room.read()).find(({ turns }: any) => turns.some(({ reply }: any) => reply?.includes('The key is red')))
    assert.deepEqual([late.text, late.serves.text?.startsWith('RUN[')], ['', true])
    for (const { id } of Object.values(room.bots)) await host.call('companion.remembers', { companion: id })
    await host.close()
    const db = new DatabaseSync(at('data', 'memory.db'), { readOnly: true }), said = db.prepare("SELECT content FROM lyntai_memory_node WHERE scope = 'said'").all().map(({ content }) => content)
    db.close()
    assert.deepEqual(['The door is blue', 'Good morning', 'The key is red'].map((words) => said.filter((one) => String(one).includes(words)).length), [4, 0, 0], 'both have what was said since, and what was answered to it')
  })

  test('whoever was chosen has the words, whatever names stand in them, and an answer that hands on to nobody is the last', async (t) => {
    const at = place('room-chosen'), host = await openHost(t, at, played(at)), room = await openRoom(host, ['Ann', 'claude'], ['Kai', 'codex'])
    await host.call('settings.change', { arrangement: 'free' })
    await room.say('Please quote "@Ann" as it is', 'Kai')
    await room.answers(1)
    await delay(1_500)
    assert.deepEqual(await room.answers(1), ['Kai: codex heard: Please quote "@Ann" as it is'])
    await host.close()
  })

  test('whoever was picked while the words were written has them, wherever in them that was, and whoever answers there otherwise', async (t) => {
    const at = place('room-picked'), host = await openHost(t, at, played(at)), room = await openRoom(host, ['Ann', 'claude'], ['Kai', 'codex'])
    const answering = (replyMode: object) => host.orca('bots.groups.list').then(({ groups: [{ revision }] }) => host.orca('bots.groups.update', { groupId: room.group.id, revision, replyMode }))
    for (const [n, replyMode] of [{ kind: 'all' }, { kind: 'bot', botId: room.bots.Ann.id }, { kind: 'mentions' }].entries()) {
      await answering(replyMode)
      // Orca takes no name that follows right upon such a letter.
      await host.call('room.say', { groupId: room.group.id, text: `ask@Kai 看一下 ${n}`, to: [], picked: [room.bots.Kai.id] })
      const [message] = (await room.read()).slice(-1)
      assert.deepEqual(message.turns.map(({ botName }: any) => botName), ['Kai'], replyMode.kind)
      await room.answers(n + 1)
    }
    // A name that was only written goes with them, and one beside a choice that was made for all words does not.
    const taken = async (say: object) => { await host.call('room.say', { groupId: room.group.id, ...say }); return (await room.read()).at(-1).turns.map(({ botName }: any) => botName).toSorted() }
    assert.deepEqual(await taken({ text: '@Ann 和@Kai', to: [], picked: [room.bots.Kai.id] }), ['Ann', 'Kai'])
    assert.deepEqual(await taken({ text: '"@Ann" 和@Kai', to: [room.bots.Kai.id], picked: [] }), ['Kai'])
    assert.deepEqual(await taken({ text: '也问问@Kai', to: [room.bots.Ann.id], picked: [room.bots.Kai.id] }), ['Ann', 'Kai'])
    await host.close()
  })

  test('whoever listens everywhere hears a mail between two others once, and what is said to them only from whoever says it', async (t) => {
    const at = place('room-listens'), host = await openHost(t, at, played(at)), room = await openRoom(host, ['Ann', 'claude'], ['Kai', 'codex'])
    const { bot: lou } = await host.orca('bots.create', { name: 'Lou', agent: 'claude', takingOver: true })
    await host.call('companion.listens', { companion: lou.id, to: 'all' })
    const { sessionId: withAnn } = await host.orca('bots.chat.open', { botId: room.bots.Ann.id }), { sessionId: withLou } = await host.orca('bots.chat.open', { botId: lou.id })
    await host.say(withAnn, 'RUN[orca orchestration send --to bot:Kai --type question --subject Clock --body "CHECK778"]')
    await until('Kai to have it', () => lines(at('acts.jsonl')).find((one) => one.agent === 'codex' && one.heard?.includes('CHECK778')), 30_000)
    await host.say(withLou, 'ListenerB')
    const { heard } = await until('Lou to be told', () => lines(at('acts.jsonl')).find((one) => one.heard?.endsWith('ListenerB')))
    assert.match(heard, /You listen in on others[^]*\nAnn to Kai: Clock\n\nCHECK778/)
    // The first is in what the person had Ann do.
    assert.deepEqual([heard.match(/CHECK778/g).length, heard.match(/ListenerB/g).length], [2, 1])
    await host.close()
  })

  test('a companion hands work to a helper with the `orca` command, the arrangement says whose agent that is, and what came of it wakes them', async (t) => {
    const at = place('room-helper'), host = await openHost(t, at, played(at))
    await host.call('project.open', { path: at('workspace') })
    for (const agent of ['claude', 'codex']) await addAccount(host, at, agent, 'one@example.invalid')
    const { id: botId } = await host.call('companion.add', { name: 'Ann', maker: 'claude', nature: 'Calm.' }), { sessionId } = await host.orca('bots.chat.open', { botId })
    await host.follow(sessionId)
    const { id: lou } = await host.call('companion.add', { name: 'Lou', maker: 'claude', nature: 'Quiet.' }), { sessionId: withLou } = await host.orca('bots.chat.open', { botId: lou })
    await host.call('companion.listens', { companion: lou, to: 'all' })
    const start = (more: string) => host.say(sessionId, `RUN[orca orchestration worker-start --worktree name:workspace ${more}--task-title notice --spec "The notice"]`)
    const helpers = () => lines(at('acts.jsonl')).filter(({ cwd, heard }) => cwd === at('workspace') && heard.includes('The notice'))
    await start('--agent codex ')
    const sent = await until('the helper to be told', () => helpers()[0], 30_000)
    assert.equal(sent.agent, 'codex')
    assert.doesNotMatch(sent.heard, /have other agents work for you/, 'whoever was sent off does it themselves')
    await until('Ann to hear of it', () => lines(at('acts.jsonl')).find(({ heard, cwd }) => cwd?.endsWith('ann') && !heard.includes('RUN[') && /notice/.test(heard)), 30_000)
    // Whoever listens hears of that one, and nothing of one that never began.
    await host.say(sessionId, 'RUN[orca orchestration worker-start --worktree name:nowhere --agent codex --spec "The other notice"]')
    await until('that to come to nothing', () => lines(at('acts.jsonl')).find(({ command, out }) => command?.includes('nowhere') && /not found|no workspace/i.test(out)), 30_000)
    await host.say(withLou, 'what did you hear?')
    const { heard } = await until('Lou to be told', () => lines(at('acts.jsonl')).find((one) => one.heard?.endsWith('what did you hear?')))
    assert.match(heard, /Ann to Codex: The notice/)
    assert.doesNotMatch(heard, /Ann to Codex: The other notice/)
    // Once that helper is through, Ann remembers what somebody else did for her, and how it came out.
    const { activity: { workers: [{ worker }] } } = await host.orca('bots.activity', { botId }), lived = async () => (await host.call('companion.remembers', { companion: botId })).memories.filter(({ is }: any) => is === 'lived')
    assert.deepEqual(await lived(), [], 'it is still under way')
    await host.orca('orchestration.workerStop', { dispatch: worker.dispatchId })
    for (const deadline = Date.now() + 20_000; !(await lived()).length; await delay(100)) assert.ok(Date.now() < deadline, host.log())
    assert.deepEqual((await lived()).map(({ text, about }: any) => [text, about]), [['notice', { outcome: 'stopped', with: 'Codex', project: 'workspace' }]])
    await host.close()
  })

  test('Orca has what a helper named as made, that a companion did not answer and where they were asked, and what the person said by themselves', async (t) => {
    const at = place('room-reported'), host = await openHost(t, at, played(at))
    await host.call('project.open', { path: at('workspace') })
    for (const agent of ['claude', 'codex']) await addAccount(host, at, agent, 'one@example.invalid')
    const { id: botId } = await host.call('companion.add', { name: 'Ann', maker: 'claude', nature: 'Calm.' }), { sessionId } = await host.orca('bots.chat.open', { botId }), { id: kai } = await host.call('companion.add', { name: 'Kai', maker: 'codex', nature: 'Quiet.' }), { sessionId: withKai } = await host.orca('bots.chat.open', { botId: kai })
    await host.follow(sessionId)
    const back = async <What>(what: string, read: () => Promise<What | undefined>): Promise<What> => { for (const deadline = Date.now() + 40_000; ; await delay(200)) { const got = await read(); if (got) return got; assert.ok(Date.now() < deadline, `${what} did not come\n${host.log()}`) } }

    await host.say(sessionId, 'RUN[orca orchestration worker-start --worktree name:workspace --agent codex --task-title notice --spec "Write the notice. DONE notice.md"]')
    const worker = await back('the helper', async () => (await host.orca('orchestration.sessionWorkers', { session: sessionId })).workers.find(({ state }: any) => state === 'completed'))
    const { tasks } = await host.orca('orchestration.taskList', { run: worker.runId, brief: true }), { outcome, body, filesModified } = JSON.parse(tasks.find(({ id }: any) => id === worker.taskId).result)
    assert.deepEqual([outcome, body, filesModified], ['succeeded', 'Wrote it all down.', ['notice.md']])

    const spoken = async () => (await host.orca('agentSession.conversationOutline', { sessionId: worker.chatSessionId })).entries.map(({ preview }: any) => preview)
    assert.deepEqual(await spoken(), [], 'what they were sent off with is not the person\'s')
    await host.say(worker.chatSessionId, 'And the chairs?')
    assert.deepEqual(await back('the words', async () => { const all = await spoken(); return all.length ? all : undefined }), ['And the chairs?'])

    await host.say(sessionId, 'RUN[orca orchestration send --to bot:Kai --type question --chat new --subject Clock --body "What time is it?"]')
    const { body: { botRequest: { messageId } } } = await until('the question to stand there', () => host.find('status', (item: any) => !!item.body.botRequest)) as any
    const stands = await back('the end of it', async () => { const is = await host.orca('bots.request.outcome', { messageId }); return is.outcome ? is : undefined })
    assert.deepEqual([stands.outcome, stands.answer, !!stands.chatId, stands.chatId === withKai], ['unanswered', null, true, false])
    await host.close()
  })

  test('whoever listens hears of a helper once it has begun, however long it took to start, and not while it is starting', async (t) => {
    const at = place('room-helper-late'), host = await openHost(t, at, { ...played(at), STAND_IN_HELD: at('held') })
    await host.call('project.open', { path: at('workspace') })
    for (const agent of ['claude', 'codex']) await addAccount(host, at, agent, 'one@example.invalid')
    const add = async (name: string) => { const { id } = await host.call('companion.add', { name, maker: 'claude', nature: 'Calm.' }), { sessionId } = await host.orca('bots.chat.open', { botId: id }); await host.follow(sessionId); return { id, sessionId } }
    const ann = await add('Ann'), lou = await add('Lou'), hears = async (words: string): Promise<string> => {
      await host.say(lou.sessionId, words)
      return (await until('Lou to be told', () => lines(at('acts.jsonl')).find((one) => one.heard?.endsWith(words)))).heard
    }
    await host.call('companion.listens', { companion: lou.id, to: 'all' })
    await hears('hello')
    await host.say(ann.sessionId, 'hello Ann')
    await until('Ann to be there', () => lines(at('acts.jsonl')).find((one) => one.heard?.endsWith('hello Ann')))
    writeFileSync(at('held'), '')
    await host.say(ann.sessionId, 'RUN[orca orchestration worker-start --worktree name:workspace --agent codex --timeout-ms 1000 --task-title notice --spec "The late notice" --json]')
    const { out } = await until('it to be starting', () => lines(at('acts.jsonl')).find(({ command }) => command?.includes('late notice')), 60_000)
    assert.match(out, /"state": ?"(starting|outcome_unknown)"/)
    assert.doesNotMatch(await hears('and now?'), /Ann to Codex: The late notice/)
    rmSync(at('held'))
    await until('the helper to be at it', () => lines(at('acts.jsonl')).find(({ cwd, heard }) => cwd === at('workspace') && heard?.includes('The late notice')), 30_000)
    await delay(1_000)
    assert.match(await hears('and then?'), /Ann to Codex: The late notice/)
    await host.close()
  })

  test('stopped, all of them stop', async (t) => {
    const at = place('room-stops'), host = await openHost(t, at, played(at)), room = await openRoom(host, ['Ann', 'claude'], ['Kai', 'codex'])
    await room.say('@Ann @Kai SLOWLY')
    await until('both to be at it', () => new Set(lines(at('acts.jsonl')).map(({ agent }) => agent)).size === 2)
    await until('both to be said to be', () => [...host.statuses.values()].filter(({ status }) => status === 'working').length === 2)
    await host.orca('bots.groups.stop', { groupId: room.group.id })
    await until('both to stop', () => ![...host.statuses.values()].some(({ status }) => status === 'working'))
    const [message] = await room.read()
    assert.equal(message.turns.length, 2)
    await host.close()
  })

  test('another arrangement has another one do it, at once and after a start, and whoever is named still does it', async (t) => {
    const at = place('room-arranged'), host = await openHost(t, at, played(at)), room = await openRoom(host, ['Ann', 'claude'], ['Kai', 'codex'])
    // As the window has it for a new one.
    const answering = (replyMode: object) => host.orca('bots.groups.list').then(({ groups: [{ revision }] }) => host.orca('bots.groups.update', { groupId: room.group.id, revision, replyMode }))
    await answering({ kind: 'all' })
    await room.say('one')
    assert.deepEqual((await room.answers(2)).toSorted(), ['Ann: claude heard: one', 'Kai: codex heard: one'])
    await host.call('settings.change', { arrangement: 'turns' })
    for (const [n, words] of ['two', 'three', 'four'].entries()) {
      await room.say(words)
      await room.answers(n + 3)
    }
    await room.say('@Ann five')
    await room.answers(6)
    // Among those who are to answer there, and nobody else.
    await answering({ kind: 'bot', botId: room.bots.Kai.id })
    await room.say('six')
    const all = await room.answers(7)
    assert.deepEqual(all.slice(2), ['Ann: claude heard: two', 'Kai: codex heard: three', 'Ann: claude heard: four', 'Ann: claude heard: @Ann five', 'Kai: codex heard: six'])
    await host.close()
    const again = await openHost(t, at, played(at))
    assert.equal((await again.call('settings.read')).arrangement, 'turns')
    await again.close()
  })
})
