import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { keepBefore, openMemories, type Fact, type Given, type Line, type Memories, type Place } from '../src/index.ts'

const folder = join(import.meta.dirname, '..', '..', '..', '_fixtures', 'character')
const ANN = 'companion/ann', KITCHEN = 'project/kitchen', today = '2026-12-28'
/** Time goes on as a test has it. */
let time = new Date(`${today}T20:00`)
const later = (days: number) => { time = new Date(time.getTime() + days * 86_400_000) }
function fresh(name: string): string {
  rmSync(join(folder, name), { recursive: true, force: true })
  mkdirSync(join(folder, name), { recursive: true })
  return join(folder, name, 'memory.db')
}
async function opened(name: string, then: (memories: Memories, again: () => Promise<Memories>) => Promise<void>, at?: Parameters<typeof openMemories>[1]): Promise<void> {
  const file = fresh(name), open = () => openMemories(file, at, { now: () => time })
  time = new Date(`${today}T20:00`)
  let memories = open()
  try {
    await then(memories, async () => { await memories.close(); return (memories = open()) })
  } finally {
    await memories.close()
  }
}
const facts = (...texts: string[]) => texts.map((text): Fact => ({ text, date: '2026-12-20' }))
const line = (id: string, by: Line['by'], text: string, to?: string): Line => ({ id, by, text, at: new Date(time.getTime() + Number(id) * 60_000), to })
const stands = async (memories: Memories, owner: Parameters<Memories['history']>[0] = ANN) => (await memories.history(owner)).filter(({ until }) => !until).map(({ is, text }) => `${is}: ${text}`)

/** Has the night answered: by what is made of its records, and by a check that finds nothing wrong. The page becomes what it makes of it. */
async function night(memories: Memories, page: readonly Fact[], answer: (numberOf: (text: string) => number, question: string) => object, more: Partial<Given> = {}, isApplied = true) {
  const one = await memories.night(ANN, { page, today, fresh: 6, check: true, by: 'opus', ...more }), asked: string[] = []
  for (let next = await one.next(); next;) {
    asked.push(`${next.by}: ${next.question}`)
    const records = next.question.split('\n').flatMap((line) => (line.startsWith('{"source"') ? [JSON.parse(line)] : [])), rows = next.by === 'checker' ? JSON.parse(next.question.slice(next.question.lastIndexOf('\n\n['))) : []
    const numberOf = (text: string) => { const found = records.find((row) => row.text.includes(text)); assert.ok(found, `no record says ${text}`); return found.source }
    next = await one.next(JSON.stringify(next.by === 'checker' ? { checks: rows.map(({ id, statements, sources }: any) => ({ id, support: statements.map(() => sources.map((_: unknown, at: number) => at + 1)), contradicts: false, misattributed: false, kept: [] })) } : answer(numberOf, next.question)))
  }
  const made = await one.read(4)
  if (isApplied) await made.keep({ added: made.comes, removed: [...made.gone].map((text) => ({ text })) })
  return { asked, comes: made.comes.map(({ text }) => text), gone: [...made.gone] }
}

test('a file of the version before is copied as it stands, once, and nothing in it is lost', async () => {
  const file = fresh('before'), was = JSON.parse(readFileSync(join(import.meta.dirname, 'before-0.3.json'), 'utf8')) as Record<string, any[]>
  const bytes = gunzipSync(readFileSync(join(import.meta.dirname, 'before-0.3.db.gz')))
  writeFileSync(file, bytes)
  // Cut off as it was being copied, it left a part of it.
  writeFileSync(`${file}.before.new`, 'half')
  assert.equal(await keepBefore(file), `${file}.before`)
  assert.ok(!existsSync(`${file}.before.new`))
  for (const start of ['the first', 'the next']) {
    const memories = openMemories(file)
    for (const [owner, all] of Object.entries(was)) assert.deepEqual((await memories.history(owner as typeof ANN)).map(({ id, text, date, always, by, replacedBy, why, until }) => ({ id, text, date, always, by, replacedBy, why, isOver: !!until })), all.map(({ id, text, date, always, by, replacedBy, why, until }) => ({ id, text, date, always, by, replacedBy, why, isOver: !!until })), start)
    await memories.close()
    assert.equal(await keepBefore(file), undefined, 'it is of this version now')
  }
  const copy = openMemories(`${file}.before`)
  assert.equal((await copy.history(ANN)).length, was[ANN]!.length)
  await copy.close()
})

test('what has left the page comes back when somebody speaks of it, once, also after a start, and to nobody else', () => opened('left', async (memories, again) => {
  const page = facts('The cat is called Miso and eats only fish', 'Dates are written day first')
  await memories.changed(ANN, { added: page, removed: [], by: 'they themselves' })
  memories = await again()
  const { text, ids } = await memories.brings(ANN, 'What does the cat eat?', { page: page.slice(1) })
  assert.equal(text, 'You also remember this, which is not in MEMORY.md, each by its number:\n- [1] 2026-12-20: The cat is called Miso and eats only fish')
  assert.equal((await memories.brings(ANN, 'And the cat?', { page: page.slice(1), knows: new Set(ids) })).text, '')
  assert.equal((await memories.brings('companion/kai', 'What does the cat eat?', { page: [] })).text, '')
}))

test('what comes by itself is little and sure: a word in common brings nothing', () => opened('sure', async (memories) => {
  await memories.changed(ANN, { added: facts('报价都含税，尾数抹掉', '猫叫味噌，只吃鱼', '写给客户的信用“您”', '周五下午不排会', 'The printer in the hall needs A4'), removed: [], by: 'they themselves' })
  await memories.hears(ANN, { id: 'old', title: '报价', lines: [line('1', 'person', '今天天气不错，我们来看看报价的事情吧'), line('2', 'self', '好，先看上次的。', '1')] })
  const told = async (words: string) => (await memories.brings(ANN, words, { page: [], talk: 'now' })).text.split('\n').slice(1).map((line) => line.replace(/^- \[\d+\] [-\d]+: /, ''))
  assert.deepEqual(await told('帮我给民宿做一份报价'), ['报价都含税，尾数抹掉'])
  assert.deepEqual(await told('味噌今天该吃什么'), ['猫叫味噌，只吃鱼'])
  for (const words of ['帮我看看这个文件', '今天下午做什么好', '把这一段翻译成英文', 'Please make the page look nice', '你好']) assert.deepEqual(await told(words), [], words)
}))

test('a line put right takes the place of the one before, with the reason that was given, and one that only went holds no longer', () => opened('right', async (memories) => {
  await memories.changed(ANN, { added: facts('The meeting is on Monday at nine', 'The printer is broken', 'Lena brings the cake'), removed: [], by: 'they themselves' })
  await memories.changed(ANN, { added: facts('The meeting is on Tuesday at nine'), removed: facts('The meeting is on Monday at nine', 'The printer is broken'), by: PERSON })
  const [monday, printer, , tuesday] = await memories.history(ANN)
  assert.equal(monday!.replacedBy, tuesday!.id)
  assert.ok(printer!.until && printer!.replacedBy === undefined && printer!.why === PERSON)
  // Only the person knows here what it takes the place of.
  await memories.changed(ANN, { added: facts('The bakery sends a tart'), removed: facts('Lena brings the cake'), by: PERSON, corrects: { id: 3, why: 'she is away' } })
  assert.match((await memories.brings(ANN, 'Does the bakery send the tart?', { page: [] })).text, /The bakery sends a tart \(until [-\d]+ it was "Lena brings the cake": she is away\)/)
  // The same line can come back on the day it went, with its old date.
  await memories.changed(ANN, { added: facts('Lena brings the cake'), removed: [], by: 'taken back' })
  assert.equal((await memories.history(ANN)).filter(({ text, until }) => text === 'Lena brings the cake' && !until).length, 1)
}))
const PERSON = 'the person'

test('what both said is kept once in its own words, and she finds it with why, whichever conversation it was in', () => opened('said', async (memories, again) => {
  const talk = { id: 'quotes', title: '报价', project: '民宿', lines: [line('1', 'person', '客户嫌报价看不懂，总价藏在最后'), line('2', 'self', '以后报价我先写总价，因为客户第一眼找的就是它。', '1')] }
  for (const _ of ['once', 'and again']) await memories.hears(ANN, talk)
  memories = await again()
  await memories.hears(ANN, { ...talk, title: '改过的名字', lines: [...talk.lines, line('3', { name: 'Kai' }, '我把表也改了。')] })
  await memories.lived(ANN, { id: 'work/1', at: new Date(time.getTime() + 600_000), text: '民宿十二月报价：客户收下了', talk: 'quotes', title: '报价', project: '民宿', outcome: 'done' })
  assert.deepEqual(await stands(memories), ['lived: 民宿十二月报价：客户收下了'], 'what was said is not listed as something remembered')
  const tools = memories.ownTools(ANN, async () => []), use = (name: string, given: object) => tools.find((tool) => tool.name === name)!.run(given)
  assert.match(await use('memory_look_back', { topic: '总价' }), /the person: 客户嫌报价看不懂[^\n]*\n[^\n]*you: 以后报价我先写总价，因为客户第一眼找的就是它。[^\n]*\n[^\n]*Kai: 我把表也改了。[^\n]*\n[^\n]*客户收下了/)
  const { items: [mine] } = JSON.parse(await use('memory_lookup', { query: '报价先写总价' }))
  assert.equal(mine.by, 'you')
  assert.match(await use('memory_look_back', { topic: '合同' }), /nothing that is kept/)
  assert.match(await use('memory_end', { id: mine.id, revision: mine.revision, reason: 'no more' }), /what was said stays/)
  assert.deepEqual(await memories.lines(ANN, [mine.id]), [{ id: mine.id, isSaid: true, text: talk.lines[1]!.text, by: 'they themselves', at: talk.lines[1]!.at, title: '报价', talk: 'quotes', line: '2' }])
}))

test('what is not settled comes back on its day, is quiet once it was brought up, and is gone once it is settled', () => opened('matters', async (memories) => {
  const tools = memories.ownTools(ANN, async () => facts('Likes tea')), use = async (name: string, given: object) => JSON.parse(await tools.find((tool) => tool.name === name)!.run(given)), due = async () => (await memories.brings(ANN, 'Good morning', { page: [] })).text
  const { id } = await use('memory_unsettled', { matter: '等客户回信再改第三段', from: '2026-12-30' })
  assert.equal(await due(), '')
  const today = async (bring = async () => {}) => { let told: object[] = []; await memories.dueToday(ANN, (due) => { told = due; return bring() }); return told }
  assert.deepEqual(await today(), [])
  later(1.3)
  assert.deepEqual(await today(), [], 'it is the day, but three in the morning')
  later(0.7)
  await assert.rejects(today(async () => { throw new Error('nobody took it') }), /nobody took it/)
  assert.deepEqual(await today(), [{ id, text: '等客户回信再改第三段' }], 'it is not lost')
  assert.deepEqual(await today(), [])
  assert.equal(await due(), '', 'it was brought up today')
  later(4)
  assert.match(await due(), new RegExp(`Not settled yet[^\\n]*\\n- \\[${id}\\] 等客户回信再改第三段$`))
  assert.equal(await due(), '')
  const { items: [{ revision }] } = await use('memory_open', { id, hops: 0 })
  assert.equal((await use('memory_end', { id, revision, reason: '回信来了' })).status, 'ended')
  later(30)
  assert.equal(await due(), '')
  assert.deepEqual((await memories.history(ANN)).map(({ is, until }) => [is, !!until]), [['matter', true]])
  // One without a day comes when it is spoken of, or once nobody has for long.
  await use('memory_unsettled', { matter: '画册用纸定了雅粉，要告诉印厂' })
  const about = async (words: string) => (await memories.brings(ANN, words, { page: [] })).text
  assert.equal(await about('Good morning'), '')
  assert.match(await about('印厂那边怎么样了'), /要告诉印厂$/)
  later(5)
  assert.equal(await about('Good morning'), '')
  later(3)
  assert.match(await about('Good morning'), /要告诉印厂$/)
  // Her page she changes by hand, and what the person wrote is theirs.
  await memories.changed(ANN, { added: facts('Likes tea'), removed: [], by: 'they themselves' })
  await memories.learn(ANN, { text: 'Has two sons', by: PERSON })
  for (const [text, why] of [['Likes tea', /It stands on your page/], ['Has two sons', /The person wrote that themselves/]] as const) {
    const one = (await use('memory_lookup', { query: text })).items[0]
    assert.match((await use('memory_end', { id: one.id, revision: one.revision, reason: 'no more' })).message, why)
  }
}))

test('what is on no page stays what it is when the person puts it otherwise, and holds again as it was when they take back that it was taken back', () => opened('reworded', async (memories) => {
  const { id } = JSON.parse(await memories.ownTools(ANN, async () => []).find(({ name }) => name === 'memory_unsettled')!.run({ matter: '等客户回信', from: '2026-12-30' }))
  // Told again with another name it is still one thing she went through.
  for (const text of ['报价', '十二月报价', '十二月报价']) await memories.lived(ANN, { id: 'work/1', at: time, text, project: '民宿', outcome: 'done' })
  const lived = (await memories.history(ANN)).find(({ is, until }) => is === 'lived' && !until)!
  await memories.reword(ANN, id, { text: '等王先生回信', why: '说清是谁', by: PERSON })
  await memories.reword(ANN, lived.id, { text: '民宿的十二月报价', by: PERSON })
  await memories.lived(ANN, { id: 'work/1', at: time, text: '又一个名字', project: '民宿', outcome: 'done' })
  assert.deepEqual((await memories.history(ANN)).flatMap(({ is, text, by, until, about }) => (until ? [] : [[is, text, by, about]])), [['matter', '等王先生回信', PERSON, undefined], ['lived', '民宿的十二月报价', PERSON, { project: '民宿', outcome: 'done' }]])
  later(2)
  let due: { id: number; text: string } | undefined
  await memories.dueToday(ANN, async ([one]) => { due = one })
  assert.equal(due!.text, '等王先生回信', 'on the day it was to be')
  await memories.end(ANN, due!.id, PERSON)
  assert.deepEqual([await memories.restore(ANN, id), await memories.restore(ANN, due!.id)], [false, true], 'one that another took the place of does not come back beside it')
  assert.deepEqual(await stands(memories), ['matter: 等王先生回信', 'lived: 民宿的十二月报价'])
}))

const DAY = { id: 'quotes', title: '报价', lines: [line('1', 'person', '上次那份报价你把日期写错了，写成了周六，我挺失望的。'), line('2', 'self', '对不起，是我没核对日历。我心里很不好受，以后写日期先核一遍日历。', '1'), line('3', 'person', '还有，报价别用附件，直接写在信里。'), line('4', 'self', '记下了。客户周三回信，到时我再改第三段。', '3'), line('5', 'person', '我们搬到巴塞尔了，工作的关系。')] }

test('a night keeps what was promised, felt and left open by the very words that say so, puts what matters on the page, and all of it can be taken back', () => opened('night', async (memories) => {
  const page = [...facts('住在伯尔尼', '写日期用“12 月 5 日”', '喜欢短的回答'), { text: 'Written by hand, without a date' }]
  await memories.changed(ANN, { added: page.slice(0, 2), removed: [], by: 'they themselves' })
  await memories.changed(ANN, { added: page.slice(2, 3), removed: [], by: PERSON })
  await memories.hears(ANN, DAY)
  const before = await stands(memories)
  const answer: Parameters<typeof night>[2] = (numberOf) => ({
    changes: [{ kind: 'rule', text: '写日期先核对日历，再写成“12 月 5 日”。', evidence: [{ source: numberOf('先核一遍日历') }, { source: numberOf('写日期用') }], page: true }, { kind: 'rule', text: '回答要短，信里也一样。', evidence: [{ source: numberOf('喜欢短的回答') }, { source: numberOf('直接写在信里') }], page: true }],
    own: [
      { what: 'fact', text: '报价直接写在信里，不用附件', source: numberOf('报价别用附件'), quote: '报价别用附件，直接写在信里', page: true },
      { what: 'feeling', text: '我很难过', source: numberOf('心里很不好受'), quote: '我心里很不好受' },
      { what: 'feeling', text: '', source: numberOf('我挺失望的'), quote: '我挺失望的' },
      { what: 'unsettled', text: '等客户回信，改第三段', source: numberOf('客户周三回信'), quote: '客户周三回信，到时我再改第三段', day: '2026-12-30' },
      { what: 'promise', text: '我每天早上报天气', source: numberOf('记下了'), quote: '每天早上报天气', page: true }
    ],
    over: [{ source: numberOf('住在伯尔尼'), because: numberOf('搬到巴塞尔'), why: '工作的关系' }, { source: numberOf('喜欢短的回答'), because: numberOf('搬到巴塞尔'), why: '' }]
  })
  const { asked, comes, gone } = await night(memories, page, answer)
  assert.equal(asked.length, 2, 'it is asked once, and that is checked once')
  assert.match(asked[0]!, /^doer: [^]*It is night, 2026-12-28[^]*"by":"me"[^]*"kept":true,"page":true/)
  assert.ok(!asked.some((question) => question.includes('they themselves')))
  assert.deepEqual([comes, gone], [['写日期先核对日历，再写成“12 月 5 日”。', '报价直接写在信里，不用附件'], ['住在伯尔尼', '写日期用“12 月 5 日”']], 'what the person wrote stays as they wrote it')
  assert.deepEqual((await stands(memories)).toSorted(), ['dream: 写日期先核对日历，再写成“12 月 5 日”。', 'dream: 回答要短，信里也一样。', 'fact: 喜欢短的回答', 'fact: 写日期用“12 月 5 日”', 'fact: Written by hand, without a date', 'feeling: 我心里很不好受', 'matter: 等客户回信，改第三段', 'note: 报价直接写在信里，不用附件'].toSorted(), 'nobody promised to tell the weather')
  const all = await memories.history(ANN), rule = all.find(({ text }) => text.startsWith('写日期先核对'))!, [said] = await memories.lines(ANN, rule.of.slice(1))
  assert.equal(said!.line, '2', 'it says of which words it was made')
  assert.equal(all.find(({ text }) => text === '住在伯尔尼')!.why, '工作的关系')
  // The next time it is about dates she knows, and how it was for her.
  assert.match((await memories.brings(ANN, '写一下交货的日期', { page: [], talk: 'new' })).text, /写日期先核对日历[^]*made of \[\d+\], \[\d+\][^]*我心里很不好受 \(how it was for you\)/)

  const [last] = await memories.nights(ANN)
  assert.deepEqual([last!.by, last!.paged, last!.made.length, last!.over.map(({ text }) => text)], ['opus', true, 5, ['住在伯尔尼']])
  assert.equal(await memories.undoNight(ANN, last!.id), true)
  assert.deepEqual((await stands(memories)).toSorted(), [...before, 'fact: Written by hand, without a date'].toSorted())
  assert.equal(await memories.undoNight(ANN, last!.id), false)
}))

test('a night asks nobody where nothing is new, changes nothing until the page was changed, and one guess can be taken back alone', () => opened('quiet', async (memories) => {
  assert.deepEqual(await night(memories, [], () => assert.fail('nobody is to be asked')), { asked: [], comes: [], gone: [] })
  await memories.hears(ANN, DAY)
  const before = await stands(memories), made: Parameters<typeof night>[2] = (numberOf) => ({ changes: [{ kind: 'topic', text: '报价写在信里，日期核过再写。', evidence: [numberOf('直接写在信里'), numberOf('先核一遍日历')] }] })
  await night(memories, [], made, { check: false }, false)
  assert.deepEqual(await stands(memories), before, 'the page was not changed')
  assert.equal((await night(memories, [], made, { check: false })).asked.length, 1, 'without a check it is asked once')
  assert.deepEqual((await night(memories, [], () => assert.fail('it has been read'))).asked, [])
  const [dream] = (await memories.history(ANN)).filter(({ is }) => is === 'dream')
  assert.ok((await memories.nights(ANN)).every(({ paged }) => !paged), 'none of them had anything for the page')
  assert.equal(await memories.end(ANN, dream!.id, '不是这个意思'), true)
  // What it was made of is gone over again, and it does not come back in the same words.
  await night(memories, [], made, { check: false })
  assert.deepEqual((await stands(memories)).filter((one) => one.startsWith('dream')), [])
  // Nor does what the person has written, with another mark at its end.
  await memories.learn(ANN, { text: '日期核过再写进信里', by: PERSON })
  await memories.hears(ANN, { id: 'again', lines: [line('1', 'person', '日期核过再写进信里，别忘了。'), line('2', 'person', '对，先核日期，再写信。')] })
  await night(memories, [], (numberOf) => ({ changes: [{ kind: 'rule', text: '日期核过再写进信里。', evidence: [numberOf('别忘了'), numberOf('先核日期，再写信')] }] }), { check: false })
  assert.deepEqual((await stands(memories)).filter((one) => one.includes('写进信里')), ['fact: 日期核过再写进信里'])
  await memories.hears(ANN, { id: 'more', lines: [line('1', 'person', '明天去看房子'), line('2', 'person', '房子要带一个小院子')] })
  await assert.rejects(async () => { const one = await memories.night(ANN, { page: [], today, fresh: 6, check: false, by: 'opus' }); for (let next = await one.next(); next;) next = await one.next('I would rather not.') })
}))

test('a page that is too full gives up its oldest lines and none of the person\'s', () => opened('full', async (memories) => {
  const mine = Array.from({ length: 62 }, (_, at): Fact => ({ text: `Knows thing number ${at}`, date: `2026-11-${String((at % 28) + 1).padStart(2, '0')}` })), theirs = [{ text: 'The oldest, by the person', date: '2026-10-01' }]
  await memories.changed(ANN, { added: mine, removed: [], by: 'they themselves' })
  await memories.changed(ANN, { added: theirs, removed: [], by: PERSON })
  await memories.hears(ANN, DAY)
  const { gone } = await night(memories, [...theirs, ...mine], () => ({ changes: [] }))
  assert.deepEqual(gone, ['Knows thing number 0', 'Knows thing number 28', 'Knows thing number 56'])
  assert.match((await memories.brings(ANN, 'What is thing number 28?', { page: [] })).text, /Knows thing number 28/, 'it is not lost')
}))

test('somebody can have a file that was there before, under the names and numbers it has', async () => {
  const theirs = fresh('elsewhere'), first = openMemories(theirs, () => ({ file: theirs, task: 'me', engine: 'old' }))
  await first.learn(ANN, { text: 'Lives by the harbour', by: PERSON })
  await first.close()
  const place: Place = { file: theirs, task: 'me', engine: 'old' }
  await opened('own-file', async (memories) => {
    await memories.learn(ANN, { text: 'Has a boat', by: PERSON })
    await memories.learn('companion/kai', { text: 'Has none', by: PERSON })
    assert.deepEqual((await memories.history(ANN)).map(({ id, text }) => [id, text]), [[1, 'Lives by the harbour'], [2, 'Has a boat']])
    assert.deepEqual((await memories.history('companion/kai')).map(({ text }) => text), ['Has none'])
    assert.deepEqual(await memories.namesIn(theirs), [{ engine: 'old', task: 'me', entries: 2 }])
    assert.equal(await memories.forget(ANN), 0, 'what was there before she came stays')
  }, (owner) => (owner === ANN ? place : owner))
})

test('what is known in a project is told there once: what holds always, and else what comes up. An agent there adds to it and puts it right', () => opened('project', async (memories) => {
  const tools = memories.tools(KITCHEN, 'Ann'), use = async (name: string, given: object) => JSON.parse(await tools.find((tool) => tool.name === name)!.run(given)), oven = 'How long does the oven take?'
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

test('another project is asked for what it knows, in its memory or its documents, and each answer says where it is from and whether it holds', () => opened('others', async (memories) => {
  await memories.learn('project/inn', { text: '报价都含税，尾数抹掉', by: PERSON, date: '2026-12-01' })
  await memories.learn('project/inn', { text: '报价有效期七天', by: 'Ann', date: '2026-12-02' })
  await memories.end('project/inn', 2, '改成当面说')
  const papers = [{ path: 'docs/style.md', text: '# 写法\n\n报价单用蓝色抬头。\n\n图注写在图下面。', at: new Date(`${today}T12:00`) }], ask = memories.asksOthers(async () => [{ name: '民宿', owner: 'project/inn' }, { name: '画册', papers }]), use = async (given: object) => JSON.parse(await ask.run(given))
  const { found, asked } = await use({ query: '报价怎么写' })
  assert.deepEqual(asked, ['民宿', '画册'])
  assert.deepEqual(found.find(({ says }: any) => says.includes('含税')), { project: '民宿', says: '报价都含税，尾数抹掉', by: PERSON, day: '2026-12-01', holds: true })
  const over = found.find(({ says }: any) => says.includes('七天'))
  assert.deepEqual([over.holds, over.why], [false, '改成当面说'])
  assert.equal(found.find(({ project }: any) => project === '画册').file, 'docs/style.md')
  assert.deepEqual((await use({ query: '报价', project: '画册' })).asked, ['画册'])
  assert.deepEqual((await use({ query: '报价', project: '别的' })).projects, ['民宿', '画册'])
}))
