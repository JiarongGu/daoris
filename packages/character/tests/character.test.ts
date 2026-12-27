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
const today = '2026-12-28', ANN = 'companion/ann', limits = { today, fresh: 6, leaves: 1 }
/** The page came to what the night made of it. */
const applied = ({ comes, gone }: { comes: readonly { text: string }[]; gone: ReadonlySet<string> }) => ({ added: comes, removed: [...gone].map((text) => ({ text })) })

test('what has left the page comes back when somebody speaks of it, also after a start, and to nobody else', () => opened('left', async (memories, again) => {
  const page = facts('The cat is called Miso and eats only fish', 'Dates are written day first')
  await memories.changed(ANN, { added: page, removed: [], by: 'she' })
  const night = await memories.read(ANN, JSON.stringify({ page: [2] }), { page, ...limits })
  assert.deepEqual([night.comes, [...night.gone], [...night.replaced]], [[], ['The cat is called Miso and eats only fish'], []])
  await night.keep(applied(night))
  memories = await again()
  const brought = await memories.brings(ANN, 'What does the cat eat?', facts('Dates are written day first'))
  assert.deepEqual(brought.map(({ text }) => text), ['The cat is called Miso and eats only fish'])
  assert.deepEqual(await memories.brings('companion/kai', 'What does the cat eat?', []), [])
}))

test('a line put right takes the place of the one before, and one that only went holds no longer', () => opened('right', async (memories) => {
  await memories.changed(ANN, { added: facts('The meeting is on Monday at nine', 'The printer is broken'), removed: [], by: 'she' })
  await memories.changed(ANN, { added: facts('The meeting is on Tuesday at nine'), removed: facts('The meeting is on Monday at nine', 'The printer is broken'), by: 'the person' })
  const [monday, printer, tuesday] = await memories.history(ANN)
  assert.equal(monday!.replacedBy, tuesday!.id)
  assert.ok(printer!.until && printer!.replacedBy === undefined && printer!.why === 'the person')
  assert.ok(!tuesday!.until)
}))

test('a night changes what it says once the page was changed so, and nothing where it was not', () => opened('night', async (memories) => {
  const page = facts('Likes short answers', 'Lives in Bern'), { question, day } = await memories.ask(ANN, { page, said: [{ title: 'Moving', lines: [{ by: 'owner', text: 'We moved to Basel' }] }], today, fresh: 6 })
  for (const words of ['[1] (on the page) 2026-12-20: Likes short answers', '[2] (on the page) 2026-12-20: Lives in Bern']) assert.ok(question.includes(words), words)
  assert.match(day, /They: We moved to Basel/)
  const reply = `Here it is:\n${JSON.stringify({ keep: [{ text: 'Lives in Basel', replaces: [2] }], end: [{ id: 99, why: 'nobody has that' }], page: [2, 1] })}`, night = await memories.read(ANN, reply, { page, ...limits })
  assert.deepEqual([night.comes, [...night.gone], [...night.replaced]], [[{ text: 'Lives in Basel', date: today }], ['Lives in Bern'], ['Lives in Bern']])
  const stands = async () => (await memories.history(ANN)).map(({ text, until, replacedBy }) => [text, !until, replacedBy])
  const before = [['Likes short answers', true, undefined], ['Lives in Bern', true, undefined]]
  assert.deepEqual(await stands(), before, 'nothing has changed by reading it')
  await night.keep({ added: [], removed: [] })
  assert.deepEqual(await stands(), before, 'the page was left as it is')
  await night.keep(applied(night))
  assert.deepEqual(await stands(), [['Likes short answers', true, undefined], ['Lives in Bern', false, 3], ['Lives in Basel', true, undefined]])
}))

test('a night takes no more off the page than it may, and nothing by halves', () => opened('halves', async (memories) => {
  const page = [...facts('Drinks tea', 'Drinks no coffee', 'Has a bicycle'), { text: 'Written by hand, without a date' }]
  await memories.ask(ANN, { page, said: [], today, fresh: 6 })
  const { comes, gone } = await memories.read(ANN, JSON.stringify({ keep: [{ text: 'Drinks tea and no coffee', replaces: [1, 2] }, { text: 'Has two bicycles', replaces: [3] }], end: [], page: [] }), { page, ...limits })
  assert.deepEqual([comes.map(({ text }) => text), [...gone]], [['Has two bicycles'], ['Has a bicycle']])
}))

test('a night that says nothing to go by changes nothing', () => opened('nothing', async (memories) => {
  const page = facts('Lives in Bern')
  await memories.changed(ANN, { added: page, removed: [], by: 'she' })
  for (const reply of ['I would rather not.', '{"keep":[{"text":"Lives on Mars"}]}']) await assert.rejects(memories.read(ANN, reply, { page, ...limits }))
  assert.deepEqual((await memories.history(ANN)).map(({ text, until }) => [text, until]), [['Lives in Bern', undefined]])
}))

test('what is known in a project is told there: what holds always, and else what comes up. What it may replace is asked first', () => opened('project', async (memories) => {
  const KITCHEN = 'project/kitchen', by = 'Ann', learn = (text: string, more: object = {}) => memories.learn(KITCHEN, { text, by, ...more })
  assert.deepEqual(await learn('Dates are written day first', { always: true }), { kept: 1 })
  assert.deepEqual(await learn('The oven needs ten minutes to get hot', { replaces: [] }), { kept: 2 })
  const { always, comes, holds } = await memories.knows(KITCHEN, 'How long does the oven take?')
  assert.deepEqual([always, comes].map((all) => all.map(({ text }) => text)), [['Dates are written day first'], ['The oven needs ten minutes to get hot']])
  assert.deepEqual([...holds], [1, 2])
  const asked = await learn('The oven needs twenty minutes to get hot')
  assert.ok('mayReplace' in asked && asked.mayReplace.some(({ id }) => id === 2))
  assert.deepEqual(await learn('The oven needs twenty minutes to get hot', { replaces: [2] }), { kept: 3 })
  assert.deepEqual([...(await memories.knows(KITCHEN, '')).holds], [1, 3])
  assert.deepEqual(await memories.history(ANN), [], 'it is nobody\'s own')
}))
