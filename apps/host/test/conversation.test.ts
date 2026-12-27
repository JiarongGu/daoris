// One conversation, start to finish, with each maker's agent: the line everything else hangs on.
import assert from 'node:assert/strict'
import { rmSync, writeFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { AGENTS, lines, openHost, place, textOf, until } from './host.ts'

/** What there is once nothing more is being read. */
async function settled(host: Awaited<ReturnType<typeof openHost>>, agent: string, how = {}) {
  for (let now; ; how = {}) if (!(now = await host.call('agentSession.modelCatalog', { agent, waitForListing: true, ...how })).listingInProgress) return now
}

test('how hard one of its models can think Copilot says only when it is asked about that one, and where nothing comes of that its list was read all the same', { timeout: 60_000 }, async (t) => {
  const at = place('levels'), host = await openHost(t, at, { STAND_IN_BROKEN: at('broken') })
  const levels = async (how = {}) => { const { models, unread } = await settled(host, 'copilot', how); return [unread, ...models.map(({ id, efforts }: any) => [id, efforts?.map(({ id }: any) => id)])] }
  const listed = [undefined, ['stand/in', ['low', 'high']], ['stand/mini', undefined]]
  assert.deepEqual(await levels(), listed)
  writeFileSync(at('broken'), '')
  assert.deepEqual([await levels({ model: 'stand/mini' }), await levels()], [listed, listed])
  assert.equal((await levels({ relist: true }))[0], true)
  rmSync(at('broken'))
  assert.deepEqual(await levels({ relist: true }), listed)
  assert.deepEqual(await levels({ model: 'stand/mini' }), [undefined, ['stand/in', ['low', 'high']], ['stand/mini', ['low', 'medium']]])
})

describe('a conversation answers as it writes, asks, stops, and goes on after a restart', { concurrency: true, timeout: 60_000 }, () => {
  for (const agent of AGENTS) test(agent, async (t) => {
    const at = place(`conversation-${agent}`)
    const env = (run: string) => ({
      STAND_IN_REPORT: at(`${run}.json`),
      STAND_IN_GO: at('go'),
      STAND_IN_BROKEN: at('broken'),
      // Where the person's own OpenCode would be. Nothing may be written there.
      XDG_DATA_HOME: at('..', 'elsewhere')
    })
    /** Waits for the agent to have been told what `check` looks for. */
    const told = (run: string, what: string, check: (told: any) => unknown) => until(what, () => lines(at(`${run}.json`)).find(check))

    writeFileSync(at('broken'), '')
    const first = await openHost(t, at, env('first'))
    const model = ['codex', 'claude'].includes(agent) ? 'mini' : 'stand/mini'
    const models = (host: typeof first, how = {}) => host.call('agentSession.modelCatalog', { agent, ...how })
    const read = (how = {}) => settled(first, agent, how)
    // Nobody waits for the program to be asked, and that it does not start is no list with nothing in it. Asked for, it is tried again at once.
    assert.deepEqual(await models(first), { models: [], listingInProgress: true })
    assert.deepEqual(await read(), { models: [], unread: true })
    rmSync(at('broken'))
    const known = await read({ relist: true })
    assert.ok(known.models.some(({ id }: any) => id === model))
    // Asked once more for nothing, what was read before is still there, and it is said that it is not new, also to whoever asks later.
    writeFileSync(at('broken'), '')
    const now = async (how = {}) => { const { models, unread } = await read(how); return [models.length, unread] }
    assert.deepEqual([[known.models.length, known.unread], await now({ relist: true }), await now()], [undefined, true, true].map((unread) => [known.models.length, unread]))
    rmSync(at('broken'))
    const { sessionId } = await first.call('agentSession.create', { agent, workspace: at('workspace'), model, permission: 'ask' })
    await first.call('agentSession.subscribe', { sessionId })
    await first.call('agentSession.send', { sessionId, text: 'hello' })

    const { account, model: runs } = await told('first', 'the agent to be told something', ({ heard }) => heard.length)
    assert.ok(account.startsWith(at('data', 'accounts')), `${account} is not the host's own`)
    assert.equal(runs, model)

    // The first words are shown while the agent is still waiting to write the rest.
    await until('the first words', () => first.streamed.length > 0)
    assert.equal(first.streamed.at(-1), 'First words')
    writeFileSync(at('go'), '')
    await until('the whole answer', () => first.streamed.at(-1) === 'First words and the rest.')

    const question = await until('its question', () => first.find('approval', (item) => item.body.resolution.state === 'pending'))
    const option = question.body.options.find(({ intent }: any) => intent === 'allow_once')
    await first.call('agentSession.respondToApproval', {
      sessionId,
      itemId: question.itemId,
      expectedRevision: question.revision,
      optionId: option.id
    })
    assert.equal((await told('first', 'the agent to be answered', ({ answer }) => answer)).answer, 'allow')

    await first.call('agentSession.cancel', { sessionId })
    await told('first', 'the agent to be stopped', ({ stopped }) => stopped)
    await until('the turn to end', () => first.find('turn', (item) => item.body.state !== 'running'))
    await first.close()

    const before = lines(at('watch.jsonl')).length, second = await openHost(t, at, env('second'))
    assert.deepEqual(await second.call('agentSession.list'), [{ sessionId, agent, workspace: at('workspace') }])
    assert.ok((await models(second, { waitForListing: true })).models.some(({ id }: any) => id === model))
    const { items } = await second.call('agentSession.history', { sessionId })
    const said = items.filter((item: any) => item.body.kind === 'message').map(textOf)
    assert.deepEqual(said, ['hello', 'First words and the rest.'])

    await second.call('agentSession.subscribe', { sessionId })
    // Nothing is started for somebody who only looks at it, but to read the models again.
    await new Promise((next) => setTimeout(next, 500))
    const started = lines(at('watch.jsonl')).slice(before).filter(({ started, args = [] }) => started && args.some((one: string) => one.includes('stand-in.mjs')) && !args.some((one: string) => one.includes('--version')))
    assert.ok(started.length <= 1, JSON.stringify(started))
    await second.call('agentSession.send', { sessionId, text: 'and then?' })
    await until('a second question', () => second.find('approval', (item) => item.body.resolution.state === 'pending'))
    const { resumed, heard } = await told('second', 'the agent to hear more', ({ heard }) => heard.length)
    assert.match(JSON.stringify(heard), /and then\?/)
    assert.equal(resumed, true, 'the agent takes up the same conversation, not a new one')
    await second.close()

    const refused = lines(at('watch.jsonl')).flatMap((line) => line.refused ?? [])
    assert.deepEqual(refused, [], 'it never reached for the network, for a folder not its own, or for another program')
  })
})
