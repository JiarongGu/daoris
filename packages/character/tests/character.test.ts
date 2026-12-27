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
  assert.equal(brought, 'You also remember this, which is not in MEMORY.md:\n- 2026-12-20: The cat is called Miso and eats only fish')
  assert.equal(await memories.brings('companion/kai', 'What does the cat eat?', []), '')
}))

test('a line put right takes the place of the one before, and one that only went holds no longer', () => opened('right', async (memories) => {
  await memories.changed(ANN, { added: facts('The meeting is on Monday at nine', 'The printer is broken'), removed: [], by: 'she' })
  await memories.changed(ANN, { added: facts('The meeting is on Tuesday at nine'), removed: facts('The meeting is on Monday at nine', 'The printer is broken'), by: 'the person' })
  const [monday, printer, tuesday] = await memories.history(ANN)
  assert.equal(monday!.replacedBy, tuesday!.id)
  assert.ok(printer!.until && printer!.replacedBy === undefined && printer!.why === 'the person')
  assert.ok(!tuesday!.until)
}))

test('what the person puts right takes the place of just that one, and whoever is told of it is told why', () => opened('corrected', async (memories) => {
  await memories.changed(ANN, { added: facts('The meeting is on Monday at nine', 'Lena brings the cake'), removed: [], by: 'she' })
  await memories.changed(ANN, { added: facts('The meeting is on Tuesday at nine'), removed: facts('Lena brings the cake'), by: 'the person', corrects: { id: 2, why: 'she is away' } })
  assert.deepEqual((await memories.history(ANN)).map(({ text, replacedBy, why }) => [text, replacedBy, why]), [['The meeting is on Monday at nine', undefined, undefined], ['Lena brings the cake', 3, 'she is away'], ['The meeting is on Tuesday at nine', undefined, undefined]])
  assert.match(await memories.brings(ANN, 'When is the meeting on Tuesday?', facts('The meeting is on Monday at nine')), /- 2026-12-20: The meeting is on Tuesday at nine \(until [-\d]+ it was "Lena brings the cake": she is away\)/)
  // The same line can come back on the day it went, with its old date.
  await memories.changed(ANN, { added: facts('Lena brings the cake'), removed: [], by: 'taken back' })
  assert.equal((await memories.history(ANN)).filter(({ text, until }) => text === 'Lena brings the cake' && !until).length, 1)
}))

test('a night changes what it says once the page was changed so, and nothing where it was not', () => opened('night', async (memories) => {
  const page = facts('Likes short answers', 'Lives in Bern'), { question, day } = await memories.ask(ANN, { page, said: [{ title: 'Moving', lines: [{ by: 'owner', text: 'We moved to Basel' }] }], today, fresh: 6 })
  for (const words of ['[1] (on the page) 2026-12-20: Likes short answers', '[2] (on the page) 2026-12-20: Lives in Bern']) assert.ok(question.includes(words), words)
  assert.match(day, /They: We moved to Basel/)
  const reply = `Here it is:\n${JSON.stringify({ keep: [{ text: 'Lives in Basel', replaces: [2], why: 'they moved' }], end: [{ id: 99, why: 'nobody has that' }], page: [2, 1] })}`, night = await memories.read(ANN, reply, { page, ...limits })
  assert.deepEqual([night.comes, [...night.gone], [...night.replaced]], [[{ text: 'Lives in Basel', date: today }], ['Lives in Bern'], ['Lives in Bern']])
  const stands = async () => (await memories.history(ANN)).map(({ text, until, replacedBy, why }) => [text, !until, replacedBy, why])
  const before = [['Likes short answers', true, undefined, undefined], ['Lives in Bern', true, undefined, undefined]]
  assert.deepEqual(await stands(), before, 'nothing has changed by reading it')
  await night.keep({ added: [], removed: [] })
  assert.deepEqual(await stands(), before, 'the page was left as it is')
  await night.keep(applied(night))
  assert.deepEqual(await stands(), [['Likes short answers', true, undefined, undefined], ['Lives in Bern', false, 3, 'they moved'], ['Lives in Basel', true, undefined, undefined]])
}))

test('what somebody else said stays that one\'s word wherever it is told, until the person says so too', () => opened('others', async (memories, again) => {
  const SAM = 'Telegram, Sam', mine = facts('Dinner is at seven'), theirs = { text: 'Dinner is at eight', date: '2026-12-20', from: SAM }
  await memories.changed(ANN, { added: [...mine, theirs], removed: [], by: 'she' })
  memories = await again()
  assert.match(await memories.brings(ANN, 'When is dinner?', mine), /Dinner is at eight.*Telegram, Sam said so, and not the person/)
  const { question, day } = await memories.ask(ANN, { page: [...mine, theirs], said: [{ title: null, lines: [{ by: 'owner', who: SAM, text: 'I am allergic to nuts' }, { by: 'owner', text: 'Good to know' }] }], today, fresh: 6 })
  assert.ok(question.includes('[2] (on the page) 2026-12-20: Dinner is at eight (Telegram, Sam said so, and not the person)'))
  assert.ok(day.includes('[Telegram, Sam]: I am allergic to nuts\nThey: Good to know'))
  // The night would have Sam's word in place of the person's own.
  const night = await memories.read(ANN, JSON.stringify({ keep: [{ text: 'Sam is allergic to nuts', replaces: [1, 2], from: `[${SAM}]` }], page: [1] }), { page: [...mine, theirs], ...limits, leaves: 2 })
  assert.deepEqual([night.comes, [...night.gone]], [[{ text: 'Sam is allergic to nuts', date: today, from: SAM }], ['Dinner is at eight']])
  await night.keep(applied(night))
  const from = async () => (await memories.history(ANN)).filter(({ until }) => !until).map(({ text, from }) => [text, from])
  assert.deepEqual(await from(), [['Dinner is at seven', undefined], ['Sam is allergic to nuts', SAM]])
  await memories.changed(ANN, { added: [{ text: 'Sam is allergic to nuts' }], removed: [], by: 'the person' })
  assert.deepEqual((await from())[1], ['Sam is allergic to nuts', undefined])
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

test('what is known in a project is told there once: what holds always, and else what comes up. An agent there adds to it and puts it right', () => opened('project', async (memories) => {
  const KITCHEN = 'project/kitchen', tools = memories.tools(KITCHEN, 'Ann'), use = async (name: string, given: object) => JSON.parse(await tools.find((tool) => tool.name === name)!.run(given)), oven = 'How long does the oven take?'
  assert.equal((await use('project_remember', { content: 'Dates are written day first', always: true })).id, 1)
  assert.equal((await use('project_remember', { content: 'The oven needs ten minutes to get hot' })).id, 2)
  const first = await memories.tells(KITCHEN, oven, new Set())
  assert.match(first.text, /^This always holds here, each by its number:\n- \[1\] Ann, [-\d]+: Dates are written day first\n\nThis may have to do with it:\n- \[2\] Ann, [-\d]+: The oven needs ten minutes to get hot$/)
  assert.equal((await memories.tells(KITCHEN, oven, first.known)).text, '', 'it is told once')

  const { mayReplace: [was] } = await use('project_remember', { content: 'The oven needs twenty minutes to get hot' })
  assert.equal(was.id, 2)
  assert.equal((await use('project_remember', { content: 'The oven needs twenty minutes to get hot', supersedes: [{ id: 2, revision: was.revision }], reason: 'it is an old one' })).status, 'ended')
  const then = await memories.tells(KITCHEN, oven, first.known)
  assert.match(then.text, /\[3\] Ann, [-\d]+: The oven needs twenty minutes to get hot \(until [-\d]+ it was "The oven needs ten minutes to get hot": it is an old one\)$/)
  assert.deepEqual([[...then.known], then.gone], [[1, 3], [2]])
  assert.equal((await use('project_lookup', { query: 'oven' })).items[0].id, 3)
  await assert.rejects(use('project_remember', { content: 'long '.repeat(1_700), always: true }), /no room left/)
  assert.deepEqual(await memories.history(ANN), [], 'it is nobody\'s own')
}))
