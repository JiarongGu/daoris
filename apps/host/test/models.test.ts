// Which models a maker offers, asked of its own program, and how hard each can think.
import assert from 'node:assert/strict'
import { rmSync, writeFileSync } from 'node:fs'
import { test } from 'node:test'
import { openHost, place } from './host.ts'

/** What there is once nothing more is being read. */
async function settled(host: Awaited<ReturnType<typeof openHost>>, agent: string, how = {}) {
  for (let now; ; how = {}) if (!(now = await host.call('makers.models', { agent, waitForListing: true, ...how })).listingInProgress) return now
}

test('how hard one of its models can think Copilot says only when it is asked about that one', { timeout: 60_000 }, async (t) => {
  const at = place('levels'), host = await openHost(t, at)
  const levels = async (how = {}) => (await settled(host, 'copilot', how)).models.map(({ id, efforts }: any) => [id, efforts?.map(({ id }: any) => id)])
  assert.deepEqual(await levels(), [['stand/in', ['low', 'high']], ['stand/mini', undefined]])
  assert.deepEqual(await levels({ model: 'stand/mini' }), [['stand/in', ['low', 'high']], ['stand/mini', ['low', 'medium']]])
  await host.close()
})

test('a program that does not start has no list, which is told from one with nothing in it, and is asked again', { timeout: 60_000 }, async (t) => {
  const at = place('unread')
  writeFileSync(at('broken'), '')
  const host = await openHost(t, at, { STAND_IN_BROKEN: at('broken') })
  const { models, unread } = await settled(host, 'codex')
  assert.deepEqual([models, unread], [[], true])
  rmSync(at('broken'))
  const known = await settled(host, 'codex', { relist: true })
  assert.deepEqual([known.models.some(({ id }: any) => id === 'mini'), known.unread], [true, undefined])
  await host.close()
})
