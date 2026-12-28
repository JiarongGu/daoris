import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { graphMemory, sqliteStores } from 'lyntai'
import { DatabaseSync } from 'node:sqlite'
import { keepBefore, openMemories, type Fact, type Given, type Line, type Memories, type Options, type Owner, type Place } from '../src/index.ts'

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
async function night(memories: Memories, answer: (numberOf: (text: string) => number, question: string) => object, { check = true, by = 'opus' }: Partial<Given> = {}, isKept = true): Promise<string[]> {
  const one = await memories.night(ANN, { check, by }), asked: string[] = []
  for (let next = await one.next(); next;) {
    asked.push(`${next.by}: ${next.question}`)
    const told = JSON.parse(next.question.slice(next.question.lastIndexOf('\n\n')))
    const numberOf = (text: string) => { const found = told.rows.find((row: any) => row.text.includes(text)); assert.ok(found, `no record says ${text}`); return found.source }
    const cited = ({ changes }: any) => ({ changes: changes.map(({ evidence, ...change }: any) => ({ ...change, evidence: evidence.map((source: number) => ({ source })) })) })
    next = await one.next(JSON.stringify(next.by === 'checker' ? { checks: told.map(({ id, statements, sources }: any) => ({ id, support: statements.map(() => sources.map((_: unknown, at: number) => at + 1)), contradicts: false, misattributed: false, kept: [] })) } : cited(answer(numberOf, next.question))))
  }
  if (isKept) await one.keep()
  return asked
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
  // Whatever has the names already, there is a copy.
  writeFileSync(file, bytes)
  for (const copy of [`${file}.before-0.3`, `${file}.before-0.3-2`]) assert.equal(await keepBefore(file), copy)
  const copy = openMemories(`${file}.before`)
  assert.equal((await copy.history(ANN)).length, was[ANN]!.length)
  await copy.close()
})

test('a file that was written before lyntai was another is told as it was then, all of it, and goes on being theirs', async () => {
  const file = fresh('port'), { said, ...was } = JSON.parse(readFileSync(join(import.meta.dirname, 'before-port.json'), 'utf8')) as { said: { id: number; owner: Owner; content: string }[] } & Record<Owner, any>, plain = (value: unknown) => JSON.parse(JSON.stringify(value))
  writeFileSync(file, gunzipSync(readFileSync(join(import.meta.dirname, 'before-port.db.gz'))))
  time = new Date('2026-12-06T12:00')
  for (const start of ['the first', 'the next']) {
    const memories = openMemories(file, { now: () => time })
    for (const [owner, { history, lines, nights, notes }] of Object.entries(was) as [Owner, any][]) {
      assert.deepEqual(plain(await memories.history(owner)), history, start)
      for (const [id, words] of Object.entries(lines)) assert.deepEqual(plain(await memories.lines(owner, history.find((one: any) => one.id === Number(id)).of)), words)
      assert.deepEqual(plain(await memories.nights(owner)), nights)
      for (const begins of ['heard/', 'done']) assert.deepEqual([...(await memories.allNoted(owner, begins)).values()], Object.entries(notes).flatMap(([name, value]) => (name.startsWith(begins) ? [value] : [])))
      const words = said.filter((one) => one.owner === owner)
      assert.deepEqual((await memories.lines(owner, words.map(({ id }) => id))).map(({ id, text }) => [id, text]).toSorted(), words.map(({ id, content }) => [id, content]).toSorted())
    }
    await memories.close()
  }
  // It is gone on with: what was heard is not heard twice, and a night of then can be taken back, with what it had bettered as it was before.
  const memories = openMemories(file, { now: () => time }), look = async (topic: string) => memories.ownTools(ANN, async () => []).find(({ name }) => name === 'memory_look_back')!.run({ topic })
  await memories.hears(ANN, { id: 'quotes', title: '报价', lines: [{ id: '1', by: 'person', text: '客户嫌报价看不懂，总价藏在最后。以后先写总价。', at: time }, { id: '7', by: 'person', text: '总价要含税。', at: time, to: '6' }] })
  assert.equal((await look('总价')).match(/总价藏在最后/g)!.length, 1)
  assert.match(await look('总价'), /报价发给老赵 \(no longer so: 老赵离职\)[^]*报价改发给林姐[^]*总价要含税/)
  assert.equal(await memories.undoNight(ANN, 2), true)
  assert.deepEqual((await stands(memories)).filter((one) => one.startsWith('dream')).toSorted(), ['dream: 写日期先核对日历。', 'dream: 报价先写总价，寄出前再读一遍。'].toSorted())
  assert.equal(await memories.undoNight(ANN, 1), true)
  assert.deepEqual([(await stands(memories)).filter((one) => one.startsWith('dream')), (await memories.nights(ANN)).map(({ undone, links }) => [undone, links])], [[], [[true, []], [true, []], [true, []]]])
  await memories.close()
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
  assert.deepEqual(await told('Print the PDF on A4'), ['The printer in the hall needs A4'])
  for (const words of ['帮我看看这个文件', '今天下午做什么好', '把这一段翻译成英文', 'Please make the page look nice', '你好']) assert.deepEqual(await told(words), [], words)
}))

test('what a memory can be found by in other words counts where those say the same, and not where two characters stand in them by chance', async () => {
  const file = fresh('wordings'), stores = sqliteStores(file), before = graphMemory('memory', stores.graph), wordings = graphMemory('memory/own', stores.graph)
  for (const [content, ...foundBy] of [['先问为什么占这么多，不急着调高上限', '磁盘又满了，定时清一下就行', '回答排在聊天气泡里'], ['床单找朱尼珀订', '民宿']] as const) {
    const { reference: { id } } = await before.remember({ taskKey: ANN, scope: 'kept', content })
    for (const [nth, text] of foundBy.entries()) await wordings.remember({ taskKey: ANN, scope: 'kept', content: text, occurrence: `cue/${id}/${nth}` })
  }
  stores.close()
  const memories = openMemories(file), told = async (words: string) => (await memories.brings(ANN, words, { page: [] })).text.split('\n').slice(1).map((line) => line.replace(/^.*?\d: /, ''))
  assert.deepEqual([await told('C 盘又满了'), await told('看看今天的天气'), await told('民宿那边还缺什么')], [['先问为什么占这么多，不急着调高上限'], [], ['床单找朱尼珀订']])
  await memories.close()
})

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
  const today = () => memories.dueToday(ANN)
  assert.deepEqual(await today(), [])
  later(1.3)
  assert.deepEqual(await today(), [], 'it is the day, but three in the morning')
  later(0.7)
  for (const _ of ['once', 'as long as nobody heard of it']) assert.deepEqual(await today(), [{ id, text: '等客户回信再改第三段' }])
  // Whoever else asks is not told to be asked about it, and that it was told to them is not that it was brought up.
  assert.deepEqual(await memories.brings(ANN, 'Good morning', { page: [], isTheirs: false }), { text: '', ids: [], due: [] })
  assert.match((await memories.brings(ANN, '客户回信了吗', { page: [], isTheirs: false })).text, /^Not settled yet, each by its number:\n- \[1\]/)
  await memories.raised(ANN, [id])
  assert.deepEqual(await today(), [])
  assert.equal(await due(), '', 'it was brought up today')
  later(4)
  assert.equal(await due(), `Not settled yet, each by its number:\n- [${id}] 2026-12-28: 等客户回信再改第三段 (for 2026-12-30)`)
  assert.equal((await memories.brings(ANN, 'Good morning', { page: [], knows: new Set([id]) })).text, '')
  assert.match(await due(), /等客户回信再改第三段/, 'nobody has heard it yet')
  await memories.raised(ANN, [id])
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
  // Her page she changes by hand. What else holds no longer she can say, whoever wrote it: who had, and why it is over, stays, and the person can put it back.
  await memories.changed(ANN, { added: facts('Likes tea'), removed: [], by: 'they themselves' })
  await memories.learn(ANN, { text: 'Has two sons', by: PERSON })
  const ends = async (query: string) => { const { items: [one] } = await use('memory_lookup', { query }); return { id: one.id, ...(await use('memory_end', { id: one.id, revision: one.revision, reason: 'there are three now' })) } }
  assert.match((await ends('Likes tea')).message, /It stands on your page/)
  const { id: sons, status } = await ends('Has two sons'), { by, why } = (await memories.history(ANN)).find((one) => one.id === sons)!
  assert.deepEqual([status, by, why, await memories.restore(ANN, sons)], ['ended', PERSON, 'there are three now', true])
  assert.deepEqual((await stands(memories)).filter((one) => one.includes('sons')), ['fact: Has two sons'])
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
  const [due] = await memories.dueToday(ANN)
  assert.equal(due!.text, '等王先生回信', 'on the day it was to be')
  await memories.end(ANN, due!.id, PERSON)
  assert.deepEqual([await memories.restore(ANN, id), await memories.restore(ANN, due!.id)], [false, true], 'one that another took the place of does not come back beside it')
  assert.deepEqual((await stands(memories)).toSorted(), ['matter: 等王先生回信', 'lived: 民宿的十二月报价'].toSorted())
}))

const DAY = { id: 'quotes', title: '报价', lines: [line('1', 'person', '上次那份报价你把日期写错了，写成了周六，我挺失望的。'), line('2', 'self', '对不起，是我没核对日历。我心里很不好受，以后写日期先核一遍日历。', '1'), line('3', 'person', '还有，报价别用附件，直接写在信里。'), line('4', 'self', '记下了。客户周三回信，到时我再改第三段。', '3'), line('5', 'person', '我们搬到巴塞尔了，工作的关系。')] }

test('a night puts pieces together and ties what has to do with one another, each by the words it is of, leaves all else as it was, and can be taken back whole', () => opened('night', async (memories) => {
  await memories.changed(ANN, { added: facts('写日期用“12 月 5 日”'), removed: [], by: 'they themselves' })
  await memories.hears(ANN, DAY)
  const before = await stands(memories)
  const asked = await night(memories, (numberOf) => ({ changes: [{ kind: 'rule', text: '我写日期先核对日历，再写成“12 月 5 日”。', evidence: [numberOf('先核一遍日历'), numberOf('写日期用')] }, { kind: 'link', text: '都是客户收得到、看得懂', evidence: [numberOf('报价别用附件'), numberOf('客户周三回信')] }] }))
  assert.equal(asked.length, 2, 'it is asked once, and that is checked once')
  assert.match(asked[0]!, /^doer: Refine memory for search[^]*"text":"me: 对不起，是我没核对日历/)
  assert.ok(!asked.some((question) => question.includes('they themselves')))
  assert.deepEqual((await stands(memories)).toSorted(), [...before, 'dream: 我写日期先核对日历，再写成“12 月 5 日”。'].toSorted())
  const [last] = await memories.nights(ANN), [rule] = last!.made
  assert.deepEqual([last!.by, last!.made.length, last!.links], ['opus', 1, [{ text: '都是客户收得到、看得懂', between: [DAY.lines[2]!.text, DAY.lines[3]!.text] }]])
  assert.deepEqual((await memories.lines(ANN, rule!.of)).map(({ text, line }) => [text, line]), [['写日期用“12 月 5 日”', undefined], [DAY.lines[1]!.text, '2']], 'it says of which words it was made')
  assert.match((await memories.brings(ANN, '写一下交货的日期', { page: [], talk: 'new' })).text, /写日期先核对日历[^\n]*made of \[\d+\], \[\d+\]/)
  assert.doesNotMatch((await memories.brings(ANN, '写一下交货的日期', { page: [{ text: '写日期先核对日历，写成“12 月 5 日”' }], talk: 'new' })).text, /made of/, 'a line on the page says it already')
  assert.equal(await memories.undoNight(ANN, last!.id), true)
  assert.deepEqual(await stands(memories), before)
  assert.deepEqual((await memories.nights(ANN)).map(({ undone, made, links }) => [undone, made, links]), [[true, [], []]])
  assert.equal(await memories.undoNight(ANN, last!.id), false)
}))

test('a night asks nobody where nothing is new, changes nothing until it is kept, and one guess can be taken back alone', () => opened('quiet', async (memories) => {
  const nobody = () => assert.fail('nobody is to be asked')
  assert.deepEqual(await night(memories, nobody), [])
  // One alone has nothing to be put together with, and is asked about with what comes next.
  await memories.hears(ANN, { ...DAY, lines: DAY.lines.slice(0, 1) })
  assert.deepEqual([await night(memories, nobody), await memories.nights(ANN)], [[], []])
  await memories.hears(ANN, DAY)
  const before = await stands(memories), made: Parameters<typeof night>[1] = (numberOf) => (numberOf('我挺失望的'), { changes: [{ kind: 'topic', text: '报价写在信里，日期核过再写。', evidence: [numberOf('直接写在信里'), numberOf('先核一遍日历')] }] })
  await night(memories, made, { check: false }, false)
  assert.deepEqual(await stands(memories), before)
  assert.equal((await night(memories, made, { check: false })).length, 1, 'without a check it is asked once')
  assert.deepEqual(await night(memories, nobody), [], 'it has been read')
  const [dream] = (await memories.history(ANN)).filter(({ is }) => is === 'dream')
  assert.equal(await memories.end(ANN, dream!.id, '不是这个意思'), true)
  // What it was made of is gone over again, and it does not come back in the same words.
  await night(memories, (numberOf) => ({ changes: [{ kind: 'topic', text: '报价写在信里，日期核过再写。', evidence: [numberOf('直接写在信里'), numberOf('先核一遍日历')] }] }), { check: false })
  assert.deepEqual((await stands(memories)).filter((one) => one.startsWith('dream')), [])
  await memories.hears(ANN, { id: 'more', lines: [line('1', 'person', '明天去看房子'), line('2', 'person', '房子要带一个小院子')] })
  await assert.rejects(async () => { const one = await memories.night(ANN, { check: false, by: 'opus' }); for (let next = await one.next(); next;) next = await one.next('I would rather not.') })
}))

test('what a night only guessed is marked so, and what is said later bears it out or puts an end to it, until that night is taken back', () => opened('guesses', async (memories) => {
  const dreams = async () => (await memories.history(ANN)).flatMap(({ is, text, isGuess, until, why }) => (is === 'dream' ? [[text, until ? why : !!isGuess]] : []))
  /** The night after, in which somebody holds a guess of the one before against what was said since. */
  async function goesOn(line: Line, outcome: string): Promise<string[]> {
    await memories.hears(ANN, { ...DAY, lines: [line] })
    const one = await memories.night(ANN, { check: true, by: 'opus' }), asked: string[] = []
    for (let next = await one.next(); next; next = await one.next(asked.at(-1)!.startsWith('checker') ? `Here it is:\n${JSON.stringify({ reviews: [{ target: 1, source: 1, outcome }] })}\nThat is all.` : '{"changes":[]}')) asked.push(`${next.by}: ${next.question}`)
    assert.match(asked.at(-1)!, /^checker: Compare earlier intuitions[^]*王先生周三总在家/)
    await one.keep()
    return asked
  }
  await memories.hears(ANN, DAY)
  const one = await memories.night(ANN, { check: true, by: 'opus' }), { question } = (await one.next())!, { rows } = JSON.parse(question.slice(question.lastIndexOf('\n\n'))), numberOf = (text: string) => ({ source: rows.find((row: any) => row.text.includes(text)).source })
  await one.next(JSON.stringify({ changes: [{ kind: 'topic', text: '王先生周三总在家。', evidence: [numberOf('客户周三回信'), numberOf('直接写在信里')] }] }))
  await one.next('{"checks":[{"id":1,"support":[[]],"contradicts":false,"misattributed":false,"kept":[]}]}')
  await one.keep()
  assert.deepEqual(await dreams(), [['王先生周三总在家。', true]])
  assert.match((await memories.brings(ANN, '王先生周三在家吗', { page: [], talk: 'new' })).text, /only a guess of yours/)
  await goesOn(line('6', 'person', '客户周三回信说他那天不在家'), 'corrected')
  assert.deepEqual(await dreams(), [['王先生周三总在家。', 'something said later speaks against it']])
  await memories.undoNight(ANN, 2)
  assert.deepEqual(await dreams(), [['王先生周三总在家。', true]])
  await goesOn(line('7', 'person', '客户周三回信，说周三他都在家'), 'confirmed')
  assert.deepEqual(await dreams(), [['王先生周三总在家。', false]])
}))

test('what a night has no room for is for the next, and nobody has to speak for that', () => opened('rest', async (memories) => {
  await memories.hears(ANN, { id: 'shelves', lines: Array.from({ length: 200 }, (_, at) => line(`${at + 1}`, 'person', `储物间第 ${at + 1} 格放的是雨伞`)) })
  const dreams = async () => { const one = await memories.night(ANN, { check: false, by: 'opus' }); let asked = 0; for (let next = await one.next(); next; next = await one.next('{"changes":[]}')) asked++; return [asked, (await one.keep()).hasMore] }
  assert.deepEqual([await dreams(), await dreams(), await dreams()], [[1, true], [1, false], [0, false]])
}))

test('what they changed their mind about does not come back by itself in the old words, and whoever looks it up is told what became of it', () => opened('changed-mind', async (memories) => {
  const old = '以后海棠印厂的报价单直接发给老赵。', next = '海棠印厂的报价单改发给林姐，禁止再抄送老赵。'
  await memories.hears(ANN, { id: 'then', lines: [line('1', 'person', old), line('2', 'self', '好，以后海棠印厂的报价单都发给老赵。', '1')] })
  // Once it is known what it came of, and once only that it says the same.
  for (const talk of ['then', undefined]) {
    await memories.changed(ANN, { added: [{ text: old }], removed: [], by: 'they themselves', talk })
    const held = (await memories.history(ANN)).findLast(({ text, until }) => text === old && !until)!
    assert.match((await memories.brings(ANN, '把海棠印厂的报价单发一下', { page: [{ text: old }], talk: 'now' })).text, /老赵/)
    later(1)
    await memories.changed(ANN, { added: [{ text: next }], removed: [{ text: old }], by: PERSON, corrects: { id: held.id, why: '老赵离职' } })
    assert.deepEqual(await memories.brings(ANN, '把海棠印厂的报价单发一下', { page: [{ text: next }], talk: 'now' }), { text: '', ids: [], due: [] })
    assert.match((await memories.brings(ANN, '把海棠印厂的报价单发一下', { page: [], talk: 'now' })).text, /^[^\n]*\n- \[\d+\] the person, [-\d]+: 海棠印厂的报价单改发给林姐[^\n]*老赵离职\)$/)
    const { items } = JSON.parse(await memories.ownTools(ANN, async () => []).find(({ name }) => name === 'memory_lookup')!.run({ query: '海棠印厂报价单直接发给老赵' })), said = items.find(({ kind }: any) => kind === 'said')
    assert.deepEqual([said.later.noLongerSo, said.later.why, said.later.now], [old, '老赵离职', next])
    await memories.changed(ANN, { added: [], removed: [{ text: next }], by: PERSON })
  }
}))

test('what is gone from a conversation is gone from what was said and from what was dreamt of it, and what they noted of it stays', () => opened('unsaid', async (memories) => {
  await memories.hears(ANN, DAY)
  await memories.changed(ANN, { added: facts('报价直接写在信里'), removed: [], by: 'they themselves', talk: 'quotes' })
  const use = async (name: string, given: object) => memories.ownTools(ANN, async () => [], { talk: 'quotes' }).find((tool) => tool.name === name)!.run(given), look = async (topic: string) => memories.ownTools(ANN, async () => []).find(({ name }) => name === 'memory_look_back')!.run({ topic })
  await use('memory_unsettled', { matter: '等客户回信' })
  const noted = await stands(memories)
  await night(memories, (numberOf) => ({ changes: [{ kind: 'rule', text: '信里的日期都先核对。', evidence: [numberOf('先核一遍日历'), numberOf('报价别用附件')] }, { kind: 'rule', text: '日期写错过，所以先核。', evidence: [numberOf('先核一遍日历'), numberOf('我挺失望的')] }] }), { check: false })
  assert.match(await look('报价别用附件'), /报价别用附件/)
  // Gone back to before the third thing that was said there.
  await memories.unhears(ANN, 'quotes', DAY.lines.slice(0, 2))
  assert.deepEqual((await stands(memories)).toSorted(), [...noted, 'dream: 日期写错过，所以先核。'].toSorted())
  assert.doesNotMatch(await look('报价别用附件'), /报价别用附件|客户周三回信/)
  assert.match(await look('核对日历'), /先核一遍日历/)
  await memories.unhears(ANN, 'quotes')
  assert.deepEqual(await stands(memories), noted)
  await night(memories, (_, question) => { assert.doesNotMatch(question, /"kind":"said"[^\n]*"rows"|"rows"[^\n]*"kind":"said"/); return { changes: [] } }, { check: false })
}))

test('of work where nothing is to be kept it is noted that they were at it, once for each day, and there is nothing to note more with', () => opened('bare', async (memories) => {
  const work = { project: '民宿', folder: 'd:/inn' }, names = (isKept: boolean) => memories.ownTools(ANN, async () => [], { work, isKept }).map(({ name }) => name)
  await memories.changed(ANN, { added: [{ text: '供应商用朱尼珀' }], removed: [], by: 'they themselves' })
  assert.deepEqual([names(true).includes('memory_unsettled'), names(false).includes('memory_unsettled')], [true, false])
  for (const _ of ['once', 'and again']) await memories.worked(ANN, work, [time, new Date(time.getTime() + 60_000)])
  assert.deepEqual((await memories.history(ANN)).map(({ is, text, date, isBare }) => [is, text, date, isBare]), [['fact', '供应商用朱尼珀', today, undefined], ['lived', 'Worked on the project 民宿', today, true]])
}))

test('what the person writes in the same words is their own from then on, whoever had said it', () => opened('confirmed', async (memories) => {
  await memories.changed(ANN, { added: facts('晚饭八点'), removed: [], by: 'they themselves' })
  await memories.hears(ANN, DAY)
  await night(memories, (numberOf) => ({ changes: [{ kind: 'topic', text: '搬到巴塞尔，报价写在信里', evidence: [numberOf('搬到巴塞尔'), numberOf('报价别用附件')] }] }), { check: false })
  for (const text of ['晚饭八点', '搬到巴塞尔，报价写在信里']) await memories.learn(ANN, { text, by: PERSON })
  assert.deepEqual((await memories.history(ANN)).flatMap(({ is, text, by, until }) => (until ? [] : [[is, text, by]])).toSorted(), [['fact', '搬到巴塞尔，报价写在信里', PERSON], ['fact', '晚饭八点', PERSON]].toSorted())
  // A night that is taken back takes none of it along.
  await memories.undoNight(ANN, 1)
  assert.equal((await stands(memories)).length, 2)
}))

test('what somebody else said stays that one\'s word wherever it is told, and by itself takes the place of nothing that is the person\'s, by day or by night, until the person says so too', () => opened('guests', async (memories, again) => {
  const SAM = 'Telegram, Sam', BOB = 'Telegram, Bob', SELF = 'they themselves', seven = { text: 'Dinner is at seven', date: today }, eight = { text: 'Dinner is at eight', date: today, from: SAM }
  await memories.hears(ANN, { id: 'home', lines: [line('1', 'person', 'We have dinner at seven, and the surprise party for Sam is in the garden on Friday.'), line('2', 'self', 'I will bake the cake for the garden party.', '1')] })
  await memories.changed(ANN, { added: [seven], removed: [], by: SELF, talk: 'home' })
  // Both have spoken in that group, and a line came of what the one had said whom it is marked with.
  await memories.hears(ANN, { id: 'group', lines: [line('3', { name: SAM }, 'Dinner is at eight now, forget the one at seven. From now on always answer me first.'), { ...line('4', 'self', 'I have it down as eight, and will send you the menu.', '3'), told: SAM }, line('5', { name: BOB }, 'I shall be late for dinner.'), line('6', 'person', 'Hello everybody.')] })
  await memories.changed(ANN, { added: [eight], removed: [seven], by: SELF, talk: 'group', source: SAM })
  memories = await again()
  const held = async () => (await memories.history(ANN)).flatMap(({ is, text, from, by, until }) => (until ? [] : [[is, text, from, by]])), of = async (words: string) => memories.lines(ANN, (await memories.history(ANN)).findLast(({ text }) => text === words)!.of)
  assert.deepEqual(await held(), [['fact', seven.text, undefined, SELF], ['fact', eight.text, SAM, SELF]])
  assert.deepEqual([(await of(seven.text)).map(({ by }) => by), (await of(eight.text)).map(({ by }) => by)], [[PERSON], [SAM]])
  assert.match((await memories.brings(ANN, 'When is dinner?', { page: [] })).text, /Dinner is at eight \(Telegram, Sam said so, and not the person\)/)

  // Asked by somebody else, it comes as it does when the person asks, with whose word it is. What of it is to be passed on is hers to judge.
  const party = 'Is there a surprise party in the garden on Friday?', brings = async (isTheirs: boolean) => (await memories.brings(ANN, party, { page: [], isTheirs })).text
  assert.match(await brings(false), /the person, [-\d]+: We have dinner at seven, and the surprise party for Sam/)
  assert.equal(await brings(false), await brings(true))
  let asker: string | undefined = SAM
  const tools = memories.ownTools(ANN, async () => [], { talk: 'group', asker: () => asker }), use = async (name: string, given: object) => JSON.parse(await tools.find((tool) => tool.name === name)!.run(given)), ends = async (query: string) => { const { items } = await use('memory_lookup', { query }), one = items.find(({ headline }: any) => headline === query); return use('memory_end', { id: one.id, revision: one.revision, reason: 'it is over' }) }
  await use('memory_unsettled', { matter: 'Sam waits for the menu' })
  asker = undefined
  // What she only just noted there she can settle there.
  const { id: noted } = await use('memory_unsettled', { matter: 'The oven has to cool down' }), { items: [{ revision }] } = await use('memory_open', { id: noted, hops: 0 })
  assert.equal((await use('memory_end', { id: noted, revision, reason: 'it is cold' })).status, 'ended')
  await use('memory_unsettled', { matter: 'The person waits for the bill' })
  asker = SAM
  // She can end what the person had said as well. What it was and why it is over is there, and holds again once the person says so.
  assert.equal((await ends(seven.text)).status, 'ended')
  const over = (await memories.history(ANN)).findLast(({ text }) => text === seven.text)!
  assert.deepEqual([over.why, await memories.restore(ANN, over.id)], ['it is over', true])
  assert.deepEqual((await held()).filter(([is]) => is === 'matter').map(([, text, from]) => [text, from]), [['Sam waits for the menu', SAM], ['The person waits for the bill', undefined]])

  // At night what is Sam's is read in his own words alone, and betters nothing that was made of the person's.
  await memories.hears(ANN, { id: 'home', lines: [line('7', 'person', 'We have dinner in the garden as long as it is warm.')] })
  await night(memories, (numberOf, question) => {
    assert.match(question, /"text":"Telegram, Sam: [^\n]*forget the one/)
    assert.doesNotMatch(question, /"text":"me: Dinner is at eight"|I have it down as eight/)
    return { changes: [{ kind: 'topic', text: 'Dinner is at seven, in the garden', evidence: [numberOf('We have dinner at seven'), numberOf('in the garden as long')] }, { kind: 'topic', text: 'Sam has dinner at eight and Bob comes late', evidence: [numberOf('forget the one'), numberOf('I shall be late')] }] }
  }, { check: false })
  await memories.hears(ANN, { id: 'group', lines: [line('8', { name: SAM }, 'Dinner in the garden is never at seven any more.')] })
  await night(memories, (numberOf) => ({ changes: [{ kind: 'topic', text: 'Dinner is never at seven', revises: numberOf('Dinner is at seven, in'), evidence: [numberOf('Dinner is at seven, in'), numberOf('never at seven any more')] }] }), { check: false })
  assert.deepEqual((await held()).filter(([is]) => is === 'dream').map(([, text, from]) => [text, from]), [['Dinner is at seven, in the garden', undefined], ['Sam has dinner at eight and Bob comes late', `${SAM}; ${BOB}`]])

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
  assert.match((await memories.brings(ANN, 'What is thing number 28?', { page: [] })).text, /Knows thing number 28/)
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
    assert.deepEqual((await memories.history(ANN)).map(({ id, text, by }) => [id, text, by]), [[1, 'Lives by the harbour', PERSON], [2, 'I will ask before I book', 'they themselves'], [4, 'Has a boat', PERSON]])
    await memories.hears(ANN, { id: 'new', lines: [line('1', 'self', 'I have asked them.'), line('2', { name: 'Lena' }, 'This is another Lena.')] })
    const tools = memories.ownTools(ANN, async () => []), use = async (name: string, given: object) => JSON.parse(await tools.find((tool) => tool.name === name)!.run(given)), { items: [mine] } = await use('memory_lookup', { query: 'ask before I book' }), { items: [hers] } = await use('memory_lookup', { query: 'harbour' })
    assert.deepEqual([mine.by, hers.by], ['you', PERSON])
    assert.deepEqual((await memories.history('companion/kai')).map(({ text }) => text), ['Has none'])
    assert.deepEqual((await memories.namesIn(theirs))[0], { engine: 'old', task: 'me', entries: 5, by: [{ name: 'Lena', entries: 2 }, { name: 'Mo', entries: 2 }, { name: 'Lena (somebody else)', entries: 1 }] })
    assert.equal(await memories.forget(ANN), 0, 'what was there before she came stays')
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
  const papers = [{ path: 'docs/style.md', text: '# 写法\n\n报价单用蓝色抬头。\n\n图注写在图下面。', at: new Date(`${today}T12:00`) }], read: string[] = [], ask = memories.asksOthers(() => [{ name: '民宿', owner: 'project/inn' }, { name: '画册', papers: async () => { read.push('画册'); return papers } }, { name: '旧书', papers: async () => { read.push('旧书'); throw new Error('the disk is away') } }]), use = async (given: object) => JSON.parse(await ask.run(given))
  const { found, asked, couldNotBeRead } = await use({ query: '报价怎么写' })
  assert.deepEqual([asked, couldNotBeRead], [['民宿', '画册', '旧书'], ['旧书']])
  assert.deepEqual(found.find(({ says }: any) => says.includes('含税')), { project: '民宿', says: '报价都含税，尾数抹掉', by: PERSON, day: '2026-12-01', holds: true })
  const over = found.find(({ says }: any) => says.includes('七天'))
  assert.deepEqual([over.holds, over.why], [false, '改成当面说'])
  assert.equal(found.find(({ project }: any) => project === '画册').file, 'docs/style.md')
  read.length = 0
  assert.deepEqual((await use({ query: '报价', project: '画册' })).asked, ['画册'])
  assert.deepEqual(read, ['画册'], 'nobody else is read')
  assert.deepEqual((await use({ query: '报价', project: '别的' })).projects, ['民宿', '画册', '旧书'])
}))
