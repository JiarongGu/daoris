// What a companion reaches beyond files: pages of the web, which are in the window, and other programs on this computer. Both only as long as the person has the plugin
// for it open.
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test, type TestContext } from 'node:test'
import { AT_ONCE, lines, openHost, place, until } from './host.ts'

/** Ann, and what comes of a command that she runs. */
async function ann(t: TestContext, name: string) {
  const at = place(name), host = await openHost(t, at, { STAND_IN_SCRIPT: join(import.meta.dirname, 'acts.mjs'), STAND_IN_LOG: at('acts.jsonl') }), { id } = await host.call('companion.add', { name: 'Ann', maker: 'claude' })
  const { sessionId } = await host.orca('bots.session.start', { botId: id }), workspace = (await host.call('companion.list'))[0].workspace as string
  const ran = (command: string) => lines(at('acts.jsonl')).filter((one) => one.command === command)
  return {
    host, workspace, sessionId, at, temporary: () => readdirSync(at('data', 'temp'), { recursive: true, encoding: 'utf8' }),
    async runs(command: string): Promise<string> {
      const before = ran(command).length
      await host.say(sessionId, `RUN[${command}]`)
      return (await until(`${command} to be done`, () => ran(command)[before])).out
    }
  }
}

describe('what a companion reaches', { concurrency: AT_ONCE, timeout: 120_000 }, () => {
  test('what she wants done with a page is done by the window, and she hears what came of it as Orca would say it', async (t) => {
    const { host, workspace, sessionId, at, runs, temporary } = await ann(t, 'pages'), asked: { method: string; session?: string; given: Record<string, unknown>[] }[] = []
    let forgotten = 0
    host.answers['pages.forget'] = () => { forgotten++; return {} }
    host.answers['pages.run'] = (one) => { asked.push(one); return one.method === 'browserTabCreate' ? { got: { browserPageId: 'page-1' } } : one.method === 'browserScreenshot' ? { got: { data: 'AAAA', format: 'png' } } : { wrong: { code: 'browser_stale_ref', message: 'Look at it again.' } } }
    assert.match(await runs('orca browser tab list --json'), /browser_unavailable/)
    assert.doesNotMatch(await runs('orca skills get orca-cli'), /built-in browser|orca computer/i)
    assert.equal(asked.length, 0)

    await host.call('plugin.open', { plugin: 'browser' })
    assert.match(await runs('orca skills get orca-cli'), /built-in browser/i)
    assert.match(await runs('orca browser tab create --url https://example.com --json'), /page-1/)
    const { method, session, given: [first] } = asked[0]!
    assert.equal(session, sessionId)
    assert.deepEqual([method, first!.url, first!.worktree], ['browserTabCreate', 'https://example.com', `id:${workspace}`])
    assert.match(await runs('orca browser click --page page-1 --element @e1 --json'), /browser_stale_ref/)
    assert.match(await runs('orca browser screenshot --page page-1 --json'), /screenshot\.png/)
    assert.equal(temporary().filter((path) => path.endsWith('.png')).length, 1)

    mkdirSync(at('data', 'temp', 'orca-browser-report'))
    let closing: Promise<unknown> | undefined
    host.answers['pages.run'] = () => {
      closing = host.call('plugin.close', { plugin: 'browser' })
      return { got: { data: 'AAAA', format: 'png' } }
    }
    await runs('orca browser screenshot --page page-1 --json')
    await closing
    assert.equal(forgotten, 1)
    assert.ok(temporary().includes('orca-browser-report'))
    assert.deepEqual(temporary().filter((path) => path.endsWith('.png')), [], 'pictures she took of a page')
    asked.length = 0
    assert.match(await runs('orca browser tab list --json'), /browser_unavailable[^]*closed in Daoris[^]*上网页/)
    assert.equal(asked.length, 0)
    await host.close()
  })

  test('she works another program only while that is open, and what does it is brought along', { skip: process.platform === 'win32' ? false : 'what works a program is only brought along on Windows' }, async (t) => {
    const { host, runs } = await ann(t, 'hands')
    assert.match(await runs('orca computer capabilities --json'), /closed in Daoris/)
    await host.call('plugin.open', { plugin: 'computer' })
    assert.match(await runs('orca computer capabilities --json'), /"provider"/)
    await host.call('plugin.close', { plugin: 'computer' })
    assert.match(await runs('orca computer capabilities --json'), /closed in Daoris/)
    await host.close()
  })
})
