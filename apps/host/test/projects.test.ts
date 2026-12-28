// What is known in a project: kept there by one agent, told to the next, and nobody's own. And what a companion makes where no project was chosen.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { lines, openHost, place, textOf, until } from './host.ts'

type Host = Awaited<ReturnType<typeof openHost>>
const played = (at: (...path: string[]) => string) => ({ STAND_IN_SCRIPT: join(import.meta.dirname, 'acts.mjs'), STAND_IN_LOG: at('acts.jsonl') })
const said = (host: Host, sessionId: string, text: string) => until(`"${text}"`, () => host.find('message', (item) => item.sessionId === sessionId && item.body.role === 'assistant' && textOf(item).includes(text)))

test('what one agent has kept in a project the next one is told there, a companion too unless she goes without', { timeout: 90_000 }, async (t) => {
  const at = place('project-known'), host = await openHost(t, at, played(at)), { project, workspace } = await host.call('project.open', { path: at('workspace') })
  await host.call('project.change', { project, name: 'Kitchen', rules: 'Keep the negatives.' })
  /** Says it in a conversation, and gives back what its agent heard. */
  const tell = async (sessionId: string, words: string): Promise<{ heard: string; tools: string[] }> => {
    await host.say(sessionId, words)
    return until(`"${words}" to be heard`, () => lines(at('acts.jsonl')).find((one) => one.session === sessionId && one.heard?.endsWith(words)))
  }
  // However tight the person has it, nobody is asked for leave to have something remembered.
  const first = await host.begin('claude', workspace, { permissionMode: 'ask' })
  const { heard } = await tell(first, 'KEEP[Dates are written day first.]')
  assert.match(heard, /## The project: Kitchen\n\nThis holds for all work here, in the person's words:\nKeep the negatives\./)
  await said(host, first, '"ref":"memory::1"')
  // It comes once it is spoken of. What holds always only the person says.
  const told = /This may have to do with it:\n- Dates are written day first\. \(Claude, [-\d]+\)/
  const second = await host.begin('codex', workspace)
  assert.match((await tell(second, 'How are dates written, one')).heard, told)
  assert.doesNotMatch((await tell(second, 'How are dates written, two')).heard, /The project:/, 'it is told once')
  // Gone back to before it was told, it does not know any more.
  const { itemId } = host.find('message', (item) => item.sessionId === second && item.body.role === 'user' && textOf(item).endsWith(', one'))!
  await host.call('talk.rewind', { sessionId: second, itemId })
  assert.match((await tell(second, 'How are dates written, once more')).heard, told)

  const { id: ann } = await host.call('companion.add', { name: 'Ann', maker: 'claude', nature: 'Calm.' })
  const open = async (about: object) => {
    const { sessionId } = await host.orca('bots.session.start', { botId: ann })
    await host.call('project.about', { id: sessionId, ...about })
    await host.follow(sessionId)
    return sessionId
  }
  const hers = (await tell(await open({ project }), 'How are dates written, three')).heard
  assert.match(hers, told)
  assert.ok(hers.includes(`in this folder, and not in your own: ${at('workspace').replaceAll('\\', '/')}`), 'she works from her own home')
  assert.ok(!heard.includes('not in your own'))
  const without = await open({ project, alone: true }), { heard: alone } = await tell(without, 'How are dates written, four')
  assert.match(alone, /Keep the negatives\./)
  assert.doesNotMatch(alone, told)
  // What is hers she has there too, and nothing of what is known in any project.
  const uses = async (sessionId: string, order: string) => { await host.say(sessionId, order); return (await until('it to be used', () => lines(at('acts.jsonl')).findLast((one) => one.session === sessionId && one.used && order.includes(one.used)))).answer }
  for (const name of ['project_lookup', 'projects_ask']) assert.match(await uses(without, `USE[${name} {"query":"dates"}]`), /there is no tool called/)
  assert.match(await uses(without, 'USE[memory_lookup {"query":"negatives"}]'), /"items"/)
  assert.doesNotMatch((await tell(await open({}), 'five')).heard, /The project:/)
  assert.deepEqual((await host.call('companion.remembers', { companion: ann })).memories, [], 'it is not hers')
  // Somebody at work elsewhere asks for it, and is told whose it is.
  mkdirSync(at('studio'))
  const { workspace: studio } = await host.call('project.open', { path: at('studio') }), elsewhere = await host.begin('codex', studio)
  // That something is known there she is told by itself, and not what: that is for her to ask.
  const { heard: near } = await tell(elsewhere, 'How are dates written here?')
  assert.match(near, /settled in another project already: Kitchen\./)
  assert.doesNotMatch(near, /day first/)
  assert.match(await uses(elsewhere, 'USE[projects_ask {"query":"dates"}]'), /"project":"Kitchen","says":"Dates are written day first\.","by":"Claude","day":"[-\d]+","holds":true/)

  // Kept in the project's own documents, it is told from there. Where nothing more is to be kept, what was known until then still is, and there is nothing to add to it with.
  await host.call('project.change', { project, memory: 'documents' })
  const documents = await tell(await host.begin('claude', workspace), 'How are dates written, six')
  assert.match(documents.heard, /this folder's own AGENTS\.md and docs/)
  assert.doesNotMatch(documents.heard, told)
  await host.call('project.change', { project, memory: 'none' })
  const last = await host.begin('claude', workspace), { heard: nowhere } = await tell(last, 'How are dates written, seven')
  assert.match(nowhere, told)
  assert.doesNotMatch(nowhere, /AGENTS\.md|project_remember/)
  assert.match(await uses(last, 'USE[project_lookup {"query":"dates"}]'), /Dates are written day first/)
  assert.match(await uses(last, 'USE[project_remember {"content":"Nothing"}]'), /there is no tool called/)
  await host.call('project.change', { project, memory: 'daoris' })
  await host.call('project.keep', { project, text: 'Dates are written with a dash.', replaces: 1, why: 'the printer wants it so' })
  // What the person says there holds always, so whoever knew the one before is told what took its place, and why.
  assert.match((await tell(second, 'eight')).heard, /This always holds here:\n- Dates are written with a dash\. \(the person, [-\d]+; before, it was: Dates are written day first\.; why: the printer wants it so\)/)
  await host.close()

  const again = await openHost(t, at, played(at)), { projects: [kitchen] } = await again.call('project.list')
  assert.deepEqual([kitchen.name, kitchen.rules, kitchen.memory], ['Kitchen', 'Keep the negatives.', 'daoris'])
  assert.deepEqual((await again.call('project.remembers', { project })).memories.map(({ text, by, until }: any) => [text, by, until === undefined]), [['Dates are written day first.', 'Claude', false], ['Dates are written with a dash.', 'the person', true]])
  await again.close()
})

test('another maker\'s agent is told of the project anew, and one that was taken back of what holds no more, a companion too', { timeout: 90_000 }, async (t) => {
  const at = place('project-heard'), host = await openHost(t, at, played(at)), { project, workspace } = await host.call('project.open', { path: at('workspace') })
  const keep = (text: string) => host.call('project.keep', { project, text }), hers = (sessionId: string) => lines(at('acts.jsonl')).filter((one) => one.session === sessionId)
  const tell = async (sessionId: string, words: string, agent?: string): Promise<string> => {
    await host.say(sessionId, words, agent ? { targetSelection: { agent, options: {} } } : {})
    const { heard } = await until(`"${words}" to be heard`, () => hers(sessionId).find((one) => one.heard?.endsWith(words) && (!agent || one.agent === agent)))
    await until('the turn to end', () => host.statuses.get(sessionId)?.status === 'idle')
    return heard
  }
  const back = async (sessionId: string, words: string) => {
    const { itemId } = host.find('message', (item) => item.sessionId === sessionId && item.body.role === 'user' && textOf(item) === words)!
    await host.call('talk.rewind', { sessionId, itemId })
  }
  await keep('Dates are written day first.')
  const talk = await host.begin('codex', workspace)
  assert.match(await tell(talk, 'one'), /This always holds here:\n- Dates are written day first\. \(the person, [-\d]+\)/)
  await tell(talk, 'two')
  await host.call('project.takeBack', { project, id: 1 })
  await back(talk, 'two')
  assert.match(await tell(talk, 'three'), /This does not hold here any more:\n- Dates are written day first\./, 'the first words are still there, and what came with them')
  assert.doesNotMatch(await tell(talk, 'four'), /The project:/)
  // Its maker makes a summary of it all while words are on their way.
  await tell(talk, 'SUMS')
  assert.match(await tell(talk, 'and then'), /What will help whoever works in this project next/)
  assert.doesNotMatch(await tell(talk, 'and now'), /The project:/)

  await keep('Albums are in English.')
  assert.match(await tell(talk, 'five', 'claude'), /What will help whoever works in this project next[^]*Albums are in English\./)
  await host.call('project.change', { project, memory: 'none' })
  assert.match(await tell(talk, 'six', 'codex'), /The person wants nothing kept/)
  await host.call('project.change', { project, memory: 'daoris' })

  const { id: ann } = await host.call('companion.add', { name: 'Ann', maker: 'claude', nature: 'Calm.' }), { sessionId: withAnn } = await host.orca('bots.session.start', { botId: ann })
  await host.call('project.about', { id: withAnn, project })
  await host.follow(withAnn)
  await tell(withAnn, 'seven')
  await tell(withAnn, 'eight')
  await back(withAnn, 'seven')
  assert.match(await tell(withAnn, 'nine'), /Albums are in English\./)
  assert.doesNotMatch(await tell(withAnn, 'ten'), /The project:/, 'and it is told once')
  assert.doesNotMatch(host.log(), /delivering a queued message failed/)
  await host.close()
})

test('the folder that was chosen for a companion is hers to look at as her own is, beside what came with the words, and no other is', { timeout: 60_000 }, async (t) => {
  const at = place('project-folder'), host = await openHost(t, at, played(at)), { project } = await host.call('project.open', { path: at('workspace') })
  const { id: ann } = await host.call('companion.add', { name: 'Ann', maker: 'claude', nature: 'Calm.' }), folder = (path: string) => resolve(path).toLowerCase()
  const { path: picture } = await host.call('file.keep', { name: 'dot.png', base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' })
  const hers = async (about: object) => { const { sessionId } = await host.orca('bots.session.start', { botId: ann }); await host.call('project.about', { id: sessionId, ...about }); await host.follow(sessionId); return sessionId }
  /** What Claude was last told that it may look at as it heard this. */
  const told = async (sessionId: string, words: string, ...paths: string[]): Promise<string[]> => {
    await host.act('agentSession.send', sessionId, { body: { kind: 'message', role: 'user', blocks: [{ type: 'text', text: words }, ...paths.map((path) => ({ type: 'image-ref', path }))] } })
    const { folders = [] } = await until(`"${words}" to be heard`, () => lines(at('acts.jsonl')).find((one) => one.session === sessionId && one.heard?.includes(words)))
    await until('the turn to end', () => host.statuses.get(sessionId)?.status === 'idle')
    return folders.map(folder)
  }
  const there = await hers({ project })
  assert.deepEqual(await told(there, 'one'), [folder(at('workspace'))])
  assert.deepEqual(await told(there, 'two', picture), [at('workspace'), dirname(picture)].map(folder))
  assert.deepEqual(await told(await hers({}), 'three'), [])
  await host.close()
})

test('what a companion makes where no project was chosen is told of, and not what is hers to go by', { timeout: 60_000 }, async (t) => {
  const at = place('project-none'), host = await openHost(t, at, played(at)), since = Date.now()
  mkdirSync(at('other'))
  const { id: ann } = await host.call('companion.add', { name: 'Ann', maker: 'claude', nature: 'Calm.' }), { sessionId } = await host.orca('bots.session.start', { botId: ann })
  await host.follow(sessionId)
  await host.say(sessionId, 'WRITE[alone.txt: here]')
  await said(host, sessionId, 'Wrote alone.txt.')
  assert.deepEqual((await host.call('talk.changed', { companions: [ann], since })).map(({ path }: { path: string }) => path), [at('data', 'state', 'bots', 'ann', 'alone.txt')])
  await host.close()
})
