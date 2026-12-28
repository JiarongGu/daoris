// What an agent goes through a memory with by itself. The tools are lyntai's: to look something up, to come upon what has to do with it, to read one thing in full,
// to go back over how something was from its beginning to its end, to note what is not settled, and to say that something does not hold any more. Ours is only the
// one that asks other projects.
import { dayOf, inPieces, openMemory, whenOf, type Memory, type MemoryItem, type Tool, type Where } from 'lyntai'
import { matterTool, type Matters } from 'lyntai/matters'
import { retraceTool } from 'lyntai/retrace'
import { readingTools, writingTools } from 'lyntai/tools'
import { isOf, PERSON, record, SCOPE, SELF, type Fact, type Owner } from './index.ts'

type Its = { memory: Memory; book: Matters; taskKey: string; page(): Promise<readonly Fact[]>; where: Where }

export function ownTools({ memory, book, taskKey, page, where }: Its): Tool[] {
  const whose = { taskKey, scope: SCOPE, prefix: 'memory', where }
  const [, end] = writingTools(memory, {
    ...whose,
    async approve({ entries }) {
      const there = new Set((await page()).map(({ text }) => text))
      for (const one of entries) {
        if (isOf(one) === 'matter') continue
        if (!isOf(one)) return 'It was said, and what was said stays'
        if (there.has(one.content!)) return 'It stands on your page. Put it right in MEMORY.md, and this follows'
        if (one.by === PERSON) return 'The person wrote that themselves. Tell them what you think is wrong with it'
      }
      return true
    }
  })
  // Among all searches there are, the scope is only where something is written.
  const { scope: _, ...anywhere } = whose, reading = readingTools(memory, { ...anywhere, show: ['project', 'outcome', 'wanted', 'with'] }), back = retraceTool(memory, { taskKey, name: 'memory_look_back', where })
  return [
    ...reading,
    { ...back, description: `${back.description} This is how you know why you once decided or promised something, and what was said to it. Where nothing is found you have not kept it: say so, and make up nothing.` },
    matterTool(book, { taskKey, scope: SCOPE, name: 'memory_unsettled', stamp: { by: SELF }, where }),
    end!
  ].map((tool) => ({ ...tool, run: async (given) => (await tool.run(given)).replaceAll(`"by":"${SELF}"`, '"by":"you"').replaceAll(`${SELF}: `, 'you: ') }))
}

/** A page of a project that keeps what it knows in its own documents. */
export type Paper = { path: string; text: string; at: Date }
/** Another project, and where what is known there is. */
export type Known = { name: string } & ({ owner: Owner } | { papers: readonly Paper[] })

/** So much is told of one project, and of all of them. */
const EACH = 4, WHOLE = 12
/** So long a piece of a document is told. */
const PIECE = 600

export const asksOthers = (among: () => Promise<readonly Known[]>, of: (owner: Owner) => { memory: Memory; taskKey: string }): Tool => ({
  name: 'projects_ask',
  description: 'Ask what is known in the other projects here: how something is done, named or decided there. Each keeps its own, and none of it is known to you by itself. Do so before you settle how to do something that another project may have settled already, such as how '
    + 'quotes, dates, names or reports are written, or when the person speaks of another project. Each answer says of which project it is, who said it and on which day, whether it still holds, and what it was before and why it was changed. It holds there, and not here: judge '
    + 'whether it fits, say where you have it from when you go by it, and copy none of it over. Nothing found means that nobody has kept anything on it.',
  parameters: { type: 'object', required: ['query'], properties: { query: { type: 'string', description: 'What to look for: a few words that the entry would hold.' }, project: { type: 'string', description: 'Only this project, by its name. Left out, all of them are asked.' } } },
  async run(given) {
    const { query, project } = record(given), words = typeof query === 'string' ? query.trim() : '', wanted = typeof project === 'string' ? project.trim().toLowerCase() : ''
    if (!words) return JSON.stringify({ error: 'say in \'query\' what to look for' })
    const all = await among(), asked = wanted ? all.filter(({ name }) => name.toLowerCase() === wanted) : all
    if (!asked.length) return JSON.stringify(wanted ? { error: `there is no other project called ${project} that can be asked`, projects: all.map(({ name }) => name) } : { found: [], projects: [] })
    const found = (await Promise.all(asked.map(async (one) => (await ('owner' in one ? inMemory(of(one.owner), words) : inPapers(one.papers, words))).map((told) => ({ score: told.score, told: { project: one.name, ...told.told } })))))
      .flat().sort((one, other) => other.score - one.score).slice(0, WHOLE).map(({ told }) => told)
    return JSON.stringify({ found, asked: asked.map(({ name }) => name) })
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
