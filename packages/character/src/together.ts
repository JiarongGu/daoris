// What somebody remembers and what was dreamt of it, looked through as one. Lyntai's forerunner has both in one graph for that (samples/Lyntai.Dreaming/DreamGraph.cs), so that they stand in one order: a wander
// brings what was dreamt ahead of the words it is of, and a lookup brings those words themselves. That graph is lyntai's. By itself it has nothing but what a night goes over, so here all that holds is put into
// it, and what is found there is told as it stands in the memory, by the number it has there.
import { burstDampened, emptyRecall, refKey, sqliteStores, type Detail, type GraphNode, type GraphStore, type MemoryEngine, type MemoryItem, type MemoryRecall } from 'lyntai'
import { displayText, dreamJournal, keyOf, type DreamChange, type DreamGraph, type DreamMessage } from 'lyntai/dreaming'
import { holdsAt, SAID, whenOf, type Entry } from './entries.ts'
import { SELF, type Its } from './places.ts'

/** What was dreamt is no entry. It goes by this name and the key that lyntai has for its words. */
const DREAMT = 'dream'
/** What fits into one passage is told whole, but for what somebody went through: the project it was in is in its headline alone. */
const PASSAGE = 400
/** So many go into a graph before whoever else is at work in this process gets their turn. */
const AT_ONCE = 200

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

type Put = { headline: string; content: string; metadata: Record<string, string> }
/** Lyntai writes one entry after the other into such a graph, and over some thousands that takes seconds. So all of these are imported as the first is written, each as it would stand there then: of many
 *  writes in a row lyntai has each count for less than the one before, by the same measure as here. `ids` are theirs, and none is written again as long as they are in it. */
function filled(store: GraphStore, entries: readonly Put[], ids: Map<string, number>): GraphStore {
  const aging = burstDampened(), next = (engine: string) => aging.advance({ taskKey: '', scope: '', content: '' }, engine)
  let usual: number | undefined
  return {
    ...store,
    async upsert(write, cancel) {
      const { engine, taskKey, scope, grade, provenanceRetrievability = 0, provenanceSalience = 0 } = write
      if (usual === undefined) {
        const whole = usual = write.initialStability
        let at = 0
        const ticks = entries.map(() => { const { position, encoding } = next(engine); return { at: (at += position), stability: whole * encoding } })
        let volume = entries.reduce((sum, { content }) => sum + content.length, 0)
        for (let from = 0; from < entries.length; from += AT_ONCE) {
          const some = entries.slice(from, from + AT_ONCE), made = await store.importNodes!(engine, taskKey, some.map(({ headline, content, metadata }, nth) => {
            volume -= content.length
            return { scope, headline, content, grade, createdAt: new Date(0), recallCount: 0, stability: ticks[from + nth]!.stability, difficulty: 5, signals: {}, provenanceRetrievability, provenanceSalience, metadata, subjects: [], age: at - ticks[from + nth]!.at, ages: { ordinal: entries.length - from - nth - 1, volume, elapsedDays: 0 } }
          }))
          for (const [nth, { id }] of made.entries()) ids.set(some[nth]!.content, id)
          await new Promise((next) => setImmediate(next))
        }
      }
      const there = ids.get(write.content), { position: advance, encoding } = there === undefined ? next(engine) : { position: 0, encoding: 0 }
      return there ?? store.upsert({ ...write, advance, initialStability: usual * encoding }, cancel)
    }
  }
}

type Dreams = {
  book: number
  /** All that was dreamt and stands. */
  made: readonly DreamChange[]
  /** The words that it goes back to. */
  cited: ReadonlySet<number>
  /** Whether it stands still, and the person has not taken it back. */
  isHeld(key: string): Promise<boolean>
}
/** A graph has the same words only once, with all who have them as its `sources`. What was dreamt and is noted in the very same words by now is told as that, by `noted`. */
async function graphOf({ curated, sideOf }: Its, entries: readonly Entry[], { book, made, cited }: Dreams, now: () => Date) {
  const dreamt = new Set(made.map(displayText)), noted = new Map<string, [id: number]>()
  const isNoted = (one: Pick<GraphNode, 'id' | 'headline' | 'content'>): boolean => { const text = textOf(one), isSame = dreamt.has(text); if (isSame) noted.set(text, [one.id]); return isSame }
  const there = entries.filter((one) => holdsAt(one, now()) && !isNoted(one)), same = [...Map.groupBy(there, textOf)].map(([content, all]): Put => ({ content, headline: all[0]!.headline, metadata: { sources: JSON.stringify(all.map(({ id }) => `event/${id}`)) } }))
  const words = there.filter(({ id }) => cited.has(id)).map((one) => messageOf({ sideOf }, one)), ids = new Map<string, number>(), last = entries.reduce((last, { id }) => Math.max(last, id), 0)
  const graph = await (await dreamJournal({ notes: curated, now, conversations: () => words }).read(book)).build('both', filled(sqliteStores(':memory:', { now }).graph, same, ids))
  // From here on words that are said again are the later ones. And of a year there are tens of thousands, which are kept no second time.
  ids.clear()
  same.length = 0
  return { graph, noted, isNoted, last }
}

/** Settles once all of it is in the graph. What is new is put into it from then on. It is made anew once something else was dreamt, or words are gone. */
export async function together(its: Its, entries: readonly Entry[], dreams: Dreams, now: () => Date): Promise<MemoryEngine> {
  const { engine, search, graph: store, task: taskKey } = its, texts = new Map(dreams.made.map((one) => [keyOf(one), displayText(one)])), { graph, noted, isNoted, ...begun } = await graphOf(its, entries, dreams, now)
  let last = begun.last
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
    for (const id of key === undefined ? (JSON.parse(sources) as string[]).map((key) => numberOf({ key })).toReversed() : (noted.get(text ?? '') ?? [])) {
      const { items: [held] } = await engine.viewOf(taskKey).expand({ engine: engine.name, id: String(id) }, { hops: 0 }), { content = '', ...brief } = held?.item ?? {}
      if (held?.standing === 'current') return { ...held.item, ...brief, ...found, content: detail === 'full' || held.item.grade === 'authoritative' || (detail === 'matching' && content.length <= PASSAGE && held.item.metadata?.kind !== 'lived') ? content : undefined } as MemoryItem
    }
    return key === undefined || text === undefined || !(await dreams.isHeld(key)) ? undefined : { ...item, ...found, reference: { engine: DREAMT, id: key }, metadata: { ...metadata, kind: 'dream' }, ...(detail !== 'headline' && { content: text }) }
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
