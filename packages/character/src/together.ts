// What somebody remembers and what was dreamt of it, looked through as one, as lyntai's forerunner has it (samples/Lyntai.Dreaming/README.md): its journal is handed what is to be looked through and builds one graph
// of that and of what was dreamt, in which they stand in one order. A wander brings what was dreamt ahead of the words it is of, and a lookup brings those words themselves. A night is handed only what was said: once
// something that a night went by is put otherwise, lyntai has that night and all after it hold no more, and what is noted is put otherwise all the time. Here all that holds is handed over, for no night to go by.
// What is found is told as it stands in the memory, by the number it has there.
import { emptyRecall, refKey, sqliteStores, type Cancel, type Detail, type GraphNode, type GraphStore, type MemoryEngine, type MemoryItem, type MemoryRecall } from 'lyntai'
import { displayText, dreamJournal, keyOf, type DreamChange, type DreamGraph, type DreamMessage } from 'lyntai/dreaming'
import { holdsAt, SAID, whenOf, type Entry } from './entries.ts'
import { SELF, type Its } from './places.ts'

/** What was dreamt is no entry. It goes by this name and the key that lyntai has for its words. */
const DREAMT = 'dream'
/** What fits into one passage is told whole, but for what somebody went through: the project it was in is in its headline alone. */
const PASSAGE = 400

/** What somebody went through has the project in its headline and not in its words, and is to be found by it. */
const textOf = ({ headline, content }: Pick<GraphNode, 'headline' | 'content'>): string => (headline.length > content.length ? headline : content)
/** One of them as a journal reads it, with whose it is. */
export const messageOf = ({ sideOf }: Pick<Its, 'sideOf'>, one: Entry): DreamMessage => { const by = sideOf(one.metadata.by); return { id: String(one.id), seq: one.id, kind: by === SELF ? 'the companion' : by, payload: textOf(one), createdAt: whenOf(one) } }
export const numberOf = ({ key }: { key: string }): number => Number(key.slice(key.indexOf('/') + 1))

/** What a search found. A lookup that meets what was dreamt has the first of the words it is of in its place, and beside the page up to two more. */
export type Page = MemoryRecall & { additions?: readonly MemoryItem[] }
/** Lyntai does not know what is left out here of what it finds, so it is asked for as many more. `lost` is how many that will be, where it is known. */
export async function enough<T extends { lost: number }>(limit: number, ask: (limit: number) => Promise<T>, lost = 0): Promise<T> {
  const most = limit * 8
  for (let asked = Math.min(limit + lost, most); ;) {
    const page = await ask(asked), wanted = Math.min(limit + page.lost, most)
    if (wanted <= asked) return page
    asked = wanted
  }
}

/** Lyntai writes one entry after the other into a graph, and over a year's worth that takes a while. Whoever else is at work in this process has their turn in between. */
function unhurried(store: GraphStore): GraphStore {
  let nth = 0
  return { ...store, async upsert(write, cancel) { if (++nth % 10 === 0) await new Promise((next) => setImmediate(next)); return store.upsert(write, cancel) } }
}

type Dreams = { book: number; /** All that was dreamt and stands. */ made: readonly DreamChange[]; /** Whether it stands still, and the person has not taken it back. */ isHeld(key: string): Promise<boolean> }
/** Settles once all of it is in the graph. What is new is put into it from then on. It is made anew once something else was dreamt, or words are gone. */
export async function together(its: Its, entries: readonly Entry[], { book, made, isHeld }: Dreams, now: () => Date, cancel: Cancel): Promise<MemoryEngine> {
  const { engine, search, graph: store, curated, task: taskKey } = its, texts = new Map(made.map((one) => [keyOf(one), displayText(one)]))
  /** What was dreamt and is noted in the very same words by now is told as that. Handed over as well, lyntai would have it stand for what was dreamt, and that night hold no more. */
  const keys = new Map(made.flatMap((one) => [[one.text, keyOf(one)], [displayText(one), keyOf(one)]])), noted = new Map<string, [id: number]>()
  const isNoted = (one: Pick<GraphNode, 'id' | 'headline' | 'content'>): boolean => { const key = keys.get(textOf(one)); if (key !== undefined) noted.set(key, [one.id]); return key !== undefined }
  let last = entries.reduce((last, { id }) => Math.max(last, id), 0)
  const read = (all: readonly DreamMessage[]) => dreamJournal({ notes: curated, now, conversations: () => all }).read(book, cancel)
  const graph = await (await read(entries.filter((one) => holdsAt(one, now()) && !isNoted(one)).map((one) => messageOf(its, one)))).build('both', unhurried(sqliteStores(':memory:', { now }).graph), cancel)
  async function follow(): Promise<DreamGraph> {
    const come: GraphNode[] = []
    for (let one = store.preceding(engine.name, taskKey, { beforeId: Number.MAX_SAFE_INTEGER }); one && one.id > last; one = store.preceding(engine.name, taskKey, { beforeId: one.id })) come.unshift(one)
    last = come.at(-1)?.id ?? last
    for (const one of come) if (!isNoted(one)) await graph.index.remember({ taskKey, scope: SAID, content: textOf(one), metadata: { sources: JSON.stringify([`event/${one.id}`]) } })
    return graph
  }
  /** One after the other, so that nobody looks before what came is in it. */
  let going: Promise<unknown> = Promise.resolve()
  const whole = (): Promise<DreamGraph> => { const next = going.then(follow); going = next.catch(() => {}); return next }

  /** Something of the graph as the memory has it, or nothing where it does not hold any more. */
  async function tell({ metadata = {}, score, span, reach, ...item }: MemoryItem, detail: Detail = 'headline'): Promise<MemoryItem | undefined> {
    const { 'dream.key': key, sources = '[]' } = metadata, text = texts.get(key ?? ''), found = { ...(score !== undefined && { score }), ...(span && { span }), ...(reach && { reach }) }
    // The same words can have been said more than once.
    for (const id of key === undefined ? (JSON.parse(sources) as string[]).map((key) => numberOf({ key })).toReversed() : (noted.get(key) ?? [])) {
      const { items: [held] } = await engine.viewOf(taskKey).expand({ engine: engine.name, id: String(id) }, { hops: 0 }), { content = '', ...brief } = held?.item ?? {}
      if (held?.standing === 'current') return { ...held.item, ...brief, ...found, content: detail === 'full' || held.item.grade === 'authoritative' || (detail === 'matching' && content.length <= PASSAGE && held.item.metadata?.kind !== 'lived') ? content : undefined } as MemoryItem
    }
    return key === undefined || text === undefined || !(await isHeld(key)) ? undefined : { ...item, ...found, reference: { engine: DREAMT, id: key }, metadata: { ...metadata, kind: 'dream' }, ...(detail !== 'headline' && { content: text }) }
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
      const all = text === undefined ? undefined : await whole(), held = text === undefined ? undefined : await all!.index.find(taskKey, SAID, text)
      if (!held) return opened
      const { items: [itself, ...cited], additions, original: { ran } } = await all!.expand({ ...expansion, reference: held.reference }, cancel)
      const beside = (await tellAll([...(isDreamt ? cited : []), ...additions], detail)).map((one): MemoryItem => (one.reach ? { ...one, reach: { ...one.reach, origin: reference, from: reference } } : one))
      const items = [...(isDreamt && itself ? await tellAll([itself], 'full') : opened.items), ...beside]
      return { ran, items: [...new Map(items.toReversed().map((one) => [refKey(one.reference), one])).values()].toReversed() }
    }
  }
}
