// What an agent goes through a memory with by itself. The tools are lyntai's. Here is whose memory it is, what of an entry they show beside its words, who approves of an end, and how the
// other projects are asked, each of which keeps its own.
import { engineTools, engineWriteTools, extractTerms, graphMemory, memoryGraph, splitChunks, substringTerms, type Approver, type MemoryEngine, type MemoryItem, type Tool } from 'lyntai'
import { feelingTool, feelingWander } from 'lyntai/feelings'
import { openMatterTool } from 'lyntai/matters'
import { dayOf, isOf, KEPT, momentOf, SAID, saidAt } from './entries.ts'
import type { Fact } from './index.ts'
import { SELF, type Its, type Owner } from './places.ts'
import { enough, type Page } from './together.ts'

/** What is shown of an entry beside its words. */
const showMetadata = ['kind', 'by', 'from', 'told', 'at', 'moment.at', 'story', 'project', 'outcome', 'wanted', 'with', 'before', 'why']
/** So much is told of one thing from its beginning to its end. */
const BACK = 20

/** The same memory without what whoever reads it has before them already. Such entries take no places from others where nothing is learned of a search. What a lookup has beside its page comes after it. */
export function without(engine: MemoryEngine, isKnown: (item: MemoryItem) => boolean): MemoryEngine {
  return {
    name: engine.name, supported: engine.supported, remember: (write, cancel) => engine.remember(write, cancel),
    async expand(expansion, cancel) { const { items: [first, ...others], ...found } = await engine.expand!(expansion, cancel); return { ...found, items: first ? [first, ...others.filter((item) => !isKnown(item))] : [] } },
    async recall({ limit = 10, query, ...more }, cancel) {
      const find = (query: string | undefined, lost = 0) => enough(limit, async (limit) => {
        const { items: found, additions = [], ...recall }: Page = await engine.recall({ ...more, query, limit }, cancel), items = found.filter((item) => !isKnown(item))
        return { ...recall, items: [...items, ...additions.filter((item) => !isKnown(item))], lost: more.lens ? found.length - items.length : 0 }
      }, lost)
      const { lost, ...page } = await find(query)
      if (page.items.length || !lost) return page
      // Words of two characters, as most are in Chinese, lyntai looks for only where it finds nothing by longer ones. What somebody has just asked is remembered by now and has all the longer ones itself, so
      // that is asked for here once nothing but what is left out was found.
      const long = new Set(extractTerms(query)), short = substringTerms(query).filter((term) => !long.has(term)), { lost: _, ...others } = short.length ? await find(short.join(' '), lost) : { lost, ...page }
      return others
    }
  }
}

/** `about` is what goes with something that is noted, and without `isKept` nothing is. `asker` is who speaks to them just then, where that is not the person. */
type Given = { page(): Promise<readonly Fact[]>; /** What they remember together with what was dreamt of it. */ around(its: Its): MemoryEngine; isKnown(item: MemoryItem): boolean; about: Record<string, string>; isKept: boolean; asker(): string | undefined; now(): Date }
export function ownTools(its: Its, { page, around, isKnown, about, isKept, asker, now }: Given): Tool[] {
  const { engine, search, book, task: taskKey, nameOf } = its, place = () => { const from = asker(); return { taskKey, scope: KEPT, metadata: { ...about, by: nameOf(SELF), 'moment.at': momentOf(now()), ...(from && { from }) } } }
  /** The very words stay, and the page is changed where it is. */
  const approve: Approver = async ({ targets }) => {
    for (const { reference } of targets) {
      const { items: [one] } = await engine.viewOf(taskKey).expand(reference, { hops: 0 })
      if (one && isOf(one.item) === undefined) return { approved: false, reason: 'it was said, and what was said stays' }
      if (one && (await page()).some(({ text }) => text === one.item.content)) return { approved: false, reason: 'it stands on your page. Once MEMORY.md is put right, this follows' }
    }
    return { approved: true }
  }
  const [, end] = engineWriteTools(engine, { taskKey, scope: KEPT, prefix: 'memory', approvers: [approve], now })
  return [
    // To wander is to find where to begin and go on from there: what is found opens with what it is tied to.
    ...engineTools(without(around(its), isKnown), { taskKey, prefix: 'memory', recallLens: 'wander', expandLens: 'wander', lookupTool: true, showMetadata }), feelingTool(feelingWander(without(search, isKnown), { threadKey: 'talk' }), { name: 'memory_look_back', place: () => ({ taskKey, scope: SAID }), maxItems: BACK }),
    ...(isKept ? [openMatterTool(book, { name: 'memory_unsettled', place })] : []), end!
  ]
}

/** With which whoever is at work in a project reads what is known there, and adds to it and puts it right where that is kept. */
export function projectTools({ engine, search, task: taskKey }: Its, by: string, isKept: boolean, now: () => Date): Tool[] {
  const [remember, end] = engineWriteTools(engine, { taskKey, scope: KEPT, prefix: 'project', metadata: { by, at: now().toISOString() }, approvers: [async () => ({ approved: true })], now })
  return [...engineTools(search, { taskKey, prefix: 'project', lookupTool: true, showMetadata }), ...(isKept ? [remember!] : []), end!]
}

/** A page of a project that keeps what it knows in its own documents. */
export type Paper = { path: string; text: string; at: Date }
/** Another project, and where what is known there is. */
export type Known = { name: string } & ({ owner: Owner } | { papers(): Promise<readonly Paper[]> })
/** So much is told of one project, and so long a piece of a document. */
const EACH = 4, PIECE = 600

export const asksOthers = (among: () => readonly Known[], of: (owner: Owner) => Its): Tool => ({
  name: 'projects_ask', description: 'Ask what is known in the other projects here: how something is done, named or decided there. Each keeps its own. Returns what was found, each with the project it is known in, who said it and on which day, and whether it still holds. Nothing found means that nobody has kept anything on it there.',
  parameters: { type: 'object', required: ['query'], properties: { query: { type: 'string', description: 'What to look for: a few words that the entry would hold.' }, project: { type: 'string', description: 'Only this project, by its name. Left out, all of them are asked.' } } },
  async run(given) {
    const { query, project } = (typeof given === 'string' ? JSON.parse(given) : given) as { query?: string; project?: string }, all = among(), some = project ? all.filter(({ name }) => name.toLowerCase() === project.toLowerCase()) : all
    if (!query?.trim()) return JSON.stringify({ error: 'say in \'query\' what to look for' })
    if (!some.length) return JSON.stringify(project ? { error: `there is no other project called ${project} that can be asked`, projects: all.map(({ name }) => name) } : { found: [], projects: [] })
    // One that cannot be read keeps nobody from the others.
    const couldNotBeRead: string[] = [], found = await Promise.all(some.map(async (one) => { try { return (await ('owner' in one ? inMemory(of(one.owner), query) : inPapers(await one.papers(), query))).map((told) => ({ project: one.name, ...told })) } catch { couldNotBeRead.push(one.name); return [] } }))
    return JSON.stringify({ found: found.flat(), asked: some.map(({ name }) => name), ...(couldNotBeRead.length > 0 && { couldNotBeRead }) })
  }
})

async function inMemory({ search, task, sideOf }: Its, query: string): Promise<object[]> {
  const { items } = await search.viewOf(task).recall({ query, limit: EACH, detail: 'full', validity: 'history', lens: 'lookup' })
  return items.map(({ item: { content, metadata = {}, validity }, standing }) => { const at = saidAt(metadata); return { says: content, by: sideOf(metadata.by), day: at && dayOf(at), holds: standing === 'current', why: validity?.endedReason ?? metadata.why, before: metadata.before } })
}
/** Documents are looked through as a memory is, by one that is there for as long as that takes. */
async function inPapers(papers: readonly Paper[], query: string): Promise<object[]> {
  const engine = graphMemory('papers', memoryGraph(), {}, { linking: [] })
  for (const { path, text, at } of papers) for (const [nth, content] of splitChunks(text, PIECE).entries()) if (content.trim()) await engine.remember({ taskKey: 'papers', scope: path, content, occurrence: String(nth), metadata: { path, at: dayOf(at) } })
  return (await engine.recall({ taskKey: 'papers', query, limit: EACH, detail: 'full', lens: 'lookup' })).items.map(({ content, metadata = {} }) => ({ says: content!.trim(), file: metadata.path, changed: metadata.at, holds: 'as it stands in that file today' }))
}
