// Work that goes on when an account is used up: on another one, or on the same once it has room again.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { describe, test, type TestContext } from 'node:test'
import { accountsOf, env, HOUR, MAKERS, ONE, TWO, type At, type Host } from './accounts.ts'
import { AT_ONCE, addAccount as add, limit, lines, openHost, place, saved, until } from './host.ts'

/** What a conversation that a limit stopped waits for. */
const waitsFor = (host: Host) => [...host.statuses.values()].findLast(({ usageLimitContinue }) => usageLimitContinue)?.usageLimitContinue

describe('work goes on when an account is used up', { concurrency: AT_ONCE, timeout: 120_000 }, () => {
  /** A host with both accounts, and a conversation in it that was given a job. */
  async function begin(t: TestContext, name: string, agent: string, limits: () => Record<string, number>) {
    const at = place(`${name}-${agent}`)
    limit(at, {})
    const host = await openHost(t, at, env(at))
    const one = await add(host, at, agent, ONE)
    const two = await add(host, at, agent, TWO)
    const sessionId = await host.begin(agent)
    limit(at, limits())
    await host.say(sessionId, JSON.stringify({ job: 'report' }))
    return { at, host, one, two, sessionId }
  }
  const job = (at: At) => existsSync(at('workspace', 'job.txt')) && readFileSync(at('workspace', 'job.txt'), 'utf8')
  const DONE = 'began report\nfinished report\n'
  /** What the agent that finished the job was started as and told. */
  function finishedBy(at: At) {
    const { email, resumed, heard } = lines(at('report.json')).findLast(({ heard }) => heard.length)
    assert.equal(resumed, true, 'the same conversation is taken up')
    assert.ok(!JSON.stringify(heard).includes('report'), 'it is not told again what to do')
    return email
  }

  // These two wait for a time to come, one of them for a minute. Begun first, they are not what the others are waited for.
  for (const agent of MAKERS) test(`${agent}: when one has room again, though the host was killed meanwhile`, async (t) => {
    let free = 0
    const { at, host, sessionId } = await begin(t, 'no-account', agent, () => ({ [ONE]: (free = Date.now() + 30_000), [TWO]: free + HOUR }))
    const waits = await until('it to be said what is waited for', () => waitsFor(host), 30_000)
    assert.equal(waits.state, 'scheduled')
    await saved()
    await host.kill()
    assert.equal(job(at), 'began report\n')

    const second = await openHost(t, at, env(at))
    const state = (wanted: string) =>
      until(`it to be ${wanted}`, () => {
        const now = second.statuses.get(sessionId)?.usageLimitContinue
        return now?.state === wanted && now
      })
    const { turnItemId, resetsAt } = await state('scheduled')
    await second.orca('agentSession.cancelUsageLimitContinue', { sessionId, turnItemId, resetsAt })
    await state('cancelled')
    await second.orca('agentSession.resumeUsageLimitContinue', { sessionId, turnItemId, resetsAt })
    await state('scheduled')
    // Up to 40 seconds after there is room.
    await until('the job to be finished', () => job(at) === DONE, 75_000)
    assert.ok(Date.now() >= free, 'not before there is room')
    finishedBy(at)
    await second.close()
  })

  for (const agent of MAKERS) test(`${agent}: on the next one, in the same conversation`, async (t) => {
    const { at, host } = await begin(t, 'next-account', agent, () => ({ [ONE]: Date.now() + HOUR }))
    await until('the job to be finished', () => job(at) === DONE, 60_000)
    assert.equal(finishedBy(at), TWO)
    assert.deepEqual(await accountsOf(host, agent), [[ONE, false], [TWO, true]])
    await host.close()
  })

  for (const agent of MAKERS) test(`${agent}: on a new one, once the person signs in to it`, async (t) => {
    const at = place(`new-account-${agent}`)
    limit(at, {})
    const host = await openHost(t, at, env(at))
    await add(host, at, agent, ONE)
    const sessionId = await host.begin(agent)
    limit(at, { [ONE]: Date.now() + HOUR })
    await host.say(sessionId, JSON.stringify({ job: 'report' }))
    await until('it to wait', () => waitsFor(host), 30_000)
    await add(host, at, agent, TWO)
    await until('the job to be finished', () => job(at) === DONE, 40_000)
    assert.equal(finishedBy(at), TWO)
    await host.close()
  })

  for (const agent of MAKERS) test(`${agent}: on the one the person chooses`, async (t) => {
    const { at, host, one } = await begin(t, 'chosen-account', agent, () => ({ [ONE]: Date.now() + HOUR, [TWO]: Date.now() + HOUR }))
    await until('both to be used up', () => lines(at('report.json')).some(({ email }) => email === TWO) && waitsFor(host), 30_000)
    // They bought more on the first, which nobody told Daoris.
    limit(at, { [TWO]: Date.now() + HOUR })
    await host.call('accounts.select', { agent, accountId: one })
    await until('the job to be finished', () => job(at) === DONE, 40_000)
    assert.equal(finishedBy(at), ONE)
    await host.close()
  })
})
