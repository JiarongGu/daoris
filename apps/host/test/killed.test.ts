// The host ended without warning, and one folder never served by two.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, test, type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { AGENTS, AT_ONCE, addAccount, alive, lines, openHost, place, textOf, until } from './host.ts'

/** Says whether these are gone, and has none outlive the test. Each is struck off once it was seen to be gone: seconds later Windows gives its number to
 *  whatever starts next, such as the host of another test, and that is not to be ended. */
function goneBy(t: TestContext, ...pids: number[]): () => boolean {
  let left = pids
  const areGone = () => !(left = left.filter(alive)).length
  t.after(() => areGone() || left.forEach((pid) => process.kill(pid)))
  return areGone
}

describe('a host killed while an agent waits for an answer', { concurrency: AT_ONCE, timeout: 60_000 }, () => {
  for (const agent of AGENTS) test(`${agent}: leaves no program, and says where it stopped without doing it again`, async (t) => {
    const at = place(`killed-${agent}`)
    const env = (run: string) => ({ STAND_IN_REPORT: at(`${run}.json`), STAND_IN_STAYS: 'yes' })

    const first = await openHost(t, at, env('first'))
    const sessionId = await first.begin(agent, undefined, { permissionMode: 'ask' })
    await first.say(sessionId, 'hello')
    await until('its question', () => first.find('approval'))
    const { pid, started } = lines(at('first.json')).at(-1)
    assert.deepEqual([pid, started].map(alive), [true, true])
    const areGone = goneBy(t, pid, started)
    await first.kill()
    await until('the agent and what it started to be gone', areGone, 5_000)

    const second = await openHost(t, at, env('second'))
    await second.follow(sessionId)
    const { items } = (await second.orca('agentSession.history', { sessionId, direction: 'tail' })).page
    const bodies = (kind: string) => items.filter((item: any) => item.body.kind === kind).map((item: any) => item.body)
    assert.deepEqual(items.filter((item: any) => item.body.kind === 'message').map(textOf), ['hello', 'First words and the rest.'])
    assert.deepEqual(bodies('turn').map(({ state }: any) => state), ['interrupted'])
    assert.deepEqual(bodies('approval').map(({ resolution }: any) => resolution.state), ['cancelled'])
    assert.match(bodies('status').at(-1).text, /stopped while this response was in progress/)

    await delay(3_000)
    assert.equal(existsSync(at('second.json')), false, 'nothing is started for it until the person says something')
    await second.say(sessionId, 'go on')
    const { resumed, heard } = await until('the agent to hear more', () => lines(at('second.json')).find(({ heard }) => heard.length))
    assert.equal(resumed, true)
    assert.ok(!JSON.stringify(heard).includes('hello'), 'what was said before is not sent again')
    await second.close()
  })
})

test('a window that no longer listens ends the host as closing it does', { timeout: 60_000 }, async (t) => {
  const at = place('deaf')
  const first = await openHost(t, at, { STAND_IN_REPORT: at('report.json') })
  const sessionId = await first.begin('claude', undefined, { permissionMode: 'ask' })
  await first.say(sessionId, 'hello')
  await until('its question', () => first.find('approval'))
  const exited = first.deafen()
  // Its answer is the first thing the host cannot write.
  first.call('makers.list').catch(() => {})
  assert.ok((await exited) === 0 || /all is kept/.test(first.log()), first.log())
  assert.equal(alive(lines(at('report.json'))[0].pid), false)

  const second = await openHost(t, at)
  const { items } = (await second.orca('agentSession.history', { sessionId, direction: 'tail' })).page
  assert.ok(items.some(({ body }: any) => body.kind === 'status' && /stopped/.test(body.text)), 'it says where it stopped')
  await second.close()
})

// On Windows a thread that told a program something and closed its input is there until the program has read that, or is gone.
test('a program that neither answers nor ends does not hold up the host', { timeout: 60_000 }, async (t) => {
  const at = place('never-ends')
  const host = await openHost(t, at, { STAND_IN_PERSON: at('person.txt') })
  await addAccount(host, at, 'codex', 'one@example.invalid')
  const code = `require('fs').writeFileSync('${at('pid.txt').replaceAll('\\', '/')}', String(process.pid)); setInterval(() => {}, 1000)`
  writeFileSync(at('programs', 'codex.cmd'), `@"${process.execPath}" -e "${code}"\r\n`)
  host.call('accounts.refresh').catch(() => {})
  const pid = await until('the limits to be asked for', () => existsSync(at('pid.txt')) && Number(readFileSync(at('pid.txt'), 'utf8')))
  const isGone = goneBy(t, pid)
  assert.deepEqual(await host.close(), [])
  assert.ok(isGone())
})

test('a thread that does not end is not waited for once all is kept, and the host says which it was', { timeout: 60_000 }, async (t) => {
  // Nothing gets in between while native code works.
  const busy = `new Worker("require('node:crypto').pbkdf2Sync('a', 'b', 40_000_000, 64, 'sha512')", { eval: true, name: 'counts' }).unref()`
  const at = place('thread'), host = await openHost(t, at, {}, `--import=data:text/javascript,${encodeURIComponent(`import { isMainThread, Worker } from 'node:worker_threads'; if (isMainThread) setTimeout(() => ${busy}, 300)`)}`)
  await delay(1_000)
  assert.deepEqual(await host.close(), ['counts'])
  assert.match(host.log(), /all is kept[^]*counts/)
  await (await openHost(t, at)).close()
})

test('a folder is served by one host: a second is refused, and a killed one gives way', { timeout: 60_000 }, async (t) => {
  const at = place('one-host')
  const first = await openHost(t, at)
  await assert.rejects(openHost(t, at), new RegExp(`the host exited with 3\\n[^]*another Daoris host is using this folder[^]*pid ${first.pid}`))
  assert.ok((await first.call('makers.list')).length, 'the first goes on')
  await first.kill()
  const third = await openHost(t, at)
  await third.close()
  await (await openHost(t, at)).close()
})
