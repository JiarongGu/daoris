// Nights. Lyntai dreams over the very words that were said, and its journal has what was approved of that, what was read and how to take the last night back. The words stay as they are.
// Here is only that a companion has one journal, that somebody outside of here asks the model, and how what was dreamt comes to them: beside all else that they remember.
import { dreamJournal, keyOf, outputsOf, type DreamAsk, type DreamChange, type DreamMessage } from 'lyntai/dreaming'
import type { MemoryItem } from 'lyntai'
import { all, dayOf, isOf, SAID, whenOf } from './entries.ts'
import type { Before } from './earlier.ts'
import type { Remembered } from './index.ts'
import { NIGHT, notesOf, SELF, type Its } from './places.ts'

/** Without `check` nobody holds it against the words it is made of. `by` is who goes over it. */
export type Given = { check: boolean; by: string }
export type Asked = { question: string; by: 'doer' | 'checker' }
export type Night = {
  /** What is asked next, once the last was answered, or nothing where all is. */
  next(reply?: string): Promise<Asked | undefined>
  /** Has all that came of it hold, and says how much that is and whether there is more to go over than there was room for. Rejects where nothing could be made of the answers. */
  keep(): Promise<{ made: number; hasMore: boolean }>
}
/** One the person took back by itself. The journal lets go of none but with its whole night. */
type Over = Record<string, { at: number; why: string }>
const OVER = 'dreams/over'
const numberOf = ({ key }: { key: string }) => Number(key.slice(key.indexOf('/') + 1))
const isMade = ({ kind, feedback, callIndex }: DreamChange) => kind !== 'link' && feedback === undefined && callIndex !== undefined

export function openDreams(now: () => Date) {
  const wordsOf = (its: Its): DreamMessage[] => all(its).filter((one) => isOf(one) === undefined).map((one) => { const by = its.sideOf(one.metadata.by); return { id: String(one.id), seq: one.id, kind: by === SELF ? 'the companion' : by, payload: one.content, createdAt: whenOf(one) } })
  const bookOf = ({ curated, task: taskKey }: Its) => curated.list({ kind: 'dream.journal', taskKey, scope: SAID })[0]?.id
  /** What holds of it now. Where words are gone that a night was made of, lyntai has that night hold no more, and those that were built on it, so they are taken back. */
  async function read(its: Its) {
    const book = bookOf(its)
    if (book === undefined) return undefined
    const journal = dreamJournal({ notes: its.curated, conversations: () => wordsOf(its), now })
    let snapshot = await journal.read(book)
    // Where none of the nights before it holds either there is nothing to go back to.
    if (snapshot.stale) { if (!(await journal.undo(book, snapshot.headId!, snapshot.revision))) await journal.clear(book, snapshot.revision); snapshot = await journal.read(book) }
    let graph: ReturnType<typeof snapshot.build> | undefined
    return { book, journal, snapshot, look: () => (graph ??= snapshot.build('refinements')) }
  }
  type Read = Awaited<ReturnType<typeof read>>
  /** To read it takes a look at every word, so that is done once and again after a change. */
  const known = new Map<string, Promise<Read>>()
  const readOnce = (its: Its): Promise<Read> => { const there = known.get(its.key) ?? read(its); known.set(its.key, there); there.catch(() => known.delete(its.key)); return there }
  const changed = ({ key }: Its) => void known.delete(key)

  const isGuess = (one: DreamChange, { snapshot }: NonNullable<Read>) => !!one.intuitionAt && !snapshot.intuitions.some(({ claim, confirmedAt }) => confirmedAt && keyOf(claim) === keyOf(one))
  function remembered(one: DreamChange, at: Date, read: NonNullable<Read>, over: Over = {}): Remembered {
    const id = keyOf(one), end = over[id], since = one.originDate ?? at
    return { id, is: 'dream', text: one.text, date: dayOf(since), always: false, by: NIGHT, since, of: one.evidence.map(numberOf), why: end?.why ?? (one.reason || undefined), ...(isGuess(one, read) && { isGuess: true }), ...(end && { until: new Date(end.at) }) }
  }

  return {
    changed,
    /** All that was dreamt and stands. */
    async made(its: Its): Promise<Remembered[]> {
      const there = await readOnce(its), active = there?.snapshot.active, over = notesOf(its).read<Over>(OVER)
      return active ? outputsOf(active).filter(isMade).map((one) => remembered(one, active.proposedAt, there, over)) : []
    },
    /** What was dreamt that has to do with these words, the best first. */
    async recall(its: Its, query: string, limit: number): Promise<MemoryItem[]> {
      const there = await readOnce(its), over = notesOf(its).read<Over>(OVER) ?? {}
      if (!there?.snapshot.active || !outputsOf(there.snapshot.active).some(isMade)) return []
      const { items } = await (await there.look()).index.recall({ taskKey: its.task, query, limit, lens: 'lookup', detail: 'full' })
      return items.filter(({ metadata: { 'dream.key': key } = {} }) => key !== undefined && !over[key])
    },
    /** The nights there were, the latest first. Only the last can be taken back. */
    async nights(its: Its) {
      const there = await readOnce(its), { history = [] } = there?.snapshot ?? {}, last = history.findLast(({ calls }) => calls.length), before = all(its).filter((one) => isOf(one) === 'dream')
      const own = history.filter(({ calls }) => calls.length).map((one) => ({
        id: one.id as string | number, at: one.proposedAt.getTime(), by: one.calls.find(({ model }) => model)?.model ?? NIGHT, ...(one === last && { isLast: true as const }), made: one.changes.filter(isMade).map((change) => remembered(change, one.proposedAt, there!)),
        links: one.changes.filter(({ kind }) => kind === 'link').map(({ text, evidence }) => ({ text, between: evidence.map(({ quote }) => quote) }))
      }))
      return { own: own.toReversed(), before: [...notesOf(its).all<Before>('night/')].map(([id, night]) => ({ id: Number(id), ...night, entries: before.filter(({ metadata }) => metadata['dream.id'] === id) })).sort((one, other) => other.id - one.id) }
    },
    /** Takes the last night back, with whatever was said of its guesses since. */
    async undo(its: Its, night: string): Promise<boolean> {
      for (let isFound = false; ; isFound = true) {
        const there = await read(its), { headId, revision, history = [] } = there?.snapshot ?? {}
        if (!there || (!isFound && history.findLast(({ calls }) => calls.length)?.id !== night)) return false
        if (!history.some(({ id }) => id === night)) return changed(its), true
        if (!(await there.journal.undo(there.book, headId!, revision!))) return false
      }
    },
    /** It was only a guess, and is right. */
    async confirm(its: Its, key: string): Promise<void> {
      const there = await read(its)
      if (!there || !(await there.journal.apply(there.snapshot.review(key, 'confirmed', 'the person says so')))) throw new Error('that does not stand any more')
      changed(its)
    },
    /** This one alone is wrong. Without `why` it holds again. */
    async end(its: Its, key: string, why?: string): Promise<boolean> {
      const notes = notesOf(its), { [key]: was, ...others } = notes.read<Over>(OVER) ?? {}
      if (!!was === (why !== undefined)) return false
      notes.write(OVER, why === undefined ? others : { ...others, [key]: { at: now().getTime(), why } })
      return true
    },

    /** Begins to dream over what is new since the last night. Nothing is changed by it until it is kept. */
    async open(its: Its, { check, by }: Given): Promise<Night> {
      let asked = Promise.withResolvers<Asked | undefined>(), answer = (_: string) => {}
      /** Whoever is asked can put other words around the answer. */
      const ask: DreamAsk = async ({ system, user, schema = '' }) => {
        const reply = await new Promise<string>((give) => { answer = give; asked.resolve({ question: `${system}\n\nAnswer with JSON of this schema and nothing else: ${schema}\n\n${user}`, by: schema.includes('"changes"') ? 'doer' : 'checker' }) })
        return { text: /\{[^]*\}/.exec(reply)?.[0] ?? reply, model: by }
      }
      // What is said while it lasts is for the next one.
      await read(its)
      const words = wordsOf(its), journal = dreamJournal({ notes: its.curated, conversations: () => words, ask, now }), book = bookOf(its) ?? (await journal.create({ taskKey: its.task, scope: SAID, threadId: its.task }))
      const dreamt = journal.dream(book, { preset: 'incremental', check: check ? 'soft' : false })
      dreamt.catch(() => {})
      return {
        async next(reply) {
          if (reply !== undefined) { const give = answer; asked = Promise.withResolvers(); give(reply) }
          return Promise.race([asked.promise, dreamt.then(() => undefined)])
        },
        async keep() {
          const plan = await dreamt, { calls, changes, deferred } = plan.after
          if (!calls.length) return { made: 0, hasMore: false }
          if (!calls.some(({ status }) => status === 'readable')) throw new Error(`nothing could be made of what was answered: ${calls[0]!.issue}`)
          if (!(await journal.apply(plan)) && !(await journal.keepProgress(plan))) throw new Error('what they remember was changed meanwhile, and this night was for how it was before')
          changed(its)
          return { made: changes.filter((one) => isMade(one) || one.kind === 'link').length, hasMore: deferred.length > 0 }
        }
      }
    }
  }
}
