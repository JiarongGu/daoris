import assert from 'node:assert/strict'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { openMemories } from '../src/index.ts'

const folder = join(import.meta.dirname, '..', '..', '..', '_fixtures', 'character')
async function opened(name: string, then: (memories: ReturnType<typeof openMemories>, again: () => Promise<ReturnType<typeof openMemories>>) => Promise<void>): Promise<void> {
  rmSync(join(folder, name), { recursive: true, force: true })
  mkdirSync(join(folder, name), { recursive: true })
  let memories = openMemories(join(folder, name, 'memory.db'))
  try {
    await then(memories, async () => {
      await memories.close()
      return (memories = openMemories(join(folder, name, 'memory.db')))
    })
  } finally {
    await memories.close()
  }
}
const facts = (...texts: string[]) => texts.map((text) => ({ text, date: '2026-12-20' }))
const today = '2026-12-28'

test('what has left the page comes back when somebody speaks of it, also after a start, and to nobody else', () => opened('left', async (memories, again) => {
  await memories.changed('ann', { added: facts('The cat is called Miso and eats only fish', 'Dates are written day first'), removed: [], by: 'she' })
  const { page } = await memories.take('ann', JSON.stringify({ page: [2] }), today)
  assert.equal(page, '# Memory\n\n- 2026-12-20 Dates are written day first\n')
  memories = await again()
  const brought = await memories.brings('ann', 'What does the cat eat?', facts('Dates are written day first'))
  assert.deepEqual(brought.map(({ text }) => text), ['The cat is called Miso and eats only fish'])
  assert.deepEqual(await memories.brings('kai', 'What does the cat eat?', []), [])
}))

test('a line put right takes the place of the one before, and one that only went holds no longer', () => opened('right', async (memories) => {
  await memories.changed('ann', { added: facts('The meeting is on Monday at nine', 'The printer is broken'), removed: [], by: 'she' })
  await memories.changed('ann', { added: facts('The meeting is on Tuesday at nine'), removed: facts('The meeting is on Monday at nine', 'The printer is broken'), by: 'the person' })
  const [monday, printer, tuesday] = await memories.history('ann')
  assert.equal(monday!.replacedBy, tuesday!.id)
  assert.ok(printer!.until && printer!.replacedBy === undefined && printer!.why === 'the person')
  assert.ok(!tuesday!.until)
}))

test('a night learns, replaces, ends and says what is on the page', () => opened('night', async (memories) => {
  const asked = await memories.ask('ann', { page: facts('Likes short answers', 'Lives in Bern'), said: [{ title: 'Moving', lines: [{ by: 'owner', text: 'We moved to Basel' }] }], today })
  for (const words of ['[1] (on the page) 2026-12-20: Likes short answers', '[2] (on the page) 2026-12-20: Lives in Bern', 'They: We moved to Basel']) assert.ok(asked.includes(words), words)
  const { page, learned, replaced } = await memories.take('ann', `Here it is:\n${JSON.stringify({ keep: [{ text: 'Lives in Basel', replaces: [2] }], end: [{ id: 99, why: 'nobody has that' }], page: [2, 1] })}`, today)
  assert.equal(page, '# Memory\n\n- 2026-12-28 Lives in Basel\n- 2026-12-20 Likes short answers\n')
  assert.deepEqual([learned, replaced], [['Lives in Basel'], ['Lives in Bern']])
}))

test('a night that says nothing to go by changes nothing', () => opened('nothing', async (memories) => {
  await memories.changed('ann', { added: facts('Lives in Bern'), removed: [], by: 'she' })
  for (const reply of ['I would rather not.', '{"keep":[{"text":"Lives on Mars"}]}']) await assert.rejects(memories.take('ann', reply, today))
  assert.deepEqual((await memories.history('ann')).map(({ text, until }) => [text, until]), [['Lives in Bern', undefined]])
}))
