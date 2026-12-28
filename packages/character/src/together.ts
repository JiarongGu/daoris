// What somebody remembers and what was dreamt of it, looked through as one. Lyntai's forerunner has both in one graph for that (samples/Lyntai.Dreaming/DreamGraph.cs), so that they stand in one order: a wander
// brings what was dreamt ahead of the words it is of, and a lookup brings those words themselves. That graph is lyntai's. By itself it has nothing but what a night goes over, so here all that holds is put into
// it, and what is found there is told as it stands in the memory, by the number it has there.
import { emptyRecall, refKey, sqliteStores, type Detail, type GraphNode, type GraphStore, type MemoryEngine, type MemoryItem } from 'lyntai'
import { displayText, dreamJournal, keyOf, type DreamChange, type DreamGraph, type DreamMessage } from 'lyntai/dreaming'
import { all, holdsAt, SAID, whenOf, type Entry } from './entries.ts'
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

/** To put some thousands of entries into a graph takes seconds, and whoever else is at work in this process is not to wait for that. */
function unhurried(store: GraphStore): GraphStore {
  let nth = 0
  return { ...store, async upsert(write, cancel) { if (++nth % 50 === 0) await new Promise((next) => setImmediate(next)); return store.upsert(write, cancel) } }
}

type Dreams = { book: number; /** All that was dreamt and stands. */ made: readonly DreamChange[]; /** Whether the person has taken that one back by itself. */ isOver(key: string): boolean }
/** The graph is made once and has what is new put into it from then on. It is made anew once something else was dreamt, or words are gone. */
export function together({ engine, search, graph: store, curated, task: taskKey, sideOf }: Its, { book, made, isOver }: Dreams, now: () => Date): MemoryEngine {
  const texts = new Map(made.map((one) => [keyOf(one), displayText(one)])), dreamt = new Set(texts.values()), entries = all({ engine, graph: store, task: taskKey })
  /** What was dreamt and is noted in the very same words by now is told as that. A graph has the same words only once. */
  const noted = new Map<string, [id: number]>()
  const isNoted = (one: Pick<GraphNode, 'id' | 'headline' | 'content'>): boolean => { const text = textOf(one), isSame = dreamt.has(text); if (isSame) noted.set(text, [one.id]); return isSame }
  let last = Math.max(0, ...entries.map(({ id }) => id))
  const begun = dreamJournal({ notes: curated, now, conversations: () => entries.filter((one) => holdsAt(one, now()) && !isNoted(one)).map((one) => messageOf({ sideOf }, one)) }).read(book).then((snapshot) => snapshot.build('both', unhurried(sqliteStores(':memory:', { now }).graph)))
  async function follow(): Promise<DreamGraph> {
    const graph = await begun, come: GraphNode[] = []
    for (let one = store.preceding(engine.name, taskKey, { beforeId: Number.MAX_SAFE_INTEGER }); one && one.id > last; one = store.preceding(engine.name, taskKey, { beforeId: one.id })) come.unshift(one)
    last = come.at(-1)?.id ?? last
    for (const one of come) if (!isNoted(one)) await graph.index.remember({ taskKey, scope: SAID, content: textOf(one), metadata: { sources: JSON.stringify([`event/${one.id}`]) } })
    return graph
  }
  /** One after the other, so that nobody looks before what came is in it. */
  let going: Promise<unknown> = begun
  const whole = (): Promise<DreamGraph> => { const next = going.then(follow); going = next.catch(() => {}); return next }

  /** Something of the graph as the memory has it, or nothing where it does not hold any more. */
  async function tell({ metadata = {}, score, span, reach, ...item }: MemoryItem, detail: Detail = 'headline'): Promise<MemoryItem | undefined> {
    const { 'dream.key': key, sources = '[]' } = metadata, text = texts.get(key ?? ''), found = { ...(score !== undefined && { score }), ...(span && { span }), ...(reach && { reach }) }
    // The same words can have been said more than once.
    for (const id of key === undefined ? (JSON.parse(sources) as string[]).map((key) => numberOf({ key })).toReversed() : (noted.get(text ?? '') ?? [])) {
      const { items: [held] } = await engine.viewOf(taskKey).expand({ engine: engine.name, id: String(id) }, { hops: 0 }), { content = '', ...brief } = held?.item ?? {}
      if (held?.standing === 'current') return { ...held.item, ...brief, ...found, content: detail === 'full' || held.item.grade === 'authoritative' || (detail === 'matching' && content.length <= PASSAGE && held.item.metadata?.kind !== 'lived') ? content : undefined } as MemoryItem
    }
    return key === undefined || text === undefined || isOver(key) ? undefined : { ...item, ...found, reference: { engine: DREAMT, id: key }, metadata: { ...metadata, kind: 'dream' }, ...(detail !== 'headline' && { content: text }) }
  }
  const tellAll = async (items: readonly MemoryItem[], detail?: Detail) => [...new Map((await Promise.all(items.map((one) => tell(one, detail)))).flatMap((one) => (one ? [[refKey(one.reference), one]] : []))).values()]

  return {
    name: engine.name, supported: engine.supported, remember: (write, cancel) => engine.remember(write, cancel),
    /** What is asked for by no words or in one place alone is asked of the memory itself, and so is how a thing was from its beginning. */
    async recall(query, cancel) {
      if (!query.query?.trim() || query.scope !== undefined || (query.lens !== 'lookup' && query.lens !== 'wander')) return search.recall(query, cancel)
      const { candidates: _, items, ...found } = (await (await whole()).recall(query, {}, cancel)).original
      return { ...found, items: await tellAll(items, query.detail) }
    },
    /** What was dreamt opens with the words it is of. Any other entry opens as ever, with what it is tied to, and on a wander also with what was dreamt of it, two at the most. */
    async expand(expansion, cancel) {
      const { reference, lens, detail } = expansion, isDreamt = reference.engine === DREAMT, opened = isDreamt ? emptyRecall() : await search.expand(expansion, cancel), [first] = opened.items
      const text = isDreamt ? texts.get(reference.id) : lens === 'wander' && first ? textOf({ headline: first.headline, content: first.content ?? '' }) : undefined
      const graph = text === undefined ? undefined : await whole(), held = text === undefined ? undefined : await graph!.index.find(taskKey, SAID, text)
      if (!held) return opened
      const { items: [itself, ...cited], additions, original: { ran } } = await graph!.expand({ ...expansion, reference: held.reference }, cancel)
      // Those that stand beside one another in the graph are no additions there, though a night tied them as well.
      const tied = new Set(graph!.associationsOf(held.reference).map(({ to }) => refKey(to)))
      const beside = (await tellAll([...cited.filter((one) => isDreamt || tied.has(refKey(one.reference))), ...additions], detail)).map((one): MemoryItem => (one.reach ? { ...one, reach: { ...one.reach, origin: reference, from: reference } } : one))
      const all = [...(isDreamt && itself ? await tellAll([itself], 'full') : opened.items), ...beside]
      return { ran, items: [...new Map(all.toReversed().map((one) => [refKey(one.reference), one])).values()].toReversed() }
    }
  }
}
