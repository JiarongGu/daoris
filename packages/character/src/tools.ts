// What an agent goes through a memory with by itself: to look something up, to come upon what has to do with it, to read one thing in full, to go back over how something was from its
// beginning to its end, to note what is not settled, and to say that something does not hold any more. How it is found is lyntai's. Each says what it does and what it gives back, and leaves
// it to whoever has it what they do with that.
import { flatten, splitChunks, walkEngine, type MemoryEngine, type Tool } from 'lyntai'
import { feelingWander } from 'lyntai/feelings'
import { isOf, SCOPE, type Fact } from './index.ts'
import { dayOf, whenOf, type Entry, type Found, type Memory } from './memory.ts'
import { nightsOf } from './night.ts'
import { forNow, SELF, type Its, type Owner } from './places.ts'
import { laterOf } from './said.ts'

/** Something the model has to give in another way, and is told so. */
class Mistake extends Error {}
type Asked = Readonly<Record<string, unknown>>
const record = (value: unknown): Asked => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Asked) : {})
function askedOf(given: unknown): Asked {
  if (typeof given !== 'string') return record(given)
  try { return record(JSON.parse(given)) } catch { throw new Mistake('what it is given is a JSON object') }
}
const textIn = (asked: Asked, name: string): string | undefined => { const value = asked[name]; return typeof value === 'string' && value.trim() ? value.trim() : undefined }
function numberIn(asked: Asked, name: string): number | undefined {
  const value = asked[name], number = typeof value === 'string' && value.trim() ? Number(value) : value
  if (value === undefined || value === null || value === '') return undefined
  if (!Number.isInteger(number)) throw new Mistake(`'${name}' is a whole number`)
  return number as number
}
const listIn = (asked: Asked, name: string): unknown[] => { const list = asked[name] ?? []; if (!Array.isArray(list) || list.length > MOST.names) throw new Mistake(`'${name}' is a list of ${MOST.names} at most`); return list }
function needed(asked: Asked, name: string, what: string): string {
  const text = textIn(asked, name)
  if (text === undefined) throw new Mistake(`say in '${name}' ${what}`)
  if (text.length > MOST.characters) throw new Mistake(`'${name}' has ${text.length} characters, and ${MOST.characters} are the most`)
  return text
}
const text = (description: string) => ({ type: 'string', description }), number = (description: string) => ({ type: 'integer', description })
/** `run` gives back what the model is told, as text or to be told as JSON. */
const toolOf = (name: string, description: string, properties: Record<string, unknown>, required: string[], run: (asked: Asked) => Promise<unknown>): Tool => ({
  name, description, parameters: { type: 'object', ...(required.length > 0 && { required }), properties },
  async run(given) {
    try {
      const told = await run(askedOf(given))
      return typeof told === 'string' ? told : JSON.stringify(told)
    } catch (error) {
      if (error instanceof Mistake) return JSON.stringify({ error: error.message })
      throw error
    }
  }
})

/** So many are told at once, and where nobody says how many. So many can be named, and as long can be what is kept. */
const MOST = { found: 50, usual: 10, back: 20, names: 20, characters: 2000 }
/** What is told of an entry beside what every one has. */
const SHOWN = ['project', 'outcome', 'wanted', 'with', 'from', 'told']
const day = (date: Date | undefined): string | undefined => date && dayOf(date)
const calledBy = ({ sideOf }: Its, by: string | undefined): string | undefined => { const side = sideOf(by); return side === SELF ? 'you' : side || undefined }

/** An entry as it is told. Where only its headline is, and there is more to it, `content` is there and empty. */
function toldOf(its: Its, one: Found | Entry, { isWhole = false, why }: { isWhole?: boolean; why?: ((from: number, to: number) => string | undefined) | undefined } = {}): object {
  const { id, headline, content, grade, kind, by, source, story, note, metadata, validity: { from: since, end, supersededBy, endedReason }, derived, from, degree, revision } = one, { reach, relations = [] } = one as Partial<Found>, shown = SHOWN.filter((name) => metadata[name] !== undefined), before = its.memory.earlier(one)
  return {
    id, headline, content: isWhole ? content : content === headline ? undefined : grade === 'authoritative' ? content : null, kind, by: calledBy(its, by), day: dayOf(whenOf(one)), source, story, note, ...(shown.length > 0 && { metadata: Object.fromEntries(shown.map((name) => [name, metadata[name]])) }),
    since: day(since), until: day(end), replacedBy: supersededBy, reason: endedReason, ...(before.length > 0 && { before: before.map(({ id, headline, validity }) => ({ id, headline, until: day(validity.end), reason: validity.endedReason })) }), madeOf: derived ? from : undefined,
    ...(relations.length > 0 && { says: relations.map(({ relation, other, assertedByThis }) => (assertedByThis ? { [relation]: Number(other.id) } : { by: Number(other.id), [relation]: 'it' })) }), ties: degree || undefined, way: reach && { from: Number(reach.from.id), steps: reach.steps, by: (reach.kind === 'reminds-of' && why?.(Number(reach.from.id), id)) || reach.kind }, revision
  }
}

type Reads = { prefix: string; where?: ((one: Entry) => boolean) | undefined; /** What is told beside each that was found, by number. */ beside?: ((found: readonly Entry[], words: string) => Promise<ReadonlyMap<number, object>>) | undefined; also?: string }
function readingTools(its: Its, { prefix, where = () => true, beside = async () => new Map(), also = '' }: Reads): Tool[] {
  const { memory } = its, { engine, task: taskKey } = memory, limitOf = (asked: Asked) => Math.min(Math.max(numberIn(asked, 'limit') ?? MOST.usual, 1), MOST.found), limit = number(`The most entries to return: ${MOST.usual} where it is left out, ${MOST.found} at most.`)
  /** Why a night tied two of them. */
  const why = () => { const ties = new Map(nightsOf(memory).flatMap(({ links }) => links.flatMap(([from, to, text]) => [[`${from} ${to}`, text], [`${to} ${from}`, text]] as const))); return (from: number, to: number) => ties.get(`${from} ${to}`) }
  async function tell(found: readonly (Found | Entry)[], words: string, isWhole: (one: Entry) => boolean = () => false): Promise<object> {
    const more = await beside(found, words), reason = why()
    return { items: found.map((one) => ({ ...toldOf(its, one, { isWhole: isWhole(one), why: reason }), ...more.get(one.id) })) }
  }
  return [
    toolOf(`${prefix}_lookup`, `Look up what is remembered by the words in it, from earlier conversations as well. It changes nothing. Returns short headlines, the best first, each with an 'id', whose it is and its day. Where 'content' is null there is more to read, which ${prefix}_open gives. 'before' is what an entry took the place of, and why. It goes by words alone: what was told in another language or by another word is not found, and nothing found means that nothing that is kept has these.${also}`,
      { query: text('What to look up: a few words that the entry would hold.'), limit }, ['query'], async (asked) => {
        const query = needed(asked, 'query', 'what to look up'), most = limitOf(asked), found = await memory.recall(query, { limit: most, where: (one) => one.derived || where(one) })
        // What a dream made is told by the words it was made of, where there are any that can be told.
        const said = found.flatMap((one) => { const made = one.derived ? memory.entries({ ids: one.from }, (source) => !source.derived && memory.holds(source) && where(source)) : []; return made.length ? made : where(one) ? [one] : [] })
        return tell([...new Map(said.map((one) => [one.id, found.find(({ id }) => id === one.id) ?? one])).values()].slice(0, most), query)
      }),
    toolOf(`${prefix}_wander`, `Come upon a few things that have to do with what is being talked about, though none of them was asked for. Each is a line with an 'id', and 'way' says from which entry it was come to, and by what.${also}`,
      { about: text('What is being talked about, in its own words. Left out, it begins at what came up last.'), limit }, [], async (asked) => {
        const query = textIn(asked, 'about'), most = limitOf(asked)
        let held: Found[] = []
        for await (const { items } of walkEngine(engine, { taskKey, ...(query && { query }), lens: 'wander', limit: Math.ceil(most / 2) }, { maxItems: most * 2 })) if ((held = memory.told(items, where)).length >= most) break
        return tell(held.slice(0, most), query ?? '')
      }),
    toolOf(`${prefix}_open`, `Read one entry in full, and the headlines of what it is tied to, each with the way that leads there. It is told whether or not it still holds: where 'until' is there it does not, from that day on.${also}`,
      { id: number('The \'id\' of an entry.'), hops: number('How many ties away from it to go: 1 where it is left out, 0 for the entry alone.') }, ['id'], async (asked) => {
        const id = numberIn(asked, 'id') ?? -1, { items } = await engine.expand({ taskKey, reference: memory.ref(id), lens: 'wander', hops: numberIn(asked, 'hops') ?? 1 }), found = memory.told(items, where), [one] = found.length ? found : memory.entries({ ids: [id] }, where)
        if (one?.id !== id) throw new Mistake('there is no such entry here')
        return tell([one, ...found.slice(1)], one.content, ({ id: other }) => other === id)
      })
  ]
}

/** Puts an end to one. `refuses` says of one why it cannot be. */
function endTool({ memory }: Its, { prefix, where = () => true, refuses = async () => undefined, also = '' }: Pick<Reads, 'prefix' | 'where' | 'also'> & { refuses?: (one: Entry) => Promise<string | undefined> }): Tool {
  return toolOf(`${prefix}_end`, `Put an end to an entry that holds no longer, such as what was not settled and is by now. It stays readable as history with the reason, and the person can put it back. Returns whether it is ended, and if not, why.${also}`,
    { id: number('The \'id\' of the entry.'), revision: number('Its \'revision\', as you read it. Where the entry is another by now, nothing is ended.'), reason: text('Why it holds no longer.'), by: number('The \'id\' of the entry that took its place, where there is one.') }, ['id', 'reason'], async (asked) => {
      const reason = needed(asked, 'reason', 'why it holds no longer'), revision = numberIn(asked, 'revision'), by = numberIn(asked, 'by'), one = memory.entries({ ids: [numberIn(asked, 'id') ?? -1] }, where)[0]
      if (!one || (by !== undefined && !memory.entries({ ids: [by] }, where).length)) throw new Mistake('there is no such entry here')
      if (!memory.holds(one)) return { status: 'ended-before', message: 'It had been ended already, and nothing was changed.' }
      const why = await refuses(one)
      if (why !== undefined) return { status: 'not-ended', message: `${why}. Nothing was ended.` }
      if (revision !== undefined && revision !== one.revision) return { status: 'changed', message: 'It is not as you read it, so nothing was ended.', revision: one.revision }
      await memory.change(() => memory.end(one.id, reason, by))
      return { status: 'ended', message: 'It is history now, and can still be read.' }
    })
}

/** How something was from its beginning to its end. Lyntai follows what belongs together, here also what does not hold any more, and past what dreams made of it. */
function backTool(its: Its, where: (one: Entry) => boolean): Tool {
  const { memory } = its, { engine, task: taskKey } = memory
  const past: MemoryEngine = { name: engine.name, supported: engine.supported, remember: (write, cancel) => engine.remember(write, cancel), recall: (query, cancel) => engine.recall(query, cancel), async expand(expansion, cancel) { const { items, ran } = await engine.expand({ ...expansion, validity: 'history' }, cancel), told = new Set(memory.entries({ ids: items.map(({ reference }) => Number(reference.id)) }, ({ derived }) => !derived).map(({ id }) => id)); return { ran, items: items.filter(({ reference }) => told.has(Number(reference.id))) } } }
  const feelings = feelingWander(past, { threadKey: 'talk' })
  /** Where a topic is spoken of, the best first. What has one word of it is about something else where another has all of them. A name that something goes under is as good as its words. */
  async function placesOf(topic: string): Promise<number[]> {
    const found = await memory.recall(topic, { limit: MOST.back, validity: 'history', where: (one) => !one.derived && where(one) }), best = Math.max(0, ...found.map(({ score }) => score))
    return [...memory.entries({ metadata: { story: topic } }, (one) => !one.derived).slice(0, 1), ...found.filter(({ score }) => score >= (best * 2) / 3).sort((one, other) => other.score - one.score)].map(({ id }) => id)
  }
  return toolOf('memory_look_back', 'Look back on one thing from its beginning to its end: what was said and done of it, each as it was then with its day and whose it is, the oldest first. Of what was no longer so later on it says so, and why.',
    { topic: text('What to look back on, in a word or two that were used for it.'), id: number('In place of a topic, an entry that belongs to it.') }, [], async (asked) => {
      const id = numberIn(asked, 'id'), topic = textIn(asked, 'topic')
      if (id === undefined && topic === undefined) throw new Mistake('say in \'topic\' what to look back on, or give the \'id\' of an entry')
      const told = new Map<number, Entry>(), lines: string[] = []
      for (const start of id === undefined ? await placesOf(topic!) : [id]) {
        if (told.has(start) || told.size >= MOST.back) continue
        const moments = await feelings.from(memory.ref(start), { taskKey, maxItems: MOST.back - told.size }), all = memory.versions(moments.map(({ item }) => Number(item.reference.id))).filter((one) => !one.derived && !told.has(one.id) && where(one))
        for (const one of all) told.set(one.id, one)
        lines.push(...all.map((one) => { const { content, story, note, source, validity: { endedReason } } = one, notes = [story, note, source, endedReason && `no longer so: ${endedReason}`].filter(Boolean).join('; '); return flatten(`- ${dayOf(whenOf(one))} ${calledBy(its, one.by) ?? 'nobody says who'}: ${content}${notes ? ` (${notes})` : ''}`) }))
      }
      return lines.length ? ['## How it was, as said on each day, one thing at a time and oldest first. It does not say how they feel now', ...lines].join('\n') : { found: 'nothing that is kept belongs to this' }
    })
}

/** `about` is what goes with something that is noted, and without `isKept` nothing is. `asker` is who speaks to them just then, where that is not the person. `ended` finds what was kept of something like these words and holds no more. */
type Given = { page(): Promise<readonly Fact[]>; where(one: Entry): boolean; about: Record<string, string>; isKept: boolean; asker(): string | undefined; ended(words: string): Promise<Entry[]> }
export function ownTools(its: Its, { page, where, about, isKept, asker, ended }: Given): Tool[] {
  const { memory, nameOf } = its, prefix = 'memory'
  /** Words stay as they were said. What was kept of them and is not so any more is told beside them. */
  async function beside(found: readonly Entry[], words: string): Promise<ReadonlyMap<number, object>> {
    const later = laterOf(its, found, found.some(({ kind }) => kind === 'said') ? await ended(words || found[0]!.content) : []), next = new Map(memory.entries({ ids: [...later.values()].flatMap(({ validity }) => validity.supersededBy ?? []) }).map(({ id, content }) => [id, content]))
    return new Map([...later].map(([id, { content, validity: { end, endedReason, supersededBy } }]) => [id, { later: { noLongerSo: content, since: day(end), why: endedReason, now: next.get(supersededBy ?? -1) } }]))
  }
  const also = ' \'later\', beside something that was said, is what became of it since: what was kept of it and holds no longer, since when, why, and what took its place.'
  const unsettled = toolOf('memory_unsettled', 'Note something that is not settled yet, such as a promise, an answer that is waited for, or what is to be come back to. It comes up again by itself, on its day where it has one, until it is ended by its \'id\'. Returns that.',
    { matter: text('What is not settled, in one short sentence.'), from: text('The day before which there is nothing to ask, where there is one, such as 2026-03-06.') }, ['matter'], async (asked) => {
      const content = needed(asked, 'matter', 'what is not settled'), said = textIn(asked, 'from'), [, year, month, date] = /^(\d{4})-(\d\d)-(\d\d)/.exec(said ?? '')?.map(Number) ?? [], from = said === undefined ? undefined : new Date(year!, month! - 1, date), who = asker()
      if (from && (Number.isNaN(from.getTime()) || from.getDate() !== date)) throw new Mistake(`'from' is '${said}', and no day such as 2026-03-06`)
      const { item } = await memory.change(() => memory.book.open({ taskKey: memory.task, scope: SCOPE, content, metadata: { ...about, by: nameOf(SELF), ...(who && { from: who }) } }, { from }))
      return { id: Number(item.reference.id), open: content, from: from && dayOf(from) }
    })
  return [
    ...readingTools(its, { prefix, where, beside, also }), backTool(its, where), ...(isKept ? [unsettled] : []),
    endTool(its, {
      prefix, where, also: ' What was said in a conversation is not ended, and what stands on your page follows the page.',
      refuses: async (one) => (!isOf(one) ? 'It was said, and what was said stays' : (await page()).some(({ text }) => text === one.content) ? 'It stands on your page. Once MEMORY.md is put right, this follows' : undefined)
    })
  ]
}

/** `fits` throws where there is no room for something that is to be told every time. */
export function projectTools(its: Its, by: string, isKept: boolean, fits: (what: { text: string; replaces: number[] }) => void): Tool[] {
  const { memory } = its, { engine, task: taskKey } = memory, prefix = 'project', others = (description: string) => ({ type: 'array', description, items: { type: 'integer' } })
  const remember = toolOf('project_remember', 'Keep one thing for whoever works in this project, now or later. Returns its \'id\' and, in \'mayReplace\', entries that hold now and have words in common with it, each with its \'id\' and \'revision\'. What is named in \'supersedes\' gives way to it: that stays readable as history, and the reason is told with the new one.',
    {
      content: text('The fact, so that it is understood by itself.'), always: { type: 'boolean', description: 'True for what holds every time: it is told to everybody who works here. Otherwise it is found when it comes up.' },
      supersedes: { type: 'array', description: 'The entries it takes the place of, each as you read it.', items: { type: 'object', required: ['id'], properties: { id: number('Its \'id\'.'), revision: number('Its \'revision\'.') } } }, reason: text('Why it takes their place. It goes with \'supersedes\'.'),
      disputes: others('The \'id\' of each entry that this speaks against. Both hold, and it is told with them.'), amends: others('The \'id\' of each entry that this adds to or corrects in one point. Both hold, and it is told with them.')
    }, ['content'], async (asked) => {
      const always = asked.always === true, supersedes = listIn(asked, 'supersedes').map(record), replaces = supersedes.map((one) => numberIn(one, 'id') ?? -1), named = ['disputes', 'amends'].map((name) => listIn(asked, name).map((id) => numberIn({ id }, 'id') ?? -1)), isThere = (id: number) => { const one = memory.one(id); return !!one && memory.holds(one) }
      if (always) fits({ text: textIn(asked, 'content') ?? '', replaces })
      const content = needed(asked, 'content', 'what is to be kept'), why = replaces.length ? needed(asked, 'reason', 'why it takes the place of these') : undefined, missing = [...replaces, ...named.flat()].find((id) => !isThere(id))
      if (missing !== undefined) throw new Mistake(`there is no entry ${missing} here that holds`)
      // Whoever says it as well, it is one thing that is known.
      const [there] = memory.entries({ content, not: 'said' }, (one) => isOf(one) === 'fact' && memory.holds(one)), changed = supersedes.flatMap((one, at) => { const { id, revision } = memory.one(replaces[at]!)!, read = numberIn(one, 'revision'); return read !== undefined && read !== revision ? [{ id, revision }] : [] })
      const id = await memory.change(async () => {
        const id = there?.id ?? (await memory.write({ scope: SCOPE, content, by, ...(always && { grade: 'authoritative' }), ...(!changed.length && { replaces, why }) }))
        if (there && always) await memory.amend(there, {}, 'authoritative')
        if (there && !changed.length) for (const was of replaces) if (was !== id) await memory.end(was, why!, id)
        for (const [at, relation] of (['disputes', 'amends'] as const).entries()) for (const other of named[at]!) if (other !== id) await engine.relate(taskKey, memory.ref(id), memory.ref(other), relation)
        return id
      })
      const like = (await engine.findUpdates({ taskKey, scope: SCOPE, content }, MOST.usual)).flatMap(({ item }) => memory.entries({ ids: [Number(item.reference.id)] }, (one) => one.id !== id))
      return { id, ...(replaces.length > 0 && (changed.length ? { status: 'changed', message: 'An entry is not as you read it, so nothing gave way. What you wrote is kept and holds beside it.', revisions: changed } : { status: 'ended', message: 'What it took the place of is history now, and can still be read.' })), mayReplace: like.map((one) => ({ id: one.id, revision: one.revision, by: calledBy(its, one.by), day: dayOf(whenOf(one)), headline: one.headline })) }
    })
  return [...readingTools(its, { prefix }), ...(isKept ? [remember] : []), endTool(its, { prefix })]
}

/** A page of a project that keeps what it knows in its own documents. */
export type Paper = { path: string; text: string; at: Date }
/** Another project, and where what is known there is. */
export type Known = { name: string } & ({ owner: Owner } | { papers(): Promise<readonly Paper[]> })

/** So much is told of one project, and of all of them. */
const EACH = 4, WHOLE = 12
/** So long a piece of a document is told. */
const PIECE = 600

export const asksOthers = (among: () => readonly Known[], inTurn: <T>(owner: Owner, step: (its: Its) => Promise<T>) => Promise<T>): Tool =>
  toolOf('projects_ask', 'Ask what is known in the other projects here: how something is done, named or decided there. Each keeps its own. Returns what was found, each with the project it is known in, who said it and on which day, whether it still holds, and what it was before and why it was changed. Nothing found means that nobody has kept anything on it there.',
    { query: text('What to look for: a few words that the entry would hold.'), project: text('Only this project, by its name. Left out, all of them are asked.') }, ['query'], async (asked) => {
      const words = needed(asked, 'query', 'what to look for'), project = textIn(asked, 'project'), all = among(), unread: string[] = [], some = project ? all.filter(({ name }) => name.toLowerCase() === project.toLowerCase()) : all
      if (!some.length) return project ? { error: `there is no other project called ${project} that can be asked`, projects: all.map(({ name }) => name) } : { found: [], projects: [] }
      // One that cannot be read keeps nobody from the others.
      const found = (await Promise.all(some.map(async (one) => (await ('owner' in one ? inTurn(one.owner, (its) => inMemory(its, words)) : one.papers().then((papers) => inPapers(papers, words))).catch(() => { unread.push(one.name); return [] as Told })).map(({ score, told }) => ({ score, told: { project: one.name, ...told } })))))
        .flat().sort((one, other) => other.score - one.score).slice(0, WHOLE).map(({ told }) => told)
      return { found, asked: some.map(({ name }) => name), ...(unread.length > 0 && { couldNotBeRead: unread }) }
    })
type Told = { score: number; told: object }[]

async function inMemory(its: Its, words: string): Promise<Told> {
  const { memory } = its, found = await memory.recall(words, { limit: EACH, validity: 'history', where: (one) => isOf(one) !== undefined })
  return found.filter(({ score }) => score > 0).map((one) => ({ score: one.score - (one.validity.end ? 0.2 : 0), told: { says: one.content, by: its.sideOf(one.by), day: dayOf(whenOf(one)), ...holdsOf(memory, one) } }))
}
function holdsOf(memory: Memory, one: Entry): object {
  const { note, validity: { end, endedReason } } = one, [before] = memory.earlier(one)
  return { holds: !end, until: day(end), why: end ? endedReason : (before?.validity.endedReason ?? note), before: before?.content }
}

/** Documents are looked through as a memory is, by one that is there for as long as that takes. */
const inPapers = (papers: readonly Paper[], words: string): Promise<Told> => forNow(async (memory) => {
  await memory.change(async () => { for (const { path, text, at } of papers) for (const [nth, piece] of splitChunks(text, PIECE).entries()) if (piece.trim()) await memory.write({ scope: path, content: piece, at, source: path, occurrence: `${path}#${nth}` }) })
  return (await memory.recall(words, { limit: EACH })).filter(({ score }) => score > 0).map((one) => ({ score: one.score, told: { says: one.content.trim(), file: one.source, changed: day(one.at), holds: 'as it stands in that file today' } }))
})
