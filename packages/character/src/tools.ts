// What an agent goes through a memory with by itself. The tools are lyntai's: to look something up, to come upon what has to do with it, to read one thing in full,
// to go back over how something was from its beginning to its end, to note what is not settled, and to say that something does not hold any more. Ours is only what
// became since of words that are found, the one that notes how something was for them, and the one that asks other projects.
import { dayOf, inPieces, openMemory, whenOf, type Memory, type MemoryItem, type Tool, type Where } from 'lyntai'
import { feelings } from 'lyntai/feelings'
import { matterTool } from 'lyntai/matters'
import { retraceTool } from 'lyntai/retrace'
import { readingTools, writingTools } from 'lyntai/tools'
import { isOf, record, SCOPE, type Fact } from './index.ts'
import { PERSON, SELF, type Its, type Owner } from './places.ts'
import { laterOf, otherIn } from './said.ts'

/** `about` is what goes with something that is noted, and without `isKept` nothing is. `talk` is the conversation they are in, and `asker` who speaks there just then, where that is not the person. `ended` finds what was kept of something like these words and holds no more. */
type Given = { page(): Promise<readonly Fact[]>; where: Where; about: Record<string, string>; talk: string | undefined; isKept: boolean; asker(): string | undefined; ended(words: string): Promise<MemoryItem[]> }

export function ownTools(its: Its, { page, where, about, talk, isKept, asker, ended }: Given): Tool[] {
  const { memory, book, taskKey, sideOf, nameOf } = its
  const whose = { taskKey, scope: SCOPE, prefix: 'memory', where }
  const [, end] = writingTools(memory, {
    ...whose,
    async approve({ entries }) {
      const there = new Set((await page()).map(({ text }) => text)), who = asker()
      for (const one of entries) {
        if (who && !otherIn(its, one)) return `${who} says so, and not the person. What is the person's holds until they say otherwise themselves: ask them`
        if (isOf(one) === 'matter') continue
        if (!isOf(one)) return 'It was said, and what was said stays'
        if (there.has(one.content!)) return 'It stands on your page. Put it right in MEMORY.md, and this follows'
        if (sideOf(one.by) === PERSON) return 'The person wrote that themselves. Tell them what you think is wrong with it'
      }
      return true
    }
  })
  // Among all searches there are, the scope is only where something is written.
  const { scope: _, ...anywhere } = whose, reading = readingTools(memory, { ...anywhere, show: ['project', 'outcome', 'wanted', 'with', 'from', 'told'] }), back = retraceTool(memory, { taskKey, name: 'memory_look_back', where })
  /** Words stay as they were said. What was kept of them and is not so any more is told beside them. */
  const withLater = (tool: Tool): Tool => ({
    ...tool, description: `${tool.description} 'later', beside something that was said, is what became of that since: what was kept of it holds no longer, with the reason and what took its place. Go by that, and not by the old words.`,
    async run(given) {
      const { items, ...told } = JSON.parse(await tool.run(given)) as { items?: { id: number }[] }, { query, about } = record(given)
      if (!items?.length) return JSON.stringify({ items, ...told })
      const found = await memory.entries({ taskKey, ids: items.map(({ id }) => id) }), words = [query, about].find((one) => typeof one === 'string') as string | undefined, later = await laterOf(its, found, found.some(({ kind }) => kind === 'said') ? await ended(words ?? found[0]!.content ?? '') : [])
      const next = new Map((later.size ? await memory.entries({ taskKey, ids: [...later.values()].flatMap(({ validity }) => validity?.supersededBy ?? []), where }) : []).map((one) => [one.id, one.content]))
      return JSON.stringify({ ...told, items: items.map((one) => { const over = later.get(one.id); return over ? { ...one, later: { noLongerSo: over.content, since: day(over.validity?.end), why: over.validity?.endedReason, now: next.get(over.validity?.supersededBy ?? -1) } } : one }) })
    }
  })
  const unsettled = (from?: string) => { const metadata = { ...about, ...(from && { from }) }; return matterTool(book, { taskKey, scope: SCOPE, name: 'memory_unsettled', stamp: { by: nameOf(SELF), ...(Object.keys(metadata).length > 0 && { metadata }) }, where }) }
  /** It goes with what brought it about, and comes up beside that. */
  const feeling: Tool = {
    name: 'memory_feeling',
    description: 'Note how something was for you, right when it is: a mistake that weighs on you, something that came out well, a choice you are uneasy about. Only your own, in the words you would say it in, never what you think the other one feels, and never to please. '
      + 'It is told to you again beside what it was about, so that you know it when that comes round. Where a thing was nothing to you there is nothing to note.',
    parameters: { type: 'object', required: ['felt'], properties: { felt: { type: 'string', description: 'One short sentence of your own, in the language you speak there, such as “日期又写错了，我心里过意不去”.' }, about: { type: 'integer', description: 'The \'id\' of what it is about, where that is something you looked up. Left out, it is what was last said to you here.' } } },
    async run(given) {
      const { felt, about: id } = record(given), content = typeof felt === 'string' ? felt.trim() : ''
      if (!content) return JSON.stringify({ error: 'say in \'felt\' how it was for you' })
      const [one] = id !== undefined ? await memory.entries({ taskKey, ids: [Number(id)], where }) : talk === undefined ? [] : (await memory.entries({ taskKey, kind: 'said', metadata: { talk } })).filter((one) => sideOf(one.by) !== SELF).slice(-1)
      if (!one) return JSON.stringify({ error: 'nothing is there that it could be about: give the \'id\' of one that you were told of' })
      const { id: own } = await feelings(memory).keep({ taskKey, scope: 'lived', content, by: nameOf(SELF), from: [one.id], metadata: about, ...(one.story && { story: one.story }) })
      return JSON.stringify({ id: own, felt: content, about: one.headline })
    }
  }
  return [
    ...reading.map(withLater),
    { ...back, description: `${back.description} This is how you know why you once decided or promised something, and what was said to it. Where nothing is found you have not kept it: say so, and make up nothing.` },
    ...(isKept ? [{ ...unsettled(), run: async (given: unknown) => unsettled(asker()).run(given) }, feeling] : []),
    end!
  ].map((tool) => ({ ...tool, run: async (given) => ([[SELF, 'you'], [PERSON, PERSON]] as const).reduce((told, [side, called]) => told.replaceAll(`"by":${JSON.stringify(nameOf(side))}`, `"by":"${called}"`).replaceAll(`${nameOf(side)}: `, `${called}: `), await tool.run(given)) }))
}

/** A page of a project that keeps what it knows in its own documents. */
export type Paper = { path: string; text: string; at: Date }
/** Another project, and where what is known there is. */
export type Known = { name: string } & ({ owner: Owner } | { papers(): Promise<readonly Paper[]> })

/** So much is told of one project, and of all of them. */
const EACH = 4, WHOLE = 12
/** So long a piece of a document is told. */
const PIECE = 600

export const asksOthers = (among: () => readonly Known[], of: (owner: Owner) => { memory: Memory; taskKey: string }): Tool => ({
  name: 'projects_ask',
  description: 'Ask what is known in the other projects here: how something is done, named or decided there. Each keeps its own, and none of it is known to you by itself. Do so before you settle how to do something that another project may have settled already, such as how '
    + 'quotes, dates, names or reports are written, or when the person speaks of another project. Each answer says of which project it is, who said it and on which day, whether it still holds, and what it was before and why it was changed. It holds there, and not here: judge '
    + 'whether it fits, say where you have it from when you go by it, and copy none of it over. Nothing found means that nobody has kept anything on it.',
  parameters: { type: 'object', required: ['query'], properties: { query: { type: 'string', description: 'What to look for: a few words that the entry would hold.' }, project: { type: 'string', description: 'Only this project, by its name. Left out, all of them are asked.' } } },
  async run(given) {
    const { query, project } = record(given), words = typeof query === 'string' ? query.trim() : '', wanted = typeof project === 'string' ? project.trim().toLowerCase() : ''
    if (!words) return JSON.stringify({ error: 'say in \'query\' what to look for' })
    const all = among(), unread: string[] = [], asked = wanted ? all.filter(({ name }) => name.toLowerCase() === wanted) : all
    if (!asked.length) return JSON.stringify(wanted ? { error: `there is no other project called ${project} that can be asked`, projects: all.map(({ name }) => name) } : { found: [], projects: [] })
    // One that cannot be read keeps nobody from the others.
    const found = (await Promise.all(asked.map(async (one) => (await ('owner' in one ? inMemory(of(one.owner), words) : one.papers().then((papers) => inPapers(papers, words))).catch(() => { unread.push(one.name); return [] as Told })).map((told) => ({ score: told.score, told: { project: one.name, ...told.told } })))))
      .flat().sort((one, other) => other.score - one.score).slice(0, WHOLE).map(({ told }) => told)
    return JSON.stringify({ found, asked: asked.map(({ name }) => name), ...(unread.length > 0 && { couldNotBeRead: unread }) })
  }
})
type Told = { score: number; told: object }[]
const day = (date: Date | undefined) => date && dayOf(date)

async function inMemory({ memory, taskKey }: { memory: Memory; taskKey: string }, query: string): Promise<Told> {
  const { items } = await memory.recall({ taskKey, query, lens: 'lookup', detail: 'full', validity: 'history', limit: EACH })
  return items.filter(({ score = 0 }) => score > 0).map((one) => ({ score: (one.score ?? 0) - (one.validity?.end ? 0.2 : 0), told: { says: one.content, by: one.by, day: dayOf(whenOf(one)), ...holds(one) } }))
}
const holds = ({ validity, note, earlier: [before] = [] }: MemoryItem): object => ({ holds: !validity?.end, until: day(validity?.end), why: validity?.end ? validity.endedReason : (before?.reason ?? note), before: before?.content })

/** Documents are looked through as a memory is, by one that is there for as long as that takes. */
async function inPapers(papers: readonly Paper[], query: string): Promise<Told> {
  const memory = openMemory(':memory:')
  try {
    await memory.change((change) => { for (const { path, text, at } of papers) for (const [nth, piece] of inPieces(text, PIECE).entries()) if (piece.trim()) change.remember({ taskKey: 'papers', scope: path, content: piece, at, source: path, occurrence: `${path}#${nth}` }) })
    const { items } = await memory.recall({ taskKey: 'papers', query, lens: 'lookup', detail: 'full', limit: EACH })
    return items.filter(({ score = 0 }) => score > 0).map((one) => ({ score: one.score ?? 0, told: { says: one.content!.trim(), file: one.source, changed: day(one.at), holds: 'as it stands in that file today' } }))
  } finally {
    memory.close()
  }
}
