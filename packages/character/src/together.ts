// What somebody remembers and what was dreamt of it, looked through as one, as lyntai's forerunner has it (samples/Lyntai.Dreaming/README.md): its journal is handed what is to be looked through and builds one graph
// of that and of what was dreamt, in which they stand in one order. A wander brings what was dreamt ahead of the words it is of, and a lookup brings those words themselves. What is found is told as it stands in the
// memory, by the number it has there.
import { emptyRecall, refKey, sqliteStores, type Cancel, type Detail, type GraphNode, type GraphStore, type MemoryEngine, type MemoryItem, type MemoryRecall } from 'lyntai'
import { displayText, keyOf, type DreamChange, type DreamGraph, type DreamMessage, type DreamSnapshot } from 'lyntai/dreaming'
import { BRIEF, briefOf, whenOf, type Entry } from './entries.ts'
import { SELF, type Its } from './places.ts'

/** What was dreamt is no entry. It goes by this name and the key that lyntai has for its words. */
const DREAMT = 'dream'

/** What somebody went through has the project in its headline and not in its words, and is to be found by it. */
const textOf = ({ headline, content }: Pick<GraphNode, 'headline' | 'content'>): string => (headline.length > content.length ? headline : content)
/** One of them as a journal reads it, with whose it is. */
export const messageOf = ({ sideOf }: Pick<Its, 'sideOf'>, one: Entry): DreamMessage => { const by = sideOf(one.metadata.by); return { id: String(one.id), seq: one.id, kind: by === SELF ? 'the companion' : by, payload: textOf(one), createdAt: whenOf(one) } }
export const numberOf = ({ key }: { key: string }): number => Number(key.slice(key.indexOf('/') + 1))

/** What a search found. A lookup that meets what was dreamt has the first of the words it is of in its place, and beside the page up to two more. */
export type Page = MemoryRecall & { additions?: readonly MemoryItem[] }
/** Lyntai does not know what is left out here of what it finds, so it is asked for as many more. */
export async function enough<T extends { lost: number }>(limit: number, ask: (limit: number) => Promise<T>): Promise<T> {
  for (let asked = limit; ;) {
    const page = await ask(asked), wanted = Math.min(limit + page.lost, limit * 8)
    if (wanted <= asked) return page
    asked = wanted
  }
}

/** Lyntai writes one entry after the other into a graph, and over a year's worth that takes a while. Whoever else is at work in this process has their turn in between. */
function unhurried(store: GraphStore): GraphStore {
  let nth = 0
  return { ...store, async upsert(write, cancel) { if (++nth % 10 === 0) await new Promise((next) => setImmediate(next)); return store.upsert(write, cancel) } }
}

type Dreams = { /** All that was dreamt and stands. */ made: readonly DreamChange[]; /** What holds and was not handed to the journal. */ beside: readonly Entry[]; /** The number of the last entry there was then. */ last: number; /** Has it all be made anew. */ again(): void; /** What one of them says now, or nothing where it does not stand any more or the person has taken it back. */ says(key: string): Promise<string | undefined> }
/** Settles once all of it is in the graph. What is new is put into it from then on. It is made anew once something else was dreamt, or words are gone. Lyntai's own store for it is ten times as quick to fill, and
 *  goes only by how many of the words something has: in SQLite those that few have count for more, and what matters comes first. */
export async function together(its: Its, snapshot: DreamSnapshot, { made, beside, last, again, says }: Dreams, now: () => Date, cancel: Cancel): Promise<MemoryEngine> {
  const { engine, search, graph: store, task: taskKey } = its, { scope } = snapshot.selection, texts = new Map(made.map((one) => [keyOf(one), displayText(one)])), dreamt = new Set(made.map(({ text }) => text))
  const graph = await snapshot.build('both', unhurried(sqliteStores(':memory:', { now }).graph), cancel), put = async (one: Pick<GraphNode, 'id' | 'headline' | 'content'>) => void (await graph.index.remember({ taskKey, scope, content: textOf(one), metadata: { sources: JSON.stringify([`event/${one.id}`]) } }))
  for (const one of beside) await put(one)
  async function follow(): Promise<DreamGraph> {
    const come: GraphNode[] = []
    for (let one = store.preceding(engine.name, taskKey, { beforeId: Number.MAX_SAFE_INTEGER }); one && one.id > last; one = store.preceding(engine.name, taskKey, { beforeId: one.id })) come.unshift(one)
    last = come.at(-1)?.id ?? last
    for (const one of come) await put(one)
    // Lyntai lets what was dreamt make way for the same words of somebody, once it reads its journal.
    if (come.some((one) => dreamt.has(textOf(one)))) again()
    return graph
  }
  /** One after the other, so that nobody looks before what came is in it. */
  let going: Promise<unknown> = Promise.resolve()
  const whole = (): Promise<DreamGraph> => { const next = going.then(follow); going = next.catch(() => {}); return next }

  /** Something of the graph as the memory has it, or nothing where it does not hold any more. */
  async function tell({ metadata = {}, score, span, reach, ...item }: MemoryItem, detail: Detail = 'headline'): Promise<MemoryItem | undefined> {
    const { 'dream.key': key, sources = '[]' } = metadata, found = { ...(score !== undefined && { score }), ...(span && { span }), ...(reach && { reach }) }
    // The same words can have been said more than once.
    for (const id of key === undefined ? (JSON.parse(sources) as string[]).map((key) => numberOf({ key })).toReversed() : []) {
      const { items: [held] } = await engine.viewOf(taskKey).expand({ engine: engine.name, id: String(id) }, { hops: 0 }), { content = '', ...brief } = held?.item ?? {}
      if (held?.standing === 'current') return { ...held.item, ...brief, ...found, content: detail === 'full' || held.item.grade === 'authoritative' || /* The project that something was gone through in is in its headline alone. */ (detail === 'matching' && content.length <= BRIEF && held.item.metadata?.kind !== 'lived') ? content : undefined } as MemoryItem
    }
    const text = key === undefined ? undefined : await says(key)
    return text === undefined ? undefined : { ...item, ...found, headline: briefOf(text), reference: { engine: DREAMT, id: key! }, metadata: { ...metadata, kind: 'dream' }, ...(detail !== 'headline' && { content: text }) }
  }
  const tellAll = async (items: readonly MemoryItem[], detail?: Detail) => [...new Map((await Promise.all(items.map((one) => tell(one, detail)))).flatMap((one) => (one ? [[refKey(one.reference), one]] : []))).values()]

  return {
    name: engine.name, supported: engine.supported, remember: (write, cancel) => engine.remember(write, cancel),
    /** What is asked for by no words or in one place alone is asked of the memory itself, and so is how a thing was from its beginning. */
    async recall(query, cancel): Promise<Page> {
      if (!query.query?.trim() || query.scope !== undefined || (query.lens !== 'lookup' && query.lens !== 'wander')) return search.recall(query, cancel)
      const all = await whole(), { lost: _, ...page } = await enough(query.limit ?? 10, async (limit) => {
        const { original: { candidates: _, items: found, ...recall }, additions: more } = await all.recall({ ...query, limit }, {}, cancel), items = await tellAll(found, query.detail), isThere = new Set(items.map(({ reference }) => refKey(reference)))
        return { ...recall, items, additions: (await tellAll(more, query.detail)).filter(({ reference }) => !isThere.has(refKey(reference))), lost: found.length - items.length }
      })
      return page
    },
    /** What was dreamt opens with the words it is of. Any other entry opens as ever, with what it is tied to, and on a wander also with what was dreamt of it, two at the most. */
    async expand(expansion, cancel) {
      const { reference, lens, detail } = expansion, isDreamt = reference.engine === DREAMT, opened = isDreamt ? emptyRecall() : await search.expand(expansion, cancel), [first] = opened.items
      const text = isDreamt ? texts.get(reference.id) : lens === 'wander' && first ? textOf({ headline: first.headline, content: first.content ?? '' }) : undefined
      const all = text === undefined ? undefined : await whole(), held = text === undefined ? undefined : await all!.index.find(taskKey, scope, text)
      if (!held) return opened
      const { items: [itself, ...cited], additions, original: { ran } } = await all!.expand({ ...expansion, reference: held.reference }, cancel)
      const beside = (await tellAll([...(isDreamt ? cited : []), ...additions], detail)).map((one): MemoryItem => (one.reach ? { ...one, reach: { ...one.reach, origin: reference, from: reference } } : one))
      const items = [...(isDreamt && itself ? await tellAll([itself], 'full') : opened.items), ...beside]
      return { ran, items: [...new Map(items.toReversed().map((one) => [refKey(one.reference), one])).values()].toReversed() }
    }
  }
}
