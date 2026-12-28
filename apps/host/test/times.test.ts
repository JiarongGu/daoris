// What a companion does at its time: stopping it stops that and nothing the person is at, and what was said there is to be found after a start.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { AT_ONCE, lines, openHost, place, until } from './host.ts'

const played = (at: (...path: string[]) => string) => ({ STAND_IN_SCRIPT: join(import.meta.dirname, 'acts.mjs'), STAND_IN_LOG: at('acts.jsonl') })
type Host = Awaited<ReturnType<typeof openHost>>
/** One of Ann's that says these words, begun now. */
async function begun(host: Host, botId: string, prompt: string, runsIn: 'chat' | 'new') {
  const { automation: { id: automation } } = await host.orca('automation.create', { name: 'Morning', prompt, rrule: '0 9 * * *', dtstart: Date.now(), timezone: 'Europe/Zurich', agentId: 'claude', bot: { botId, runsIn, resultsTo: 'none' } })
  const { run: { id: run } } = await host.orca('automation.runNow', { id: automation })
  const last = async () => (await host.orca('automation.runs', { automationId: automation })).runs[0]
  for (const deadline = Date.now() + 15_000; !(await last()).chatSessionId; await new Promise((next) => setTimeout(next, 50))) assert.ok(Date.now() < deadline, host.log())
  return { automation, run, last, stop: () => host.call('time.stop', { automation, run }) }
}

describe('what is done at its time', { concurrency: AT_ONCE, timeout: 90_000 }, () => {
  test('one that waits behind the person\'s words is taken back, and one that has its turn is stopped, and nothing else there', async (t) => {
    const at = place('time-stop'), host = await openHost(t, at, played(at)), { id } = await host.call('companion.add', { name: 'Ann', maker: 'claude' }), { sessionId: chat } = await host.orca('bots.chat.open', { botId: id })
    const heard = (text: string) => lines(at('acts.jsonl')).some((one) => one.heard?.includes(text)), working = () => host.statuses.get(chat).status === 'working'
    await host.follow(chat)
    await host.say(chat, 'SLOWLY, says the person')
    await until('her to be at it', () => heard('says the person') && host.find('message', (item) => item.body.role === 'assistant'))
    const waits = await begun(host, id, 'good morning', 'chat')
    assert.equal(await waits.stop(), 'stopped')
    assert.deepEqual([working(), (await waits.last()).status], [true, 'dispatch_failed'], 'the person\'s goes on')
    await host.act('agentSession.cancel', chat)
    await until('her to be free', () => !working())
    assert.ok(!heard('good morning'))

    const its = await begun(host, id, 'SLOWLY, says the clock', 'chat')
    await until('its turn', () => heard('says the clock') && working())
    assert.equal(await its.stop(), 'stopped')
    await until('her to be free', () => !working())
    await host.say(chat, 'SLOWLY, once more')
    await until('her to be at it', () => heard('once more') && working())
    assert.equal(await its.stop(), 'over')
    assert.ok(working())
    await host.close()
  })

  test('the conversation of one is there after a start, also where nobody ever opened it', async (t) => {
    const at = place('time-kept'), host = await openHost(t, at, played(at)), { id } = await host.call('companion.add', { name: 'Ann', maker: 'claude' }), { last } = await begun(host, id, 'good morning', 'new'), { chatSessionId } = await last()
    await until('it to be done', () => host.statuses.get(chatSessionId)?.lastAssistantMessage)
    await host.close()
    const again = await openHost(t, at, played(at)), { latestPrompt, lastAssistantMessage } = await until('it to be listed', () => again.statuses.get(chatSessionId))
    assert.deepEqual([latestPrompt, lastAssistantMessage], ['good morning', 'claude heard: good morning'])
    await again.close()
  })
})
