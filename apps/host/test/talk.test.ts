// A conversation with one agent: in a folder of pictures, in a repository, and where there is nothing at all.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { AT_ONCE, alive, lines, openHost, place, textOf, until } from './host.ts'

const played = (at: (...path: string[]) => string) => ({ STAND_IN_SCRIPT: join(import.meta.dirname, 'acts.mjs'), STAND_IN_LOG: at('acts.jsonl') })
const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=Somebody', '-c', 'user.email=somebody@example.invalid', ...args], { cwd, encoding: 'utf8', windowsHide: true })
const said = (host: Awaited<ReturnType<typeof openHost>>, sessionId: string, text: string) => until(`"${text}"`, () => host.find('message', (item) => item.sessionId === sessionId && item.body.role === 'assistant' && textOf(item).includes(text)))

describe('a conversation begins at once, wherever it is to be', { concurrency: AT_ONCE, timeout: 90_000 }, () => {
  test('in a folder that is no repository, and it is told to write over nothing', async (t) => {
    const at = place('talk-folder')
    mkdirSync(at('pictures'))
    writeFileSync(at('pictures', 'one.jpg'), 'one')
    const host = await openHost(t, at, played(at)), { workspace, project } = await host.call('project.open', { path: at('pictures') }), since = Date.now()
    const sessionId = await host.begin('claude', workspace)
    await host.say(sessionId, 'WRITE[one-smaller.jpg: small]')
    await said(host, sessionId, 'Wrote one-smaller.jpg.')
    assert.deepEqual(readdirSync(at('pictures')).sort(), ['one-smaller.jpg', 'one.jpg'])
    // Whatever way a file came there it is told of, also a copy, which has the time of what it was made from.
    utimesSync(at('pictures', 'one.jpg'), new Date(0), new Date(0))
    await host.say(sessionId, `RUN[copy one.jpg two.jpg]`)
    await said(host, sessionId, 'It ran:')
    assert.deepEqual((await host.call('talk.changed', { project, since })).map(({ path }: { path: string }) => path), ['two.jpg', 'one-smaller.jpg'])
    await host.say(sessionId, 'and now?')
    await said(host, sessionId, 'claude heard: and now?')
    const heard = lines(at('acts.jsonl')).flatMap((one) => one.heard?.includes('nothing brings back a file') ?? [])
    assert.deepEqual(heard, [true, false, false], 'it is told once')
    assert.match(lines(at('acts.jsonl')).find((one) => one.heard).heard, /With `orca` on the command line you can have other agents work for you/)
    // The same folder is the same project.
    assert.equal((await host.call('project.open', { path: at('pictures') })).workspace, workspace)
    await until('it to have a name', () => host.names.get(sessionId))
    await host.close()
    // Nothing of what Orca keeps goes into the person's own folders.
    assert.deepEqual(readdirSync(at('person')).filter((name) => !['.claude', '.claude.json', '.codex', 'AppData', 'elsewhere'].includes(name)), [])
  })

  test('its files are found by name, it is named, gone on from in another one, and deleted, each as the window asks for it', async (t) => {
    const at = place('talk-ways'), host = await openHost(t, at, played(at)), { workspace } = await host.call('project.open', { path: at('workspace') })
    writeFileSync(at('workspace', 'notice.md'), 'hello\n周六停水\n')
    // Orca has a program for this that has to have come along.
    assert.deepEqual((await host.orca('files.searchPaths', { worktree: `id:${workspace}`, query: 'noti', limit: 12 })).files.map(({ relativePath }: any) => relativePath), ['notice.md'])
    assert.deepEqual((await host.orca('files.search', { worktree: `id:${workspace}`, query: '停水', maxResults: 60 })).files.map(({ relativePath, matches: [first] }: any) => [relativePath, first.line, first.lineContent]), [['notice.md', 2, '周六停水']])
    const sessionId = await host.begin('claude', workspace)
    await host.say(sessionId, 'the first')
    await said(host, sessionId, 'claude heard: the first')
    await until('it to have a name', () => host.names.get(sessionId))
    await host.orca('agentSession.rename', { sessionId, name: 'Dinner' })
    await until('the name the person gave it', () => host.names.get(sessionId) === 'Dinner')
    const branch = randomUUID(), { itemId: throughItemId } = host.find('message', (item) => item.sessionId === sessionId && item.body.role === 'assistant')!
    await host.act('agentSession.create', branch, { worktree: `id:${workspace}`, agent: 'claude', forkFrom: { sessionId, throughItemId } })
    await host.follow(branch)
    await said(host, branch, 'claude heard: the first')
    const { conversationCommands, forkSupport, current } = await host.orca('agentSession.options', { sessionId })
    assert.deepEqual([conversationCommands, forkSupport, current.interactionMode], [['clear', 'compact'], 'supported', 'default'])
    assert.equal((await host.orca('agentSession.delete', { sessionId })).outcome, 'deleted')
    assert.ok(host.statuses.get(branch), 'what was gone on from it stays')
    await host.close()
  })

  test('in a repository, where Orca\'s git goes with it', async (t) => {
    const at = place('talk-git')
    mkdirSync(at('code'))
    writeFileSync(at('code', 'a.txt'), 'a\n')
    for (const args of [['init', '-q', '-b', 'main'], ['add', '.'], ['commit', '-q', '-m', 'begin']]) git(at('code'), ...args)
    const host = await openHost(t, at, played(at)), { workspace, project } = await host.call('project.open', { path: at('code') }), since = Date.now()
    const sessionId = await host.begin('codex', workspace)
    await host.say(sessionId, 'WRITE[a.txt: b]')
    await said(host, sessionId, 'Wrote a.txt.')
    assert.ok(!lines(at('acts.jsonl')).some((one) => one.heard.includes('nothing brings back a file')))
    assert.deepEqual((await host.call('talk.changed', { project, since })).map(({ path }: { path: string }) => path), ['a.txt'])
    const { itemId } = host.find('message', (item) => item.body.role === 'user')!
    const point = await host.call('talk.rewindCheckpoint', { sessionId, itemId })
    assert.deepEqual([point.canRestoreFiles, point.files], [true, [{ path: 'a.txt', change: 'overwritten' }]])
    await host.call('talk.rewind', { sessionId, itemId, restoreFiles: true, seen: point.seen })
    assert.equal(readFileSync(at('code', 'a.txt'), 'utf8'), 'a\n')
    // What was committed since was made here all the same, though Git has nothing more to say of it.
    writeFileSync(at('code', 'a.txt'), 'c\n')
    git(at('code'), 'commit', '-q', '-a', '-m', 'on')
    assert.deepEqual((await host.call('talk.changed', { project, workspace, since })).map(({ path }: { path: string }) => path), ['a.txt'])
    await host.close()
  })

  test('in a copy of a repository, made as the person has it, and what was said there stays once the copy is gone', async (t) => {
    const at = place('talk-copy')
    mkdirSync(at('code'))
    writeFileSync(at('code', 'a.txt'), 'a\n')
    for (const args of [['init', '-q', '-b', 'main'], ['config', 'user.name', 'Somebody'], ['config', 'user.email', 'somebody@example.invalid'], ['add', '.'], ['commit', '-q', '-m', 'begin'], ['branch', 'next']]) git(at('code'), ...args)
    const host = await openHost(t, at, played(at)), { workspace, project } = await host.call('project.open', { path: at('code') }), listed = async () => (await host.call('project.list')).projects[0]!
    await host.call('project.change', { project, base: 'refs/heads/next' })
    const first = await host.begin('claude', workspace)
    await host.say(first, 'RUN[orca worktree create --repo name:code --name try-it]')
    await said(host, first, 'It ran:')
    const copy = (await listed()).workspaces.find((one: { isMain: boolean }) => !one.isMain)!, worktree = `id:${copy.id}`
    assert.equal(copy.base, 'refs/heads/next')
    // Somebody else's, taken over from the project before anything was done there. Windows can have a file be some milliseconds older than the clock says.
    const since = Date.now() - 20
    writeFileSync(at('code', 'c.txt'), 'c\n')
    git(at('code'), 'add', '.')
    git(at('code'), 'commit', '-q', '-m', 'add c')
    git(copy.folder, 'merge', '-q', 'main')
    const inside = await host.begin('claude', copy.id)
    await host.say(inside, 'WRITE[b.txt: b]')
    await said(host, inside, 'Wrote b.txt.')
    await host.orca('git.bulkStage', { worktree, filePaths: ['b.txt'] })
    assert.equal((await host.orca('git.commit', { worktree, message: 'add b' })).success, true)
    const made = async (where: string) => (await host.call('talk.changed', { project, workspace: where, since })).map(({ path }: { path: string }) => path)
    assert.deepEqual([await made(copy.id), await made(workspace)], [['b.txt'], ['c.txt']])
    const { summary, entries } = await host.orca('git.branchCompare', { worktree, baseRef: copy.base })
    assert.deepEqual([summary.status, summary.commitsAhead, entries.map(({ path }: any) => path)], ['ready', 2, ['b.txt', 'c.txt']])
    await host.orca('worktree.rm', { worktree, force: true, waitForBackgroundRemoval: true })
    assert.deepEqual([existsSync(copy.folder), (await listed()).workspaces.length], [false, 1])
    await until('the conversation to be there still, and nobody at work in it', () => host.statuses.get(inside)?.status === 'idle')
    assert.match(git(at('code'), 'branch', '--list'), /try-it/, 'and so is what was not taken in')
    await host.call('project.change', { project, base: null })
    assert.equal((await listed()).base, undefined)
    await host.close()
  })

  test('only what the person was shown is committed and sent, and what they staged themselves stays as it is until then', async (t) => {
    const at = place('talk-commit'), code = at('code'), write = (name: string, text: string) => writeFileSync(join(code, name), text), shown = () => git(code, 'log', '-1', '--name-only', '--format=%s').split('\n').filter(Boolean)
    mkdirSync(code)
    write('a.txt', 'one\ntwo\n')
    for (const args of [['init', '-q', '-b', 'main'], ['config', 'user.useConfigOnly', 'true'], ['config', 'core.autocrlf', 'false'], ['add', '.'], ['commit', '-q', '-m', 'begin'], ['branch', 'other'], ['init', '-q', '--bare', at('far')], ['remote', 'add', 'origin', at('far')]]) git(code, ...args)
    const host = await openHost(t, at, played(at)), { workspace } = await host.call('project.open', { path: code }), see = () => host.call('tree.see', { workspace }), commit = (seen: object) => host.call('tree.commit', { workspace, message: 'change a', seen })
    // One line of it was picked out by hand, and another one goes on being written.
    write('a.txt', 'one\n2\n')
    git(code, 'add', 'a.txt')
    write('a.txt', 'ONE\n2\n')
    const staged = git(code, 'diff', '--cached')
    // Nobody here can put it into words, and is asked all the same.
    await host.orca('git.generateCommitMessage', { worktree: `id:${workspace}` })
    const before = await see()
    assert.equal(git(code, 'diff', '--cached'), staged)
    write('b.txt', 'late\n')
    assert.equal(await commit(before), 'moved')
    assert.deepEqual([shown(), git(code, 'diff', '--cached')], [['begin', 'a.txt'], staged])
    assert.equal(await commit(await see()), 'nobody')
    await host.call('tree.sign', { workspace, name: 'Somebody', email: 'somebody@example.invalid' })
    assert.equal(await commit(await see()), 'committed')
    assert.deepEqual([shown(), git(code, 'status', '--short')], [['change a', 'a.txt', 'b.txt'], ''])

    const main = await see(), send = (seen: object) => host.call('tree.send', { workspace, publish: true, seen })
    git(code, 'checkout', '-q', 'other')
    assert.deepEqual([await send(main), await commit(main), git(at('far'), 'branch', '--list')], ['moved', 'moved', ''])
    git(code, 'checkout', '-q', 'main')
    assert.equal(await send(main), 'sent')
    assert.equal(git(at('far'), 'rev-parse', 'refs/heads/main'), git(code, 'rev-parse', 'HEAD'))
    await host.close()
  })

  test('where there is nothing, and it goes on there after a start', async (t) => {
    const at = place('talk-nothing')
    const host = await openHost(t, at, played(at)), { worktrees } = await host.orca('worktree.list', {})
    const home = worktrees[0]
    assert.ok(home.path.startsWith(at('data')), home.path)
    const sessionId = await host.begin('grok', home.id)
    await host.say(sessionId, 'WRITE[plan.md: go]')
    await said(host, sessionId, 'Wrote plan.md.')
    assert.ok(existsSync(join(home.path, 'plan.md')))
    await host.close()
    const again = await openHost(t, at, played(at))
    assert.equal((await until('it to be listed', () => again.statuses.get(sessionId))).workspaceId, home.id)
    await again.follow(sessionId)
    await again.say(sessionId, 'still there?')
    await said(again, sessionId, 'grok heard: still there?')
    await again.close()
  })
})

test('it asks where it is to ask, is stopped, goes on with another maker\'s agent and is deleted', { timeout: 90_000 }, async (t) => {
  const at = place('talk-asks'), host = await openHost(t, at, played(at)), { workspace } = await host.call('project.open', { path: at('workspace') })
  const sessionId = await host.begin('claude', workspace, { permissionMode: 'ask' })
  await host.say(sessionId, 'ASK[del everything]')
  const question = await until('its question', () => host.find('approval', (item) => item.body.resolution.state === 'pending'))
  assert.equal(host.statuses.get(sessionId).status, 'attention')
  await host.act('agentSession.respondToApproval', sessionId, { itemId: question.itemId, expectedRevision: question.revision, optionId: question.body.options.find((one: any) => one.intent === 'reject_once').id })
  await said(host, sessionId, 'I may not.')

  await host.say(sessionId, 'SLOWLY')
  await said(host, sessionId, 'I am at it.')
  const { pid } = lines(at('acts.jsonl')).at(-1)
  await host.act('agentSession.cancel', sessionId)
  await until('it to stop', () => host.statuses.get(sessionId).status === 'idle')

  await host.say(sessionId, 'who are you?', { targetSelection: { agent: 'codex' } })
  await said(host, sessionId, 'codex heard: who are you?')
  assert.match(lines(at('acts.jsonl')).at(-1).heard, /del everything/, 'it knows what came before')

  assert.equal((await host.orca('agentSession.delete', { sessionId })).outcome, 'deleted')
  await until('it to be gone', () => !alive(pid))
  await host.close()
})
