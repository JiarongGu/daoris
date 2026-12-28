// Nights. Lyntai dreams over the very words that were said, and its journal has what was approved of that, what was read and how to take the last night back. The words stay as they are.
// Here is only that a companion has one journal, that somebody outside of here asks the model, and what the person says of one thing that was dreamt. How that comes to a companion is in ./together.ts.
import { displayText, dreamJournal, keyOf, outputsOf, type DreamAsk, type DreamChange, type DreamMessage } from 'lyntai/dreaming'
import type { MemoryEngine } from 'lyntai'
import { all, dayOf, holdsAt, isOf, SAID, type Entry } from './entries.ts'
import type { Dreamt, Remembered } from './index.ts'
import { NIGHT, notesOf, type Its } from './places.ts'
import { messageOf, numberOf, together } from './together.ts'

/** Without `check` nobody holds it against the words it is made of. `by` is who goes over it. */
export type Given = { check: boolean; by: string }
export type Asked = { question: string; by: 'doer' | 'checker' }
export type Night = {
  /** What is asked next, once the last was answered, or nothing where all is. */
  next(reply?: string): Promise<Asked | undefined>
  /** Has all that came of it hold, and says how much that is and whether there is more to go over than there was room for. Rejects where nothing could be made of the answers. */
  keep(): Promise<{ made: number; hasMore: boolean }>
}
/** One the person took back by itself, and that was no guess. Of a guess the journal notes that it was wrong. Of anything else it lets go only with the whole night. */
type Over = Record<string, { at: number; why: string }>
const OVER = 'dreams/over'
/** Something that was dreamt as it stands in lyntai's journal. */
type Written = { Evidence: { Key: string }[] }
const isMade = ({ kind, feedback, callIndex }: DreamChange) => kind !== 'link' && feedback === undefined && callIndex !== undefined

/** Each has a journal of their own, also where two have the same name in one file, under another of lyntai's engines. */
const placeOf = ({ engine: { name } }: Its): string => (name === 'memory' ? SAID : `${SAID}/${name}`)

export function openDreams(now: () => Date) {
  /** What is dreamt over: all that was said, and what is kept or was gone through as long as it holds, each with whose it is. That they were at work somewhere, and no more, is nothing to dream of. */
  const [isOfNights, isBare] = [false, true].map((isBare) => (one: Entry) => holdsAt(one, now()) && !!one.metadata.worked === isBare) as [(one: Entry) => boolean, (one: Entry) => boolean]
  const wordsOf = (its: Its, entries: readonly Entry[] = all(its)): DreamMessage[] => entries.filter(isOfNights).map((one) => messageOf(its, one))
  const rowOf = (its: Its) => its.curated.list({ kind: 'dream.journal', taskKey: its.task, scope: placeOf(its) })[0], bookOf = (its: Its) => rowOf(its)?.id
  /** Lyntai puts away whole what was dreamt of something that is otherwise now or gone, and has the rest of what it was made of for the next night. All else stands. */
  const journalOf = (its: Its, words: readonly DreamMessage[], ask?: DreamAsk) => dreamJournal({ notes: its.curated, conversations: () => words, now, selectiveInvalidation: true, ...(ask && { ask }) })
  /** What holds of it now. Nothing is changed by that. */
  async function read(its: Its) {
    const book = bookOf(its)
    if (book === undefined) return undefined
    const entries = all(its), beside = entries.filter(isBare), last = entries.reduce((last, { id }) => Math.max(last, id), 0), journal = journalOf(its, wordsOf(its, entries)), snapshot = await journal.read(book)
    const { active, history } = snapshot, outputs = active ? outputsOf(active) : [], made = outputs.filter(isMade), stop = new AbortController(), cited = new Set(history.flatMap(({ changes, retained }) => [...changes, ...retained].flatMap(({ evidence }) => evidence.map(numberOf))))
    let looked: Promise<MemoryEngine> | undefined
    return { book, journal, snapshot, made, stop, /** What any of it is of and is noted. */ noted: entries.filter((one) => cited.has(one.id) && isOf(one) !== undefined && isOfNights(one)), /** What they remember together with that, once it is all in one graph. */ look: () => (looked ??= outputs.length ? together(its, snapshot, { made, beside, last, says: (key) => says(its, key), again: () => void changed(its) }, now, stop) : Promise.resolve(its.search)) }
  }
  type Read = Awaited<ReturnType<typeof read>>
  /** To read it takes a look at every word, so that is done once and again after a change. */
  const known = new Map<string, { reading: Promise<Read>; noted?: readonly Entry[] | undefined }>()
  /** Unlike what was said, what is noted is put otherwise and comes to its end, by many ways. */
  function isOther(its: Its, was: Entry): boolean {
    const node = its.graph.get(its.engine.name, was.id), is = node && { ...node, metadata: node.metadata ?? {}, of: was.of }
    return !is || !isOfNights(is) || JSON.stringify(messageOf(its, is)) !== JSON.stringify(messageOf(its, was))
  }
  function readOnce(its: Its): Promise<Read> {
    if (known.get(its.key)?.noted?.some((one) => isOther(its, one))) void changed(its)
    const was = known.get(its.key)
    if (was) return was.reading
    const there: { reading: Promise<Read>; noted?: readonly Entry[] | undefined } = { reading: read(its) }
    known.set(its.key, there)
    there.reading.then((read) => { there.noted = read?.noted }, () => { if (known.get(its.key) === there) known.delete(its.key) })
    return there.reading
  }
  /** One that stands and was not taken back, as it is told now: once the person said that a guess is right, it is marked as one no longer. A search asks this of each it finds, and `atHand` has looked by then
   *  whether anything is otherwise. */
  async function says(its: Its, key: string): Promise<string | undefined> {
    const there = await (known.get(its.key)?.reading ?? readOnce(its)), one = there?.made.find((one) => keyOf(one) === key)
    return !one || Object.hasOwn(notesOf(its).read<Over>(OVER) ?? {}, key) ? undefined : isGuess(one, there!) ? displayText(one) : one.text
  }
  /** What is at hand of each. To make it takes a while over some thousands of lines, so nobody waits for that: until the next is there it is the last, which tells nothing that does not stand any more. */
  const looks = new Map<string, MemoryEngine>()
  async function ready(its: Its): Promise<void> {
    const reading = readOnce(its), isLast = () => known.get(its.key)?.reading === reading
    const look = await (await reading)?.look().catch((error) => { if (!isLast()) return undefined; known.delete(its.key); throw error })
    // Something was changed meanwhile, and what is made of that is waited for.
    if (!isLast()) return ready(its)
    if (look) looks.set(its.key, look)
    else looks.delete(its.key)
  }
  /** Nothing goes on being made of how it was before. Where it comes to nothing it is tried again as somebody speaks. */
  const changed = (its: Its): Promise<void> => { known.get(its.key)?.reading.then((was) => was?.stop.abort()).catch(() => {}); known.delete(its.key); return ready(its).catch(() => {}) }
  /** What somebody remembers, together with what was dreamt of it where that is at hand. */
  function atHand(its: Its): MemoryEngine {
    if (known.has(its.key) && looks.has(its.key)) void readOnce(its)
    else ready(its).catch(() => {})
    return looks.get(its.key) ?? its.search
  }

  const isGuess = (one: DreamChange, { snapshot }: NonNullable<Read>) => !!one.intuitionAt && !snapshot.intuitions.some(({ claim, confirmedAt }) => confirmedAt && keyOf(claim) === keyOf(one))
  function remembered(one: DreamChange, at: Date, read: NonNullable<Read>, over: Over = {}): Remembered {
    const id = keyOf(one), end = over[id], since = one.originDate ?? at
    return { id, is: 'dream', text: one.text, date: dayOf(since), always: false, by: NIGHT, since, of: one.evidence.map(numberOf), why: end?.why ?? (one.reason || undefined), ...(isGuess(one, read) && { isGuess: true }), ...(end && { until: new Date(end.at) }) }
  }

  /** What the person said was guessed wrong, each with why. Lyntai has a verdict stand in a generation by itself, for which nobody was asked. What a later night finds wrong has the call it was found by. */
  const wrongIn = ({ snapshot: { history, intuitions } }: NonNullable<Read>) => history.flatMap(({ id, proposedAt, calls, changes }) => (calls.length ? [] : changes.flatMap(({ feedback, revises, text }) => { const claim = feedback === 'corrected' ? intuitions.findLast(({ claim }) => keyOf(claim) === revises)?.claim : undefined; return claim ? [{ id, claim, end: { at: proposedAt.getTime(), why: text } }] : [] })))
  const overIn = (its: Its, read: NonNullable<Read>): Over => ({ ...notesOf(its).read<Over>(OVER), ...Object.fromEntries(wrongIn(read).map(({ claim, end }) => [keyOf(claim), end])) })

  return {
    changed, ready, atHand,
    /** All that was dreamt and stands, and what of it the person has taken back. */
    async made(its: Its): Promise<Remembered[]> {
      const there = await readOnce(its), over = there && overIn(its, there)
      return there ? [...there.made.map((one) => remembered(one, there.snapshot.active!.proposedAt, there, over)), ...wrongIn(there).map(({ claim }) => remembered(claim, claim.intuitionAt!, there, over))] : []
    },
    /** The same for whoever goes on looking, each time as it is at hand then. */
    around: (its: Its): MemoryEngine => ({ name: its.search.name, supported: its.search.supported, remember: (write, cancel) => its.engine.remember(write, cancel), recall: (query, cancel) => atHand(its).recall(query, cancel), expand: (expansion, cancel) => atHand(its).expand!(expansion, cancel) }),
    /** The nights there were, the latest first. Only the last can be taken back. */
    async nights(its: Its): Promise<Dreamt[]> {
      const there = await readOnce(its), over = there && overIn(its, there), nights = there?.snapshot.history.filter(({ calls }) => calls.length) ?? [], last = nights.at(-1)
      return nights.toReversed().map((one) => ({
        id: one.id, at: one.proposedAt.getTime(), by: one.calls.find(({ model }) => model)?.model ?? NIGHT, ...(one === last && { isLast: true as const }), made: one.changes.filter(isMade).map((change) => remembered(change, one.proposedAt, there!, over)),
        links: one.changes.filter(({ kind }) => kind === 'link').map(({ text, evidence }) => ({ text, between: evidence.map(({ quote }) => quote) }))
      }))
    },
    /** These words are to be gone, and with them whatever was dreamt of them, in every night there was. Lyntai puts that away, and has it in its journal all the same, with those very words. The journal is in
     *  a form it shares with its forerunner, and knows by its revision whether somebody else wrote to it. What else went into any of it is for the next night. */
    forget(its: Its, ids: readonly number[]): void {
      const gone = new Set(ids.map((id) => `event/${id}`)), stands = ({ Evidence }: Written) => !Evidence.some(({ Key }) => gone.has(Key)), isLeft = (key: string) => !gone.has(key)
      for (let row = rowOf(its); row; row = rowOf(its)) {
        const state = JSON.parse(row.content) as { Revision: number; History: { Changes: Written[]; Retained: Written[]; Rebuilds: { Sources: string[] }[]; Deferred: string[] }[] }, went = state.History.flatMap(({ Changes, Retained }) => [...Changes, ...Retained]).filter((one) => !stands(one))
        if (!went.length) return
        const History = state.History.map((night, nth, { length }) => ({ ...night, Changes: night.Changes.filter(stands), Retained: night.Retained.filter(stands), Rebuilds: night.Rebuilds.filter(({ Sources }) => Sources.every(isLeft)), ...(nth === length - 1 && { Deferred: [...new Set([...night.Deferred, ...went.flatMap(({ Evidence }) => Evidence.map(({ Key }) => Key))])].filter(isLeft) }) }))
        if (its.curated.update(row.id, { content: JSON.stringify({ ...state, Revision: state.Revision + 1, History }) }, row.revision) === 'updated') return
      }
    },
    /** Takes the last night back, with whatever was said of its guesses since. */
    async undo(its: Its, night: string): Promise<boolean> {
      for (let isFound = false; ; isFound = true) {
        const there = await read(its), { headId, revision, history = [] } = there?.snapshot ?? {}
        if (!there || (!isFound && history.findLast(({ calls }) => calls.length)?.id !== night)) return false
        if (!history.some(({ id }) => id === night)) return void changed(its), true
        if (!(await there.journal.undo(there.book, headId!, revision!))) return false
      }
    },
    /** It was only a guess, and is right. */
    async confirm(its: Its, key: string): Promise<void> {
      const there = await read(its)
      if (!there || !(await there.journal.apply(there.snapshot.review(key, 'confirmed', 'the person says so')))) throw new Error('that does not stand any more')
      void changed(its)
    },
    /** This one alone is wrong. Of a guess lyntai takes that as a verdict, so that no later night goes by it or comes to the same words again. Without `why` it holds again, a guess only as long as nothing
     *  was dreamt or said of another since: the journal goes back no other way. */
    async end(its: Its, key: string, why?: string): Promise<boolean> {
      const there = await read(its)
      if (there && why !== undefined && there.made.some((one) => one.intuitionAt && keyOf(one) === key)) { const isDone = await there.journal.apply(there.snapshot.review(key, 'corrected', why)); void changed(its); return isDone }
      const wrong = there && wrongIn(there).findLast(({ claim }) => keyOf(claim) === key)
      if (wrong) { const isDone = why === undefined && wrong.id === there.snapshot.headId && (await there.journal.undo(there.book, wrong.id, there.snapshot.revision)); void changed(its); return isDone }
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
      const journal = journalOf(its, wordsOf(its), ask), book = bookOf(its) ?? (await journal.create({ taskKey: its.task, scope: placeOf(its), threadId: its.task }))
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
          // Nobody is there at night to wait for it, and in the morning it is at hand.
          await changed(its)
          return { made: changes.filter((one) => isMade(one) || one.kind === 'link').length, hasMore: deferred.length > 0 }
        }
      }
    }
  }
}
