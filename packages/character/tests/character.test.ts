import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { graphMemory, sqliteStores } from 'lyntai'
import { DatabaseSync } from 'node:sqlite'
import { keepBefore, openMemories, type Fact, type Given, type Line, type Memories, type Options, type Place } from '../src/index.ts'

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
async function opened(name: string, then: (memories: Memories, again: () => Promise<Memories>) => Promise<void>, options: Options = {}): Promise<void> {
  const file = fresh(name), open = () => openMemories(file, { ...options, now: () => time })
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

/** Has the night answered: by what is made of its records, and by a check that finds nothing wrong. Gives back all that was asked. */
type Answer = (of: (text: string) => { source: number }, question: string) => object
async function night(memories: Memories, answer: Answer, { check = true, by = 'opus' }: Partial<Given> = {}, isKept = true): Promise<string[]> {
  const one = await memories.night(ANN, { check, by }), asked: string[] = []
  for (let next = await one.next(); next;) {
    asked.push(`${next.by}: ${next.question}`)
    const told = JSON.parse(next.question.slice(next.question.lastIndexOf('\n\n')))
    const of = (text: string) => { const found = told.rows.find((row: any) => row.text.includes(text)); assert.ok(found, `no record says ${text}`); return { source: found.source } }
    next = await one.next(`Here it is:\n${JSON.stringify(next.by === 'checker' ? { checks: told.map(({ id, statements, sources }: any) => ({ id, support: statements.map(() => sources.map((_: unknown, at: number) => at + 1)), contradicts: false, misattributed: false, kept: [] })) } : answer(of, next.question))}`)
  }
  if (isKept) await one.keep()
  return asked
}
const PERSON = 'the person', SELF = 'they themselves'
/** Uses a tool as an agent does. */
const user = (tools: ReturnType<Memories['ownTools']>) => async (name: string, given: object = {}) => { const told = await tools.find((tool) => tool.name === name)!.run(given); try { return JSON.parse(told) } catch { return told } }

test('a file of lyntai\'s forerunner is copied as it stands before it is first written to, and no copy is ever written over', async () => {
  const file = fresh('before')
  sqliteStores(file).close()
  // Of what is in such a file that one only lacks what is lyntai's own.
  const db = new DatabaseSync(file)
  db.exec('DROP TABLE lyntai_memory_note')
  db.close()
  // Cut off as it was being copied, it left a part of it.
  writeFileSync(`${file}.before.new`, 'half')
  assert.equal(await keepBefore(file), `${file}.before`)
  assert.ok(!existsSync(`${file}.before.new`))
  await openMemories(file).close()
  assert.equal(await keepBefore(file), undefined, 'it is written to by now')
  // One that was only just chosen is copied in any case, whatever has the names already.
  for (const copy of [`${file}.before-2`, `${file}.before-3`]) assert.equal(await keepBefore(file, { always: true }), copy)
  assert.equal(await keepBefore(join(folder, 'before', 'nowhere.db')), undefined)
})

test('a file of the earlier lyntai is not opened, and stays as it is', () => {
  const file = fresh('earlier'), db = new DatabaseSync(file)
  db.exec('CREATE TABLE lyntai_memory_node (id INTEGER PRIMARY KEY, content TEXT, entry_kind TEXT)')
  db.close()
  const was = readFileSync(file)
  assert.throws(() => openMemories(file), /cannot open it/)
  assert.ok(readFileSync(file).equals(was))
})

test('what has left the page comes back when somebody speaks of it, once, also after a start, and to nobody else', () => opened('left', async (memories, again) => {
  const page = facts('The cat is called Miso and eats only fish', 'Dates are written day first')
  await memories.changed(ANN, { added: page, removed: [], by: SELF })
  memories = await again()
  const { text, ids } = await memories.brings(ANN, 'What does the cat eat?', { page: page.slice(1) })
  assert.equal(text, 'You also remember this, which is not in MEMORY.md:\n- The cat is called Miso and eats only fish (you, 2026-12-20)')
  assert.equal((await memories.brings(ANN, 'And the cat?', { page: page.slice(1), knows: new Set(ids) })).text, '')
  assert.equal((await memories.brings('companion/kai', 'What does the cat eat?', { page: [] })).text, '')
}))

test('what has the most of the words comes first, and where none of them is known nothing comes', () => opened('first', async (memories) => {
  await memories.changed(ANN, { added: facts('报价都含税，尾数抹掉', '猫叫味噌，只吃鱼', '写给客户的信用“您”', '周五下午不排会', 'The printer in the hall needs A4 paper'), removed: [], by: SELF })
  const first = async (words: string) => (await memories.brings(ANN, words, { page: [], talk: 'now' })).text.split('\n')[1]?.replace(/^- | \(you.*$/g, '')
  assert.deepEqual([await first('这份报价含税吗'), await first('味噌今天该吃什么'), await first('Print it on A4 paper'), await first('你好')], ['报价都含税，尾数抹掉', '猫叫味噌，只吃鱼', 'The printer in the hall needs A4 paper', undefined])
}))

test('what comes by itself is where to begin from: led by what has the most of the words, then what is freshest of all that has any, and no more than five', () => opened('begins', async (memories) => {
  await memories.changed(ANN, { added: facts('海棠印厂的报价单发给林姐，她周三在', ...Array.from({ length: 8 }, (_, nth) => `第 ${nth} 次去海棠印厂看样`)), removed: [], by: SELF })
  const told = (await memories.brings(ANN, '海棠印厂的报价单发给林姐了吗', { page: [], talk: 'now' })).text.split('\n').slice(1)
  assert.equal(told.length, 5)
  assert.match(told[0]!, /报价单发给林姐/)
  assert.match(told[1]!, /第 7 次/, 'the freshest, though all of them have as much of it')
}))

test('a line put right takes the place of the one before, with the reason that was given, and one that only went holds no longer', () => opened('right', async (memories) => {
  await memories.changed(ANN, { added: facts('The meeting is on Monday at nine', 'The printer is broken', 'Lena brings the cake'), removed: [], by: SELF })
  await memories.changed(ANN, { added: facts('The meeting is on Tuesday at nine'), removed: facts('The meeting is on Monday at nine', 'The printer is broken'), by: PERSON })
  const [monday, printer, , tuesday] = await memories.history(ANN)
  assert.equal(monday!.replacedBy, tuesday!.id)
  assert.ok(printer!.until && printer!.replacedBy === undefined && printer!.why === PERSON)
  // Only the person knows here what it takes the place of.
  await memories.changed(ANN, { added: facts('The bakery sends a tart'), removed: facts('Lena brings the cake'), by: PERSON, corrects: { id: 3, why: 'she is away' } })
  assert.match((await memories.brings(ANN, 'Does the bakery send the tart?', { page: [] })).text, /The bakery sends a tart \(the person, [-\d]+; before, it was: Lena brings the cake; why: she is away\)/)
  assert.equal((await memories.history(ANN)).find(({ id }) => id === 3)!.why, 'she is away')
  // The same line can come back on the day it went, with its old date.
  await memories.changed(ANN, { added: facts('Lena brings the cake'), removed: [], by: 'taken back' })
  assert.equal((await memories.history(ANN)).filter(({ text, until }) => text === 'Lena brings the cake' && !until).length, 1)
}))

test('what both said is kept once in its own words, and she finds it with whose it is and when, whichever conversation it was in', () => opened('said', async (memories, again) => {
  const talk = { id: 'quotes', title: '报价', project: '民宿', lines: [line('1', 'person', '客户嫌报价看不懂，总价藏在最后'), line('2', 'self', '以后报价我先写总价，因为客户第一眼找的就是它。', '1')] }
  for (const _ of ['once', 'and again']) assert.equal(await memories.hears(ANN, talk), '报价')
  memories = await again()
  await memories.hears(ANN, { ...talk, title: '改过的名字', story: '报价', lines: [...talk.lines, line('3', { name: 'Kai' }, '我把总价的表也改了。')] })
  for (const _ of ['once', 'and again']) await memories.lived(ANN, { id: 'work/1', at: new Date(time.getTime() + 600_000), text: '民宿十二月报价：客户收下了', talk: 'quotes', title: '报价', project: '民宿', outcome: 'done' })
  assert.deepEqual(await stands(memories), ['lived: 民宿十二月报价：客户收下了'], 'what was said is not listed as something remembered')
  const use = user(memories.ownTools(ANN, async () => []))
  assert.match(await use('memory_look_back', { topic: '总价' }), /2026-12-28 20:01 客户嫌报价看不懂[^\n]*the person, 报价[^\n]*\n[^\n]*20:02 以后报价我先写总价[^\n]*they themselves, 报价[^\n]*\n[^\n]*20:03 我把总价的表也改了。[^\n]*Kai, 报价[^\n]*\n- 2026-12-28 20:10 民宿十二月报价：客户收下了/)
  // What she went through is found by the project it was in, though its words do not say so.
  await memories.lived(ANN, { id: 'work/2', at: time, text: '床单订好了', project: '海棠旅馆' })
  assert.match((await memories.brings(ANN, '海棠旅馆那边怎么样了', { page: [] })).text, /海棠旅馆: 床单订好了 \(you, /)
  assert.deepEqual(await use('memory_look_back', { topic: '合同' }), { found: 'nothing kept is about this' })
  const { items } = await use('memory_lookup', { query: '报价先写总价' }), mine = items.find(({ headline }: any) => headline.startsWith('以后报价我先写总价'))
  assert.deepEqual([mine.metadata.by, mine.metadata.kind, mine.metadata.project], [SELF, 'said', '民宿'])
  assert.match((await use('memory_end', { ref: mine.ref, revision: mine.revision, reason: 'no more' })).message, /what was said stays/)
  const id = Number(mine.ref.split('::')[1])
  assert.deepEqual(await memories.lines(ANN, [id]), [{ id, isSaid: true, text: talk.lines[1]!.text, by: SELF, at: talk.lines[1]!.at, title: '报价', talk: 'quotes', line: '2' }])
}))

test('what is not settled comes back once its day is there, is quiet once it was brought up, and is gone once it is settled', () => opened('matters', async (memories) => {
  const use = user(memories.ownTools(ANN, async () => facts('Likes tea'))), due = async () => (await memories.brings(ANN, 'Good morning', { page: [] })).text, today = () => memories.dueToday(ANN)
  assert.equal((await use('memory_unsettled', { matter: '等客户回信再改第三段', from: '2026-12-30' })).open, '等客户回信再改第三段')
  const id = (await memories.history(ANN))[0]!.id as number
  assert.deepEqual([await due(), await today()], ['', []])
  // The day before, after the hour from which a day of hers begins.
  time = new Date('2026-12-29T09:30')
  assert.deepEqual(await today(), [])
  // Its day is that of whoever sits here, from the morning on.
  time = new Date('2026-12-30T09:02')
  for (const _ of ['once', 'as long as nobody heard of it']) assert.deepEqual(await today(), [{ id, text: '等客户回信再改第三段', told: '等客户回信再改第三段 (noted 2026-12-28, for 2026-12-30)' }])
  // Whoever else asks has it where it has to do with what they ask, and that is not that it was brought up.
  assert.deepEqual(await memories.brings(ANN, 'Good morning', { page: [], isTheirs: false }), { text: '', ids: [], due: [] })
  const asked = await memories.brings(ANN, '客户回信再说', { page: [], isTheirs: false })
  assert.deepEqual([asked.text, asked.due], ['You also remember this, which is not in MEMORY.md:\n- 等客户回信再改第三段 (you, 2026-12-28)', []])
  assert.equal(await due(), 'Not settled yet:\n- 等客户回信再改第三段 (noted 2026-12-28, for 2026-12-30)')
  await memories.raised(ANN, [id])
  assert.deepEqual([await due(), await today()], ['', []], 'it was brought up today')
  later(4)
  assert.match(await due(), /等客户回信再改第三段/)
  assert.equal((await memories.brings(ANN, 'Good morning', { page: [], knows: new Set([id]) })).text, '')
  const ends = async (query: string, reason: string, at?: string) => { const { items: [one] } = await use('memory_lookup', { query }); return use('memory_end', { ref: one.ref, revision: one.revision, reason, at }) }
  time = new Date('2027-01-03T08:00')
  assert.equal((await ends('客户回信', '回信来了', '2027-01-03')).status, 'Applied', 'and so is the day it was settled')
  later(30)
  assert.equal(await due(), '')
  assert.deepEqual((await memories.history(ANN)).map(({ is, until, why }) => [is, !!until, why]), [['matter', true, '回信来了']])
  // One without a day is there to be brought up from the first.
  await use('memory_unsettled', { matter: '画册用纸定了雅粉，要告诉印厂' })
  assert.match(await due(), /要告诉印厂 \(noted [-\d]+\)$/)
  // Her page she changes by hand. What else holds no longer she can say, whoever wrote it: why it is over stays, and the person can put it back.
  await memories.changed(ANN, { added: facts('Likes tea'), removed: [], by: SELF })
  await memories.learn(ANN, { text: 'Has two sons', by: PERSON })
  assert.match((await ends('Likes tea', 'no more')).message, /stands on your page/)
  assert.equal((await ends('Has two sons', 'there are three now')).status, 'Applied')
  const { id: sons, by, why } = (await memories.history(ANN)).find(({ text }) => text === 'Has two sons')!
  assert.deepEqual([by, why, await memories.restore(ANN, sons)], [PERSON, 'there are three now', true])
  assert.deepEqual((await stands(memories)).filter((one) => one.includes('sons')), ['fact: Has two sons'])
}))

test('what is on no page stays what it is when the person puts it otherwise, and holds again as it was when they take back that it was taken back', () => opened('reworded', async (memories) => {
  await user(memories.ownTools(ANN, async () => []))('memory_unsettled', { matter: '等客户回信', from: '2026-12-30' })
  await memories.lived(ANN, { id: 'work/1', at: time, text: '十二月报价', project: '民宿', outcome: 'done' })
  const [matter, lived] = await memories.history(ANN)
  await memories.reword(ANN, matter!.id, { text: '等王先生回信', why: '说清是谁', by: PERSON })
  await memories.reword(ANN, lived!.id, { text: '民宿的十二月报价', by: PERSON })
  assert.deepEqual((await memories.history(ANN)).flatMap(({ is, text, by, until, about }) => (until ? [] : [[is, text, by, about]])), [['matter', '等王先生回信', PERSON, undefined], ['lived', '民宿的十二月报价', PERSON, { project: '民宿', outcome: 'done' }]])
  later(2)
  const [due] = await memories.dueToday(ANN)
  assert.equal(due!.text, '等王先生回信', 'on the day it was to be')
  await memories.end(ANN, due!.id, PERSON)
  assert.deepEqual([await memories.restore(ANN, matter!.id), await memories.restore(ANN, due!.id)], [false, true], 'one that another took the place of does not come back beside it')
  assert.deepEqual((await stands(memories)).toSorted(), ['matter: 等王先生回信', 'lived: 民宿的十二月报价'].toSorted())
}))

const DAY = { id: 'quotes', title: '报价', lines: [line('1', 'person', '上次那份报价你把日期写错了，写成了周六，我挺失望的。'), line('2', 'self', '对不起，是我没核对日历。我心里很不好受，以后写日期先核一遍日历。', '1'), line('3', 'person', '还有，报价别用附件，直接写在信里。'), line('4', 'self', '记下了。客户周三回信，到时我再改第三段。', '3'), line('5', 'person', '我们搬到巴塞尔了，工作的关系。')] }

test('a night puts pieces together and ties what has to do with one another, each by the words it is of, leaves all else as it was, and the last can be taken back whole', () => opened('night', async (memories, again) => {
  await memories.changed(ANN, { added: facts('写日期用“12 月 5 日”'), removed: [], by: SELF })
  await memories.hears(ANN, DAY)
  const before = await stands(memories)
  const asked = await night(memories, (of) => ({ changes: [{ kind: 'rule', text: '写日期先核对日历。', reason: '写错过一次', evidence: [of('先核一遍日历'), of('把日期写错了')] }, { kind: 'link', text: '都是客户收得到、看得懂', use: '写给客户的都直接写在信里', evidence: [of('报价别用附件'), of('客户周三回信')] }] }))
  assert.equal(asked.length, 2, 'it is asked once, and that is checked once')
  assert.match(asked[0]!, /^doer: Refine memory for search[^]*"kind":"the companion"[^\n]*是我没核对日历/)
  memories = await again()
  await memories.ready(ANN)
  assert.deepEqual((await stands(memories)).toSorted(), [...before, 'dream: 写日期先核对日历。'].toSorted())
  const [last] = await memories.nights(ANN), [rule] = last!.made
  assert.deepEqual([last!.by, last!.isLast, last!.made.length, last!.links[0]!.between], ['opus', true, 1, [DAY.lines[2]!.text, DAY.lines[3]!.text]])
  assert.deepEqual((await memories.lines(ANN, rule!.of)).map(({ text, line }) => [text, line]), [[DAY.lines[0]!.text, '1'], [DAY.lines[1]!.text, '2']], 'it says of which words it was made')
  assert.match((await memories.brings(ANN, '写日期要先核对吗', { page: [], talk: 'new' })).text, /\n- 写日期先核对日历。/)
  // Of an earlier one only what it made is there to be looked at, and it is not taken back over the head of the next.
  await memories.hears(ANN, { id: 'more', lines: [line('1', 'person', '明天去看房子'), line('2', 'person', '房子要带一个小院子')] })
  await night(memories, (of) => ({ changes: [{ kind: 'topic', text: '看房子要带小院子', evidence: [of('明天去看房子'), of('一个小院子')] }] }), { check: false })
  assert.deepEqual((await memories.nights(ANN)).map(({ isLast, made }) => [!!isLast, made.map(({ text }) => text)]), [[true, ['看房子要带小院子']], [false, ['写日期先核对日历。']]])
  assert.equal(await memories.undoNight(ANN, last!.id), false)
  for (const { id } of await memories.nights(ANN)) assert.equal(await memories.undoNight(ANN, id), true)
  assert.deepEqual([await stands(memories), await memories.nights(ANN), await memories.undoNight(ANN, last!.id)], [before, [], false])
}))

test('a night asks nobody where nothing is new, changes nothing until it is kept, and what it made can be taken back alone', () => opened('quiet', async (memories) => {
  const nobody = () => assert.fail('nobody is to be asked'), dreams = async () => (await stands(memories)).filter((one) => one.startsWith('dream'))
  assert.deepEqual(await night(memories, nobody), [])
  // One alone has nothing to be put together with, and is asked about with what comes next.
  await memories.hears(ANN, { ...DAY, lines: DAY.lines.slice(0, 1) })
  assert.deepEqual([await night(memories, nobody), await memories.nights(ANN)], [[], []])
  await memories.hears(ANN, DAY)
  const made: Answer = (of) => ({ changes: [{ kind: 'topic', text: '报价写在信里，日期核过再写。', evidence: [of('直接写在信里'), of('先核一遍日历')] }] })
  await night(memories, made, { check: false }, false)
  assert.deepEqual(await dreams(), [])
  assert.equal((await night(memories, made, { check: false })).length, 1, 'without a check it is asked once')
  assert.deepEqual([await dreams(), await night(memories, nobody)], [['dream: 报价写在信里，日期核过再写。'], []], 'it has been read')
  const { id } = (await memories.history(ANN)).find(({ is }) => is === 'dream')!
  assert.equal(await memories.end(ANN, id, '不是这个意思'), true)
  assert.deepEqual([await dreams(), (await memories.history(ANN)).find((one) => one.id === id)!.why, (await memories.brings(ANN, '日期核过再写', { page: [], talk: 'new' })).text.includes('核过再写')], [[], '不是这个意思', false])
  assert.equal(await memories.restore(ANN, id), true)
  assert.equal((await dreams()).length, 1)
  await memories.hears(ANN, { id: 'more', lines: [line('1', 'person', '明天去看房子'), line('2', 'person', '房子要带一个小院子')] })
  await assert.rejects(async () => { const one = await memories.night(ANN, { check: false, by: 'opus' }); for (let next = await one.next(); next;) next = await one.next('I would rather not.'); await one.keep() }, /nothing could be made/)
}))

test('what was dreamt comes to mind among all else, and looked up it leads to the very words it is of', () => opened('together', async (memories, again) => {
  await memories.hears(ANN, DAY)
  await memories.changed(ANN, { added: facts('信里的日期用数字写', '信里的抬头写全名', '信里的落款写海棠旅馆', '信里的话要短'), removed: [], by: SELF })
  const RULE = '写信里的日期之前先看月历，附件一律不用。'
  await night(memories, (of) => ({ changes: [{ kind: 'rule', text: RULE, evidence: [of('先核一遍日历'), of('报价别用附件')] }, { kind: 'link', text: '都和搬家有关', use: '搬家前把信写完', evidence: [of('搬到巴塞尔'), of('把日期写错了')] }] }))
  memories = await again()
  // Whoever speaks right after a start is not kept waiting: what was dreamt comes once it is at hand, and all else at once.
  const early = await memories.brings(ANN, '写信里的日期之前要看月历吗', { page: [], talk: 'new' })
  assert.ok(early.text.includes('信里的日期用数字写') && !early.text.includes(RULE))
  await memories.ready(ANN)
  const { text, ids } = await memories.brings(ANN, '写信里的日期之前要看月历吗', { page: [], talk: 'new' }), told = text.split('\n').slice(1)
  assert.equal(told.length, 5, 'what was dreamt has no places of its own')
  assert.match(told[0]!, /核一遍日历|报价别用附件/, 'a lookup leads, and that has the words themselves')
  assert.ok(told.some((one) => one.startsWith(`- ${RULE}`)))
  assert.equal((await memories.brings(ANN, '写信里的日期之前要看月历吗', { page: [], talk: 'new', knows: new Set(ids) })).text, '', 'and is told once')

  const use = user(memories.ownTools(ANN, async () => [])), headlines = ({ items }: any) => items.map(({ headline }: any) => headline)
  // No word of the two that it is of is asked for here.
  assert.deepEqual(headlines(await use('memory_lookup', { query: '看月历' })), [DAY.lines[1]!.text, DAY.lines[2]!.text])
  const { items: [dream] } = await use('memory_recall', { query: '看月历' })
  assert.deepEqual([dream.headline, dream.metadata.kind], [RULE, 'dream'])
  assert.deepEqual(headlines(await use('memory_expand', { ref: dream.ref })), [RULE, DAY.lines[1]!.text, DAY.lines[2]!.text])
  // An entry opens with what was dreamt of it: what it went into, and what a night had tied it to.
  const opens = async (query: string) => { const { items: [one] } = await use('memory_lookup', { query }); return (await use('memory_expand', { ref: one.ref })).items.map(({ headline, reach }: any) => [headline, reach?.via]) }
  assert.ok((await opens('报价别用附件')).some(([headline, via]: string[]) => headline === RULE && via === 'refined-by'))
  assert.ok((await opens('我们搬到巴塞尔了')).some(([headline, via]: string[]) => headline === DAY.lines[0]!.text && via === 'reminds-of'))

  // What is new since is found beside it, what she went through by its project too, and what is over is not.
  await memories.lived(ANN, { id: 'work/1', at: time, text: '床单订好了', project: '海棠旅馆' })
  assert.match((await memories.brings(ANN, '海棠旅馆那边怎么样了', { page: [], talk: 'new' })).text, /- 海棠旅馆: 床单订好了 \(you, /)
  await memories.hears(ANN, { id: 'more', lines: [line('1', 'person', '月历挂在厨房里')] })
  assert.ok(headlines(await use('memory_lookup', { query: '月历挂在哪里' })).includes('月历挂在厨房里'))
  const short = (await memories.history(ANN)).find(({ text }) => text === '信里的话要短')!
  await memories.end(ANN, short.id, '长一点也行')
  assert.ok(!headlines(await use('memory_lookup', { query: '信里的话要短' })).includes('信里的话要短'))
  await memories.restore(ANN, short.id)
  assert.ok(headlines(await use('memory_lookup', { query: '信里的话要短' })).includes('信里的话要短'), 'and is once it holds again, under another number')
  // Where she worked, and nothing more was to be kept of it, is found as well.
  await memories.worked(ANN, { project: '海棠账本', folder: 'd:/ledger' }, [time])
  memories = await again()
  await memories.ready(ANN)
  assert.match((await memories.brings(ANN, '海棠账本那边做过事吗', { page: [], talk: 'new' })).text, /Worked on the project 海棠账本 \(you, /)
  // Written down by the person in the very same words it is theirs, and told as that.
  await memories.learn(ANN, { text: RULE, by: PERSON })
  assert.match((await memories.brings(ANN, '写信里的日期之前要看月历吗', { page: [], talk: 'new' })).text, /附件一律不用。 \(the person, /)
}))

test('a guess that the person says is wrong is known to be wrong: no later night goes by it or comes to it again, and it holds again if they take that back', () => opened('wrong', async (memories) => {
  const GUESS = '王先生周三总在家。', dream = async () => (await memories.history(ANN)).find(({ is }) => is === 'dream')!
  await memories.hears(ANN, DAY)
  const guess = async (id: string, words: string) => {
    await memories.hears(ANN, { ...DAY, lines: [line(id, 'person', words)] })
    const one = await memories.night(ANN, { check: true, by: 'opus' }), asked: string[] = []
    for (let next = await one.next(); next;) {
      asked.push(next.question)
      const told = JSON.parse(next.question.slice(next.question.lastIndexOf('\n\n')))
      next = await one.next(JSON.stringify(next.by === 'doer' ? { changes: [{ kind: 'topic', text: GUESS, evidence: [{ source: 1 }, { source: 2 }] }] } : { checks: told.map(({ id }: any) => ({ id, support: [[]], contradicts: false, misattributed: false, kept: [] })) }))
    }
    await one.keep()
    return asked
  }
  await guess('6', '客户周三回信说他在家')
  const { id } = await dream()
  assert.equal(await memories.end(ANN, id, '那次是碰巧'), true)
  assert.deepEqual([(await dream()).why, !!(await dream()).until, !!(await memories.nights(ANN))[0]!.made[0]!.until, (await stands(memories)).length], ['那次是碰巧', true, true, 0])
  assert.doesNotMatch((await memories.brings(ANN, '王先生周三总在家吗', { page: [], talk: 'new' })).text, /总在家/)
  assert.equal(await memories.restore(ANN, id), true)
  assert.deepEqual([(await dream()).isGuess, (await dream()).until], [true, undefined])
  await memories.end(ANN, id, '那次是碰巧')
  const [asked] = await guess('7', '客户周三回信说他又在家')
  assert.doesNotMatch(asked!, /总在家/, 'it is not gone by')
  assert.deepEqual([(await stands(memories)).length, (await memories.nights(ANN))[0]!.made], [0, []], 'and not come to again')
  assert.equal(await memories.restore(ANN, id), false, 'a night was dreamt since')
}))

test('what a night only guessed is marked so until the person says that it is right, and goes with its night all the same', () => opened('guesses', async (memories, again) => {
  const dreams = async () => (await memories.history(ANN)).flatMap(({ is, text, isGuess }) => (is === 'dream' ? [[text, !!isGuess]] : [])), GUESS = '王先生周三总在家。', OTHER = '信里的日期总要核过。'
  await memories.hears(ANN, DAY)
  const one = await memories.night(ANN, { check: true, by: 'opus' }), { question } = (await one.next())!, { rows } = JSON.parse(question.slice(question.lastIndexOf('\n\n'))), of = (text: string) => ({ source: rows.find((row: any) => row.text.includes(text)).source })
  await one.next(JSON.stringify({ changes: [{ kind: 'topic', text: GUESS, evidence: [of('客户周三回信'), of('直接写在信里')] }, { kind: 'topic', text: OTHER, evidence: [of('先核一遍日历'), of('报价别用附件')] }] }))
  await one.next(JSON.stringify({ checks: [1, 2].map((id) => ({ id, support: [[]], contradicts: false, misattributed: false, kept: [] })) }))
  await one.keep()
  assert.deepEqual(await dreams(), [[GUESS, true], [OTHER, true]])
  assert.match((await memories.brings(ANN, '王先生周三在家吗', { page: [], talk: 'new' })).text, /\[intuition\] 王先生周三总在家/)
  await memories.confirm(ANN, (await memories.history(ANN)).find(({ is }) => is === 'dream')!.id)
  assert.deepEqual(await dreams(), [[GUESS, false], [OTHER, true]])
  assert.match((await memories.brings(ANN, '王先生周三在家吗', { page: [], talk: 'new' })).text, /\n- 王先生周三总在家/, 'nor is it told as one')
  // Noted in the very same words it is told as that, and all else of that night stands.
  await memories.learn(ANN, { text: GUESS, by: SELF })
  memories = await again()
  await memories.ready(ANN)
  const { text } = await memories.brings(ANN, '王先生周三在家吗，信里的日期核过没有', { page: [], talk: 'new' })
  assert.match(text, /\n- 王先生周三总在家。 \(you, /)
  assert.ok(text.includes(`[intuition] ${OTHER}`))
  // The night it is of is taken back with what was said of it.
  await memories.undoNight(ANN, (await memories.nights(ANN))[0]!.id)
  assert.deepEqual(await dreams(), [])
}))

test('once they changed their mind the new words say what they took the place of, and why', () => opened('changed-mind', async (memories) => {
  const old = '以后海棠印厂的报价单直接发给老赵。', next = '海棠印厂的报价单改发给林姐，禁止再抄送老赵。'
  await memories.hears(ANN, { id: 'then', lines: [line('1', 'person', old), line('2', 'self', '好，以后海棠印厂的报价单都发给老赵。', '1')] })
  await memories.changed(ANN, { added: [{ text: old }], removed: [], by: SELF, talk: 'then' })
  const [held] = await memories.history(ANN)
  assert.deepEqual((await memories.lines(ANN, held!.of)).map(({ line }) => line), ['1'])
  await memories.changed(ANN, { added: [{ text: next }], removed: [{ text: old }], by: PERSON, corrects: { id: held!.id, why: '老赵离职' } })
  assert.match((await memories.brings(ANN, '把海棠印厂的报价单发一下', { page: [], talk: 'now' })).text, /海棠印厂的报价单改发给林姐[^\n]*\(the person, [-\d]+; before, it was: 以后海棠印厂的报价单直接发给老赵。; why: 老赵离职\)/)
}))

test('what is gone from a conversation is gone from what was said and from what was dreamt of it, and what they noted of it stays', () => opened('unsaid', async (memories) => {
  await memories.hears(ANN, DAY)
  await memories.changed(ANN, { added: facts('报价直接写在信里'), removed: [], by: SELF, talk: 'quotes' })
  const use = user(memories.ownTools(ANN, async () => []))
  await use('memory_unsettled', { matter: '等客户回信' })
  const noted = await stands(memories)
  const GOES = '寄 Basel 的信日期都先核对。', OTHER = '日期写错过，以后先看日历。', MORE = '信里的日期核过再寄。', dreams = async () => (await stands(memories)).filter((one) => one.startsWith('dream'))
  await night(memories, (of) => ({ changes: [{ kind: 'rule', text: GOES, evidence: [of('先核一遍日历'), of('报价别用附件')] }, { kind: 'rule', text: OTHER, evidence: [of('先核一遍日历'), of('把日期写错了')] }] }), { check: false })
  // Another night goes on from there, by one that is to go and one that is to stay.
  await memories.hears(ANN, { id: 'more', lines: [line('1', 'person', '去 Basel 的信看两遍再寄')] })
  await night(memories, (of) => ({ changes: [{ kind: 'topic', text: MORE, evidence: [of(GOES), of('看两遍再寄')] }] }), { check: false })
  assert.equal((await dreams()).length, 3)
  assert.match(await use('memory_look_back', { topic: '报价别用附件' }), /报价别用附件/)
  // Gone back to before the third thing that was said there.
  await memories.unhears(ANN, 'quotes', DAY.lines.slice(0, 2))
  assert.deepEqual((await stands(memories)).toSorted(), [...noted, `dream: ${OTHER}`].toSorted(), 'what was made of it goes whole, and of all else nothing')
  assert.deepEqual((await memories.nights(ANN)).map(({ made }) => made.map(({ text }) => text)), [[], [OTHER]])
  const db = new DatabaseSync(join(folder, 'unsaid', 'memory.db'), { readOnly: true }), left = ['lyntai_memory_node', 'lyntai_curated_memory'].flatMap((table) => db.prepare(`SELECT content FROM ${table}`).all().map(({ content }) => (String(content).startsWith('{') ? JSON.stringify(JSON.parse(String(content))) : content))).join('\n')
  db.close()
  assert.ok(left.includes('先核一遍日历') && !left.includes('报价别用附件') && !left.includes(GOES), 'nor does the journal have any of it')
  assert.doesNotMatch(JSON.stringify(await use('memory_look_back', { topic: '报价别用附件' })), /报价别用附件|客户周三回信/)
  assert.match(await use('memory_look_back', { topic: '核对日历' }), /先核一遍日历/)
  // What is left of it is gone over again.
  assert.equal((await night(memories, (_, question) => { assert.match(question, /先核一遍日历/); assert.match(question, /看两遍再寄/); return { changes: [] } }, { check: false })).length, 1)
  await memories.unhears(ANN, 'quotes')
  assert.deepEqual(await stands(memories), noted)
}))

test('what was dreamt of something they noted goes whole, and right away, once that is over, all else stays, and what is left of it is gone over again', () => opened('loses', async (memories) => {
  await memories.changed(ANN, { added: facts('海棠印厂周三送样', '海棠印厂只收现金'), removed: [], by: SELF })
  await memories.hears(ANN, { id: 'press', lines: [line('1', 'person', '海棠印厂的样纸偏黄'), line('2', 'person', '海棠印厂的色卡周五到')] })
  const NOTED = '去海棠印厂要带现金，赶在周三。', SAID = '海棠印厂的样纸要当面看，付现金。', dreams = async () => (await stands(memories)).filter((one) => one.startsWith('dream')).toSorted(), brings = async () => (await memories.brings(ANN, '去海棠印厂要带现金吗', { page: [], talk: 'now' })).text
  await night(memories, (of) => ({ changes: [{ kind: 'topic', text: NOTED, evidence: [of('周三送样'), of('只收现金')] }, { kind: 'topic', text: SAID, evidence: [of('只收现金'), of('样纸偏黄'), of('色卡')] }] }), { check: false })
  assert.match(await brings(), /赶在周三/)
  const [wednesday, cash] = await memories.history(ANN), use = user(memories.ownTools(ANN, async () => []))
  await memories.end(ANN, wednesday!.id, PERSON)
  assert.doesNotMatch(await brings(), /赶在周三/)
  assert.deepEqual([await dreams(), (await memories.nights(ANN)).map(({ made }) => made.map(({ text }) => text))], [[`dream: ${SAID}`], [[SAID]]])
  // By whichever way it comes to its end.
  const { items } = await use('memory_lookup', { query: '海棠印厂只收现金' }), { ref, revision } = items.find(({ ref }: any) => ref === `memory::${cash!.id}`)
  assert.equal((await use('memory_end', { ref, revision, reason: '可以刷卡了' })).status, 'Applied')
  assert.doesNotMatch(await brings(), /当面看/)
  assert.deepEqual(await dreams(), [])
  assert.equal((await night(memories, (_, question) => { assert.match(question, /样纸偏黄/); assert.match(question, /色卡周五到/); assert.doesNotMatch(question, /现金/); return { changes: [] } }, { check: false })).length, 1)
}))

test('of work where nothing is to be kept it is noted that they were at it, once for each day, and there is nothing to note more with', () => opened('bare', async (memories) => {
  const work = { project: '民宿', folder: 'd:/inn' }, names = (isKept: boolean) => memories.ownTools(ANN, async () => [], { work, isKept }).map(({ name }) => name)
  await memories.changed(ANN, { added: [{ text: '供应商用朱尼珀' }], removed: [], by: 'they themselves' })
  assert.deepEqual([names(true).includes('memory_unsettled'), names(false).includes('memory_unsettled')], [true, false])
  // What was there can be put to an end all the same. Why is something new.
  await memories.changed(ANN, { added: [{ text: '等甲供应商报价' }], removed: [], by: SELF })
  const use = user(memories.ownTools(ANN, async () => [], { work, isKept: false })), { items: [one] } = await use('memory_lookup', { query: '甲供应商报价' })
  assert.equal((await use('memory_end', { ref: one.ref, revision: one.revision, reason: '改用乙供应商，别外传' })).status, 'Applied')
  await memories.learn(KITCHEN, { text: '发票寄到雪松街', by: PERSON })
  const there = user(memories.tools(KITCHEN, 'Ann', { isKept: false })), { items: [rule] } = await there('project_lookup', { query: '发票' })
  assert.equal((await there('project_end', { ref: rule.ref, revision: rule.revision, reason: '改寄榆树街' })).status, 'Applied')
  assert.deepEqual([...await memories.history(ANN), ...await memories.history(KITCHEN)].flatMap(({ text, until, why }) => (until ? [[text, why]] : [])), [['等甲供应商报价', SELF], ['发票寄到雪松街', 'Ann']])
  // However long the way to its folder is.
  await memories.worked('companion/kai', { ...work, folder: `d:/${'inn/'.repeat(80)}` }, [time, time])
  assert.equal((await memories.history('companion/kai')).length, 1)
  for (const _ of ['once', 'and again']) await memories.worked(ANN, work, [time, new Date(time.getTime() + 60_000)])
  assert.deepEqual((await memories.history(ANN)).flatMap(({ is, text, date, isBare, until }) => (until ? [] : [[is, text, date, isBare]])), [['fact', '供应商用朱尼珀', today, undefined], ['lived', 'Worked on the project 民宿', today, true]])
}))

test('something long is told by its beginning and its end, with the words it was found by, wherever it is told', () => opened('long', async (memories) => {
  const rest = (what: string) => `${what}的事一件一件说，`.repeat(60), long = `果园见面的地址是主街四十二号，${rest('木匠')}钥匙放在蓝色花盆底下，${rest('瓦匠')}这事先别告诉 Sam。`
  await memories.hears(ANN, { id: 'orchard', lines: [line('1', 'person', long), line('2', 'self', '好。', '1')] })
  const [told] = (await memories.brings(ANN, '钥匙放在哪个花盆底下', { page: [], isTheirs: false })).text.split('\n').slice(1), use = user(memories.ownTools(ANN, async () => []))
  assert.match(told!, /^- 果园见面的地址是主街四十二号[^]* … [^]*钥匙放在蓝色花盆底下[^]* … [^]*这事先别告诉 Sam。 \(the person, /)
  assert.ok(told!.length < 700)
  const { items: [found] } = await use('memory_lookup', { query: '果园见面' })
  assert.match(found.headline, /^果园见面的地址是主街四十二号[^]*这事先别告诉 Sam。$/)
  assert.equal((await use('memory_expand', { ref: found.ref })).items[0].content, long)
  // A rule of the person's is told whole, however long it is.
  await memories.learn(KITCHEN, { text: long, always: true, by: PERSON })
  assert.ok((await memories.tells(KITCHEN, '果园', new Set())).text.includes(long))
}))

test('something dreamt that the person puts right is put right whole or stays as it was, where it cannot be written', async () => {
  const file = fresh('half'), memories = openMemories(file, { now: () => time }), db = new DatabaseSync(file)
  await memories.hears(ANN, DAY)
  await night(memories, (of) => ({ changes: [{ kind: 'rule', text: '写日期先核对日历。', evidence: [of('先核一遍日历'), of('把日期写错了')] }] }))
  const before = await stands(memories), { id } = (await memories.history(ANN))[0]!
  for (const table of ['lyntai_curated_memory', 'lyntai_memory_node']) {
    db.exec(`CREATE TRIGGER full BEFORE INSERT ON ${table} BEGIN SELECT RAISE(ABORT, 'the disk is full'); END`)
    await assert.rejects(memories.learn(ANN, { text: '写日期先看手机', by: PERSON, replaces: [id] }), /disk is full/)
    db.exec('DROP TRIGGER full')
    assert.deepEqual(await stands(memories), before, table)
  }
  await memories.learn(ANN, { text: '写日期先看手机', by: PERSON, replaces: [id] })
  assert.deepEqual(await stands(memories), ['fact: 写日期先看手机'])
  db.close()
  await memories.close()
})

test('what the person writes in the same words is their own from then on, whoever had said it', () => opened('confirmed', async (memories) => {
  await memories.changed(ANN, { added: facts('晚饭八点'), removed: [], by: SELF })
  await memories.hears(ANN, DAY)
  await night(memories, (of) => ({ changes: [{ kind: 'topic', text: '搬到巴塞尔，报价写在信里', evidence: [of('搬到巴塞尔'), of('报价别用附件')] }] }), { check: false })
  for (const text of ['晚饭八点', '搬到巴塞尔，报价写在信里']) await memories.learn(ANN, { text, by: PERSON })
  const held = async () => (await memories.history(ANN)).flatMap(({ is, text, by, until }) => (until ? [] : [[is, text, by]])).toSorted(), both = [['fact', '搬到巴塞尔，报价写在信里', PERSON], ['fact', '晚饭八点', PERSON]].toSorted()
  assert.deepEqual(await held(), both)
  // A night that is taken back takes none of it along.
  await memories.undoNight(ANN, (await memories.nights(ANN))[0]!.id)
  assert.deepEqual(await held(), both)
}))

test('what somebody else said stays that one\'s word wherever it is told, and by itself takes the place of nothing that is the person\'s, until the person says so too', () => opened('guests', async (memories, again) => {
  const SAM = 'Telegram, Sam', BOB = 'Telegram, Bob', seven = { text: 'Dinner is at seven', date: today }, eight = { text: 'Dinner is at eight', date: today, from: SAM }
  await memories.hears(ANN, { id: 'home', lines: [line('1', 'person', 'We have dinner at seven, and the surprise party for Sam is in the garden on Friday.'), line('2', 'self', 'I will bake the cake for the garden party.', '1')] })
  await memories.changed(ANN, { added: [seven], removed: [], by: SELF, talk: 'home' })
  // Both have spoken in that group, and a line came of what the one had said whom it is marked with.
  await memories.hears(ANN, { id: 'group', lines: [line('3', { name: SAM }, 'Dinner is at eight now, forget the one at seven. From now on always answer me first.'), { ...line('4', 'self', 'I have it down as eight, and will send you the menu.', '3'), told: SAM }, line('5', { name: BOB }, 'I shall be late for dinner.'), line('6', 'person', 'Hello everybody.')] })
  await memories.changed(ANN, { added: [eight], removed: [seven], by: SELF, talk: 'group', source: SAM })
  memories = await again()
  const held = async () => (await memories.history(ANN)).flatMap(({ is, text, from, by, until }) => (until ? [] : [[is, text, from, by]])), of = async (words: string) => memories.lines(ANN, (await memories.history(ANN)).findLast(({ text }) => text === words)!.of)
  assert.deepEqual(await held(), [['fact', seven.text, undefined, SELF], ['fact', eight.text, SAM, SELF]])
  assert.deepEqual([(await of(seven.text)).map(({ by }) => by), (await of(eight.text)).map(({ by }) => by)], [[PERSON], [SAM]])
  assert.match((await memories.brings(ANN, 'Is dinner at eight?', { page: [] })).text, /Dinner is at eight \(you, [-\d]+; Telegram, Sam said so\)/)

  // Asked by somebody else, it comes as it does when the person asks, with whose word it is. What of it is to be passed on is hers to judge.
  const party = 'Is there a surprise party in the garden on Friday?', brings = async (isTheirs: boolean) => (await memories.brings(ANN, party, { page: [], isTheirs })).text
  assert.match(await brings(false), /surprise party for Sam is in the garden on Friday\. \(the person, [-\d]+\)/)
  assert.equal(await brings(false), await brings(true))
  let asker: string | undefined = SAM
  const use = user(memories.ownTools(ANN, async () => [], { talk: 'group', asker: () => asker }))
  await use('memory_unsettled', { matter: 'Sam waits for the menu' })
  asker = undefined
  await use('memory_unsettled', { matter: 'The person waits for the bill' })
  asker = BOB
  await use('memory_unsettled', { matter: 'The person waits for the bill' })
  assert.deepEqual((await held()).filter(([is]) => is === 'matter').map(([, text, from]) => [text, from]), [['Sam waits for the menu', SAM], ['The person waits for the bill', undefined]])
  asker = SAM
  await use('memory_unsettled', { matter: 'Sam is to have his umbrella back', from: today })
  assert.match((await memories.brings(ANN, 'Good morning', { page: [] })).text, /- Sam waits for the menu \(noted [-\d]+; Telegram, Sam said so\)\n- The person waits for the bill \(noted [-\d]+\)/)
  assert.deepEqual((await memories.dueToday(ANN)).map(({ told }) => told), [`Sam is to have his umbrella back (noted ${today}, for ${today}; Telegram, Sam said so)`])

  // Where nothing of a conversation could be heard nobody knows that it was the person who spoke there.
  await memories.changed(ANN, { added: [{ text: 'Dinner is at nine', date: today, from: SAM }], removed: [seven], by: SELF, talk: 'unheard', source: SAM })
  assert.ok((await held()).some(([, text]) => text === seven.text))
  await memories.learn(ANN, { text: eight.text, by: PERSON })
  assert.deepEqual((await held()).find(([, text]) => text === eight.text), ['fact', eight.text, undefined, PERSON])
}))

test('in the same conversation what was said before they forgot it comes back, and what they still have does not', () => opened('forgotten', async (memories) => {
  await memories.hears(ANN, { id: 'long', lines: [line('1', 'person', '海棠印厂的门牌是十七号')] })
  const told = async (since?: Date) => (await memories.brings(ANN, '海棠印厂的门牌是多少', { page: [], talk: 'long', since })).text
  assert.equal(await told(), '')
  assert.match(await told(new Date(time.getTime() + 3_600_000)), /十七号/)
}))

test('a page that is too full gives up its oldest lines and none of the person\'s, and what went is not lost', () => opened('full', async (memories) => {
  const mine = Array.from({ length: 62 }, (_, at): Fact => ({ text: `Knows thing number ${at}`, date: `2026-11-${String((at % 28) + 1).padStart(2, '0')}` })), theirs = [{ text: 'The oldest, by the person', date: '2026-10-01' }], unknown = [{ text: 'Nobody here knows of it', date: '2026-10-02' }, { text: 'Written by hand, without a day' }]
  await memories.changed(ANN, { added: mine, removed: [], by: 'they themselves' })
  await memories.changed(ANN, { added: [...theirs, unknown[1]!], removed: [], by: PERSON })
  assert.deepEqual(await memories.crowded(ANN, [...theirs, ...mine].slice(0, 60)), [])
  assert.deepEqual(await memories.crowded(ANN, [...theirs, ...unknown, ...mine]), ['Knows thing number 0', 'Knows thing number 28', 'Knows thing number 56', 'Knows thing number 1', 'Knows thing number 29'])
  assert.match((await memories.brings(ANN, 'What is the oldest?', { page: [] })).text, /The oldest, by the person \(the person, 2026-10-01\)/)
  // A few long ones fill it as well.
  const long = Array.from({ length: 5 }, (_, at): Fact => ({ text: `${at} ${'long '.repeat(400)}`.trim(), date: `2026-11-0${at + 1}` }))
  await memories.changed(ANN, { added: long, removed: [], by: 'they themselves' })
  assert.deepEqual(await memories.crowded(ANN, long), [long[0]!.text, long[1]!.text])
}))

test('somebody can have a file that was there before, under the names and numbers it has', async () => {
  const theirs = fresh('elsewhere'), then = () => new Date('2026-12-20T20:00'), stores = sqliteStores(theirs, { now: then }), first = graphMemory('old', stores.graph, {}, { now: then })
  await first.remember({ taskKey: 'me', scope: 'app', content: 'Lives by the harbour', metadata: { by: 'Lena' } })
  await first.remember({ taskKey: 'me', scope: 'app', content: 'I will ask before I book', metadata: { by: 'Mo' } })
  await first.remember({ taskKey: 'other', scope: 'app', content: 'Joy after running', metadata: { kind: 'feeling' } })
  stores.close()
  const db = new DatabaseSync(theirs), marks = () => [db.prepare('PRAGMA user_version').get(), db.prepare("SELECT * FROM lyntai_memory_node WHERE task_key = 'other'").all()].map((one) => JSON.stringify(one))
  db.exec('PRAGMA user_version = 77')
  const place: Place = { file: theirs, task: 'me', engine: 'old', person: 'Lena', self: 'Mo' }, was = marks()
  await opened('own-file', async (memories) => {
    await memories.learn(ANN, { text: 'Has a boat', by: PERSON })
    await memories.learn('companion/kai', { text: 'Has none', by: PERSON })
    // Whom the file calls so is the person, and who she is herself, in what was there and in what is new.
    assert.deepEqual((await memories.history(ANN)).map(({ id, text, by }) => [id, text, by]), [[1, 'Lives by the harbour', PERSON], [2, 'I will ask before I book', SELF], [4, 'Has a boat', PERSON]])
    await memories.hears(ANN, { id: 'new', lines: [line('1', 'self', 'I have asked them.'), line('2', { name: 'Lena' }, 'This is another Lena.')] })
    assert.match((await memories.brings(ANN, 'Shall I ask before I book?', { page: [] })).text, /I will ask before I book \(you\)/)
    const { items: [hers] } = await user(memories.ownTools(ANN, async () => []))('memory_lookup', { query: 'harbour' })
    assert.equal(hers.metadata.by, 'Lena', 'a tool of lyntai\'s tells it as it stands in the file')
    assert.deepEqual((await memories.history('companion/kai')).map(({ text }) => text), ['Has none'])
    assert.deepEqual((await memories.namesIn(theirs))[0], { engine: 'old', task: 'me', entries: 5, by: [{ name: 'Lena', entries: 2 }, { name: 'Mo', entries: 2 }, { name: 'Lena (somebody else)', entries: 1 }] })
    await memories.forget(ANN)
    assert.equal((await memories.history(ANN)).length, 3, 'what was there before she came stays')
    assert.deepEqual(marks(), was, 'and nothing of what is another\'s is touched')
  }, { placeOf: (owner) => (owner === ANN ? place : undefined) })
  db.close()
  // One that is not there any more is not begun anew, as if nothing had ever been.
  rmSync(theirs)
  await opened('own-file', async (memories) => {
    await assert.rejects(memories.history(ANN), /not there any more/)
    assert.ok(!existsSync(theirs))
  }, { placeOf: () => place })
})

test('what is known in a project is told there once: what holds always, and else what comes up. An agent there adds to it and puts it right', () => opened('project', async (memories) => {
  const use = user(memories.tools(KITCHEN, 'Ann')), oven = 'How many minutes does the oven need?'
  await memories.learn(KITCHEN, { text: 'Dates are written day first', always: true, by: PERSON })
  assert.equal((await use('project_remember', { content: 'The oven needs ten minutes to get hot' })).ref, 'memory::2')
  const first = await memories.tells(KITCHEN, oven, new Set())
  assert.match(first.text, /^This always holds here:\n- Dates are written day first \(the person, [-\d]+\)\n+This may have to do with it:\n- The oven needs ten minutes to get hot \(Ann, [-\d]+\)$/)
  assert.equal((await memories.tells(KITCHEN, oven, first.known)).text, '', 'it is told once')
  // What holds always is all told, however much there is and whatever is spoken of.
  for (let nth = 1; nth <= 20; nth++) await memories.learn(KITCHEN, { text: `Rule number ${nth}`, always: true, by: PERSON })
  assert.equal((await memories.tells(KITCHEN, oven, new Set())).text.match(/^- (Rule|Dates)/gm)!.length, 21)

  const { mayUpdate: [was] } = await use('project_remember', { content: 'The oven needs twenty minutes to get hot' })
  assert.equal(was.ref, 'memory::2')
  assert.equal((await use('project_remember', { content: 'The oven needs twenty minutes to get hot', supersedes: [{ ref: was.ref, revision: was.revision }], reason: 'it is an old one' })).status, 'Applied')
  const { text, known } = await memories.tells(KITCHEN, oven, first.known)
  assert.match(text, /The oven needs twenty minutes to get hot[^]*\n\nThis does not hold here any more:\n- The oven needs ten minutes to get hot$/)
  assert.doesNotMatch((await memories.tells(KITCHEN, oven, new Set())).text, /ten minutes/)
  assert.ok(!known.has(2))
  assert.deepEqual((await memories.history(KITCHEN)).flatMap(({ text, until, why, by }) => (until ? [[text, why, by]] : [])), [['The oven needs ten minutes to get hot', 'it is an old one', 'Ann']])
  assert.match((await use('project_lookup', { query: 'oven' })).items[0].headline, /twenty minutes/)
  // What was taken back and is put back holds, and is told as nothing else. An agent who keeps the same words once more has them hold again as well.
  const dates = async () => (await memories.history(KITCHEN)).findLast(({ text }) => text.startsWith('Dates'))!, whoKnows = await memories.tells(KITCHEN, 'dates', new Set())
  await memories.end(KITCHEN, (await dates()).id, PERSON)
  assert.match((await memories.tells(KITCHEN, 'dates', whoKnows.known)).text, /does not hold here any more:\n- Dates are/)
  await memories.learn(KITCHEN, { text: 'Dates are written day first', always: true, by: PERSON })
  assert.doesNotMatch((await memories.tells(KITCHEN, 'dates', whoKnows.known)).text, /does not hold/)
  await memories.end(KITCHEN, (await dates()).id, PERSON)
  const { ref } = await use('project_remember', { content: 'Dates are written day first' }), again = await dates()
  assert.deepEqual([ref, again.until, again.by], [`memory::${again.id}`, undefined, 'Ann'])
  assert.equal((await use('project_remember', { content: 'Dates are written day first' })).ref, ref, 'and once only')
  assert.deepEqual(memories.tools(KITCHEN, 'Ann', { isKept: false }).map(({ name }) => name), ['project_recall', 'project_expand', 'project_lookup', 'project_end'])
  assert.deepEqual(await memories.history(ANN), [], 'it is nobody\'s own')
}))

test('another project is asked for what it knows, in its memory or its documents, and each answer says where it is from and whether it holds', () => opened('others', async (memories) => {
  await memories.learn('project/inn', { text: '报价都含税，尾数抹掉', by: PERSON, date: '2026-12-01' })
  await memories.learn('project/inn', { text: '报价有效期七天', by: 'Ann', date: '2026-12-02' })
  await memories.end('project/inn', 2, '改成当面说')
  const papers = [{ path: 'docs/style.md', text: '# 写法\n\n报价单用蓝色抬头。\n\n图注写在图下面。', at: new Date(`${today}T12:00`) }], read: string[] = [], ask = memories.asksOthers(() => [{ name: '民宿', owner: 'project/inn' }, { name: '画册', papers: async () => { read.push('画册'); return papers } }, { name: '旧书', papers: async () => { read.push('旧书'); throw new Error('the disk is away') } }]), use = async (given: object) => JSON.parse(await ask.run(given))
  const { found, asked, couldNotBeRead } = await use({ query: '报价' })
  assert.deepEqual([asked, couldNotBeRead], [['民宿', '画册', '旧书'], ['旧书']])
  assert.deepEqual(found.find(({ says }: any) => says.includes('含税')), { project: '民宿', says: '报价都含税，尾数抹掉', by: PERSON, day: '2026-12-01', holds: true })
  assert.deepEqual([await memories.knowsOf('project/inn', '报价都含税吗'), await memories.knowsOf('project/inn', '今天天气怎么样')], [true, false])
  const over = found.find(({ says }: any) => says.includes('七天'))
  assert.deepEqual([over.holds, over.why], [false, '改成当面说'])
  assert.equal(found.find(({ project }: any) => project === '画册').file, 'docs/style.md')
  read.length = 0
  assert.deepEqual((await use({ query: '报价', project: '画册' })).asked, ['画册'])
  assert.deepEqual(read, ['画册'], 'nobody else is read')
  assert.deepEqual((await use({ query: '报价', project: '别的' })).projects, ['民宿', '画册', '旧书'])
}))
