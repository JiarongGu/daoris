// What a companion remembers, for as long as they are there, and what is known in a project by everybody who works in it. The two are kept apart: whoever never worked in a project has nothing
// of it. It is kept and found as lyntai does it. Here is what lyntai cannot know: which page a companion has with them, which conversation some words stood in, and whose memory is where.
//
// It knows nothing of Orca, nor of any maker's agent. Who asks here is apps/host/src/companions.ts and projects.ts.
import { flatten, refKey, renderMemory, type MemoryItem, type MemoryRef, type Tool } from 'lyntai'
import { renderMatters, type OpenMatter } from 'lyntai/matters'
import { randomUUID } from 'node:crypto'
import { all, BRIEF, briefOf, briefWith, dayOf, holdsAt, isOf, KEPT, LIVED, momentOf, occurrenceIn, occurrenceOf, opensOf, SAID, saidAt, untilOf, whenOf, type Entry, type Is } from './entries.ts'
import { openDreams, type Given } from './night.ts'
import { namesIn, notesOf, openPlaces, PERSON, SELF, type Its, type Owner, type Place } from './places.ts'
import { asksOthers, ownTools, projectTools, without, type Known } from './tools.ts'

export type { Tool }
export type { Is } from './entries.ts'
export type { Asked, Given, Night } from './night.ts'
export { keepBefore, NIGHT, PERSON, SELF } from './places.ts'
export type { Named, Owner, Place } from './places.ts'
export type { Known, Paper } from './tools.ts'
/** What was dreamt goes by its words, and all else by the number it has. */
export type Id = number | string
/** One thing remembered, in one sentence. `date` is when it was said, as `YYYY-MM-DD`, and `from` who said it, where that was not the person themself. */
export type Fact = { text: string; date?: string | null | undefined; from?: string | null | undefined }
/** Something remembered, with all that is known of it. `always` is told every time, and not only when it comes up. `why` is why it was kept, or holds no
 *  longer, where that was said. */
export type Remembered = {
  id: Id; is: Is; text: string; date: string; always: boolean; by: string; from?: string | undefined; since: Date; until?: Date | undefined; replacedBy?: number | undefined; why?: string | undefined
  /** What it was made of or came from, by number. Of what was said, `lines` has the words. */
  of: number[]
  /** Only a guess, that nothing says in full. */
  isGuess?: true | undefined
  /** From when on it is to be brought up, and when it last was. */
  opens?: Date | undefined
  raised?: Date | undefined
  /** Of what they went through: in which project, and how it came out. `isBare` where that is all, and nothing more was to be kept. */
  about?: Readonly<Record<string, string>> | undefined
  isBare?: true | undefined
}
/** The project something came up at work in, by the name the person knows it by and the one its folder is kept under. */
export type Work = { project?: string | undefined; folder?: string | undefined }
/** One thing that was said, by the person, by the companion or by somebody of that name. `told` is whom a companion said it to, where that was not the person. */
export type Line = { id: string; at: Date; by: 'person' | 'self' | { name: string }; text: string; to?: string | undefined; told?: string | undefined }
/** `story` is the name it goes under here since something of it was first heard, and `title` the one it has now. */
export type Talk = Work & { id: string; title?: string | undefined; story?: string | undefined; lines: readonly Line[] }
/** A piece of work that is over: what it was, what was wanted of it, how it came out and what they said to that. */
export type Lived = Work & { id: string; at: Date; text: string; talk?: string | undefined; title?: string | undefined; outcome?: string | undefined; wanted?: string | undefined; with?: string | undefined }
/** What something came of: words that were said, with the conversation they stand in and the row there, or what was kept. */
export type Source = { id: number; isSaid: boolean; text: string; by: string; at: Date; talk?: string; line?: string; title?: string | undefined }
/** A night: whose agent it was, what it made and which two it tied and why. Only the last can be taken back. */
export type Dreamt = { id: string; at: number; by: string; isLast?: true | undefined; made: Remembered[]; links: { text: string; between: string[] }[] }
/** Something to be remembered, in place of those it replaces, and why. `source` is what it came of. */
type New = Fact & { by: string; always?: boolean | undefined; why?: string | undefined; replaces?: readonly Id[] | undefined; source?: number | undefined }

/** As many come with somebody's words, what was dreamt among them, and as many matters. */
const BROUGHT = 5, DUE = 10
/** What is known in a project comes with this many of the rest, and what is told every time has so much room. */
const COMES = { limit: 10, budget: 12_000, authoritativeCharacters: 8_000 }
/** So much is on a page. Over that the oldest make way. */
const PAGE = { lines: 60, characters: 8000 }
/** What was said so lately is not looked up in the conversation it was said in. */
const JUST = 3_600_000
/** What is not settled is quiet for so long once it was brought up, and where nobody speaks to them it is not brought up before nine on its day. */
const QUIET = 3 * 86_400_000, MORNING = 'T09:00'

/** What is told of one. Something long is told by its beginning, what of it was found, and its end. */
const wordsOf = ({ content, span, headline, grade }: MemoryItem): string => (content !== undefined && (grade === 'authoritative' || content.length <= BRIEF) ? content : span ? briefWith(headline, span.text) : headline)
const numberOf = ({ reference: { id } }: MemoryItem): number => Number(id)
const idOf = (item: MemoryItem): Id => item.metadata?.['dream.key'] ?? numberOf(item)
const sourceOf = (talk: string, line: string) => `talk/${talk}/${line}`
/** What somebody went through is found by the project it was in as well. */
const titled = (text: string, { project }: Readonly<Record<string, string>>): string => (project ? `${project}: ${text}` : briefOf(text))

export type Options = {
  /** The name lyntai has for whose it is, in the file of all. */
  taskOf?: ((owner: Owner) => string) | undefined
  /** Where somebody's memory is, where that is in a file of its own. */
  placeOf?: ((owner: Owner) => Place | undefined) | undefined
  now?: (() => Date) | undefined
}
export function openMemories(file: string, { taskOf = (owner) => owner, placeOf = () => undefined, now = () => new Date() }: Options = {}) {
  const { home, of, close } = openPlaces(file, { taskOf, placeOf, now }), dreams = openDreams(now)
  const refOf = ({ engine }: Its, id: number): MemoryRef => ({ engine: engine.name, id: String(id) }), holds = (one: Entry) => holdsAt(one, now())
  const endOne = async (its: Its, id: number, reason: string, by?: number): Promise<boolean> => (await its.engine.end(its.task, refOf(its, id), { reason, ...(by !== undefined && { successor: refOf(its, by) }) })).outcome === 'ended'

  function remembered({ sideOf }: Its, one: Entry): Remembered {
    const { id, content, metadata, recheck, validFrom, createdAt, supersededBy, endedReason, confirmedAt, of } = one, is = isOf(one)!, until = untilOf(one), { project, outcome, wanted, with: whom } = metadata
    const about = Object.fromEntries(Object.entries({ project, outcome, wanted, with: whom }).filter(([, one]) => one)) as Record<string, string>
    return {
      id, is, text: content, date: dayOf(whenOf(one)), always: one.grade === 'authoritative', by: sideOf(metadata.by), from: metadata.from, since: validFrom ?? createdAt, until, replacedBy: supersededBy, why: endedReason ?? (metadata.before ? undefined : metadata.why), of,
      ...(is === 'matter' && !until && { opens: opensOf(recheck), raised: confirmedAt }), ...(Object.keys(about).length > 0 && { about }), ...(metadata.worked && { isBare: true })
    }
  }
  /** What a line on a page, or something that was learned, can be the same as or take the place of. */
  const isKnown = (one: Entry) => isOf(one) === 'fact' && holds(one)

  /** The same words are one thing remembered, whoever says them. `there` is all there is until then. */
  async function put(its: Its, there: readonly Entry[], { text, date, by, from, always, why, replaces = [], source }: New): Promise<void> {
    const { engine, task: taskKey, nameOf } = its, held = there.filter(isKnown), same = held.find(({ content }) => content === text), dreamt = replaces.filter((id) => typeof id === 'string'), others = held.filter((one) => one !== same && replaces.includes(one.id))
    const { by: was, from: whose, ...noted } = same?.metadata ?? {}, theirs = same ? whose && from : from, before = others[0]?.content
    // What was dreamt is in a journal of its own. It goes first, and is there again where the other cannot be written.
    const gone: string[] = []
    for (const id of dreamt) if (await dreams.end(its, id, why ?? by)) gone.push(id)
    await engine.remember({
      taskKey, scope: same?.scope ?? KEPT, content: text, headline: briefOf(text), ...(always && { grade: 'authoritative' }), occurrence: occurrenceIn(there, text, now()),
      metadata: { ...noted, by: was !== undefined && by !== PERSON ? was : nameOf(by), at: noted.at ?? date ?? dayOf(same?.createdAt ?? now()), ...(theirs && { from: theirs }), ...(why && { why }), ...(before && { before }) },
      supersedes: others.map(({ id }) => refOf(its, id)), ...(source !== undefined && { links: [{ to: refOf(its, source), kind: 'comes-from' }] })
    }).catch(async (error) => { for (const id of gone) await dreams.end(its, id); throw error })
  }

  /** One of them for a prompt: with whose word it is, its day and what is noted of it. */
  function told({ sideOf }: Its, item: MemoryItem): MemoryItem {
    const { metadata = {} } = item, at = saidAt(metadata), by = metadata.by && sideOf(metadata.by), { from, told, before, why } = metadata
    const notes = [[by === SELF ? 'you' : by, at && dayOf(at)].filter(Boolean).join(', '), told && `to ${told}`, from && `${from} said so`, before && `before, it was: ${before}`, why && `why: ${why}`].filter(Boolean).join('; '), line = `${wordsOf(item)}${notes && ` (${notes})`}`
    return { ...item, validity: undefined, headline: line, content: line }
  }
  /** What a search of ours found, in the words that have to do with it. By itself lyntai learns nothing of it. */
  const looks = (query: string, limit: number, lens = 'lookup') => ({ query, limit, lens, detail: 'matching', spanChars: BRIEF / 2 }) as const
  /** What waits, with when it was noted, the day it is for and who asked for it, where that was somebody else. */
  const waits = ({ item: { metadata }, text, from }: OpenMatter): string => `${text} (noted ${dayOf(saidAt(metadata) ?? now())}${from ? `, for ${dayOf(from)}` : ''}${metadata?.from ? `; ${metadata.from} said so` : ''})`
  const isIn = ({ metadata = {} }: MemoryItem, talk: string | undefined, since: Date | undefined): boolean => talk !== undefined && metadata.talk === talk && isOf({ metadata }) === undefined && (!since || (saidAt(metadata) ?? now()) >= since)

  return {
    /** The page was changed. What went as something about the same came was replaced by it, as lyntai would have it, and what only went holds no longer. With `corrects` it is known
     *  what the one that came takes the place of, and why. `talk` is where it was said. `source` is who had a part in it beside the person. What somebody else says puts an end to
     *  nothing but what is somebody else's word: all else only left the page. */
    async changed(owner: Owner, { added, removed, by, source, corrects, talk }: { added: readonly Fact[]; removed: readonly Fact[]; by: string; source?: string | undefined; corrects?: { id: Id; why?: string | undefined } | undefined; talk?: string | undefined }): Promise<void> {
      if (!added.length && !removed.length) return
      const its = of(owner), there = all(its), heard = there.filter((one) => talk !== undefined && isOf(one) === undefined && one.metadata.talk === talk).map((one) => ({ id: one.id, by: its.sideOf(one.metadata.by) })), isAdded = (text: string) => added.some((one) => one.text === text)
      // Where nobody but the person spoke in this conversation, it was in another one at the same time. Where nothing of it is known nobody can say so.
      const isOthers = !!source && (talk === undefined || !heard.length || heard.some(({ by }) => by !== PERSON && by !== SELF)), gone = new Set(there.filter((one) => isKnown(one) && removed.some(({ text }) => text === one.content) && !isAdded(one.content) && (!isOthers || one.metadata.from)).map(({ id }) => id))
      for (const [at, fact] of added.entries()) {
        const said = at === 0 ? corrects : undefined, isThere = there.some((one) => isKnown(one) && one.content === fact.text)
        const id = said?.id ?? (gone.size && !isThere ? (await its.engine.findUpdates({ taskKey: its.task, scope: KEPT, content: fact.text })).map(({ item }) => numberOf(item)).find((id) => gone.has(id)) : undefined)
        gone.delete(id as number)
        await put(its, there, { ...fact, by, why: said?.why, replaces: id === undefined ? [] : [id], source: heard.findLast((one) => one.by === (fact.from ? its.otherOf(fact.from) : PERSON))?.id })
      }
      for (const id of gone) await endOne(its, id, by)
    },

    /** What is to go off a page that is too full: the oldest of it, and nothing the person wrote, by whom it is said or that has no day. It holds as before, and is told again when
     *  somebody speaks of it. So what is not known here stays. */
    async crowded(owner: Owner, page: readonly Fact[]): Promise<string[]> {
      let lines = page.length, characters = page.reduce((sum, { text }) => sum + text.length, 0)
      const isFull = () => lines > PAGE.lines || characters > PAGE.characters
      if (!isFull()) return []
      const its = of(owner), theirs = new Set(all(its).flatMap((one) => (isKnown(one) && its.sideOf(one.metadata.by) !== PERSON ? one.content : []))), off: string[] = []
      for (const { text, date } of page.toSorted((one, other) => (one.date ?? '').localeCompare(other.date ?? ''))) {
        if (!isFull()) break
        if (!date || !theirs.has(text)) continue
        off.push(text)
        lines--, characters -= text.length
      }
      return off
    },

    /** Keeps what was said in a conversation, in its own words, and gives back the name that goes under. The same line again is the one that is there. */
    async hears(owner: Owner, { id: talk, title, story = title?.trim(), project, folder, lines }: Talk): Promise<string | undefined> {
      const { feelings, task: taskKey, nameOf, otherOf } = of(owner)
      for (const { id, at, by, text, told } of lines) if (text.trim()) {
        const who = by === 'person' ? nameOf(PERSON) : by === 'self' ? nameOf(SELF) : otherOf(by.name)
        await feelings.keep({ taskKey, scope: SAID, content: text.trim(), headline: briefOf(text), occurrence: occurrenceOf(talk, id), metadata: { kind: 'said', by: who, source: sourceOf(talk, id), ...(story && { story }), ...(project && { project }), ...(folder && { folder }), ...(told && { told: otherOf(told) }) } }, { thread: talk, at, source: [who, story].filter(Boolean).join(', ') })
      }
      return story || undefined
    },
    /** What was said in a conversation is gone from it, but for these lines. It is gone here as well, wherever they remembered while it was said, and what was dreamt of it. What they
     *  noted of it stays, as a page does. */
    async unhears(owner: Owner, talk: string, stay: readonly Line[] = []): Promise<void> {
      const rows = new Set(stay.map(({ id }) => sourceOf(talk, id))), words = new Set(stay.map(({ text }) => text.trim()))
      for (const its of [of(owner), home(owner)]) {
        const gone = all(its).filter((one) => isOf(one) === undefined && one.metadata.talk === talk && !rows.has(one.metadata.source ?? '') && !words.has(one.content)).map(({ id }) => id)
        if (!gone.length) continue
        // Where the second comes to nothing both are done once more, as they are heard next.
        dreams.wipe(its, gone)
        its.graph.delete(its.engine.name, gone)
        void dreams.changed(its)
      }
    },
    /** Keeps what they went through once it is over, whatever project it was in. */
    async lived(owner: Owner, { id: occurrence, at, text, ...about }: Lived): Promise<void> {
      const { engine, task: taskKey, nameOf } = of(owner), metadata = Object.fromEntries(Object.entries({ ...about, story: about.title, title: undefined }).filter(([, one]) => one)) as Record<string, string>
      await engine.remember({ taskKey, scope: LIVED, content: text, headline: titled(text, metadata), occurrence, metadata: { ...metadata, kind: 'lived', by: nameOf(SELF), 'moment.at': momentOf(at) } })
    },
    /** That they worked in a project, and on which days. Of one where nothing is to be kept that is all there is. */
    async worked(owner: Owner, { project, folder }: Work, days: readonly Date[]): Promise<void> {
      const { engine, task: taskKey, nameOf } = of(owner)
      if (project && folder) for (const day of new Set(days.map(dayOf))) await engine.remember({ taskKey, scope: LIVED, content: `Worked on the project ${project}`, occurrence: occurrenceOf('worked', folder, day), metadata: { project, worked: 'true', kind: 'lived', by: nameOf(SELF), at: day } })
    },
    /** What is noted of somebody beside all they remember, in our own file wherever they have their memory. */
    note: async (owner: Owner, name: string, value?: unknown): Promise<void> => notesOf(home(owner)).write(name, value),
    noted: async <T,>(owner: Owner, name: string): Promise<T | undefined> => notesOf(home(owner)).read<T>(name),
    /** All of them that begin so, by what comes after that. */
    allNoted: async <T,>(owner: Owner, begins: string): Promise<Map<string, T>> => notesOf(home(owner)).all<T>(begins),

    /** Has what was dreamt be at hand before anybody speaks to them. Until it is they go by all else that they remember. */
    ready: async (owner: Owner): Promise<void> => dreams.ready(of(owner)),
    /** What these words bring to mind, for whoever remembers it: where to begin from, as lyntai's wander has it, led by what a lookup finds first. It is without what is before them
     *  already: the page, what they know, and of the conversation itself, `talk`, what was said since `since`. `ids` are what was told. Where the words are the person's, said to them
     *  alone, what is not settled comes as well once its day is there, as `due`. Lyntai can put such a page together itself, by its `blend`, but would have what they were just asked lead it. */
    async brings(owner: Owner, words: string, { page: onPage, knows = new Set(), talk, since, isTheirs = true }: { page: readonly Fact[]; knows?: ReadonlySet<Id> | undefined; talk?: string | undefined; since?: Date | undefined; isTheirs?: boolean | undefined }): Promise<{ text: string; ids: Id[]; due: number[] }> {
      const its = of(owner), { book, task: taskKey } = its, there = new Set(onPage.map(({ text }) => briefOf(text)))
      // A file that was there before can have shorter ones.
      const isOnPage = ({ headline }: MemoryItem) => there.has(headline) || (headline.endsWith('…') && [...there].some((one) => one.startsWith(headline.slice(0, -1))))
      const due = isTheirs ? (await book.toRaise({ taskKey, quiet: QUIET, limit: DUE })).filter(({ item }) => !knows.has(numberOf(item))) : [], isDue = new Set(due.map(({ item }) => numberOf(item)))
      const memory = without(dreams.atHand(its), (item) => isOnPage(item) || isDue.has(numberOf(item)) || isIn(item, talk, since)), { items: first } = await memory.recall({ taskKey, ...looks(words, BROUGHT) }), { items: others } = await memory.recall({ taskKey, ...looks(words, BROUGHT, 'wander') })
      const page = [...new Map([...first.slice(0, 1), ...others].map((item) => [refKey(item.reference), item])).values()].slice(0, BROUGHT)
      const { text, entries } = renderMemory('', page.filter((item) => !knows.has(idOf(item))).map((item) => told(its, item)), { authoritativeHeading: 'This always holds:', associativeHeading: 'You also remember this, which is not in MEMORY.md:' })
      const matters = renderMatters(due.map((one) => ({ ...one, text: waits(one) })), 'Not settled yet:')
      return { text: [text, matters].filter(Boolean).join('\n\n'), ids: [...entries.filter((one) => one?.outcome !== 'cut-by-budget').map(({ item }) => idOf(item)), ...isDue], due: [...isDue] }
    },
    /** What is to be brought up since the morning of its day, and has not been since that day came, with nobody speaking to them. `told` is that with what is noted of it. */
    async dueToday(owner: Owner): Promise<{ id: number; text: string; told: string }[]> {
      const { book, task: taskKey } = of(owner)
      return (await book.all({ taskKey })).flatMap((one) => { const { item, text, from, lastRaised } = one; return from && from <= now() && new Date(`${dayOf(from)}${MORNING}`) <= now() && (!lastRaised || lastRaised < from) ? [{ id: numberOf(item), text, told: waits(one) }] : [] })
    },
    /** These were brought up with the person, who heard it. They are quiet for a while then. */
    async raised(owner: Owner, ids: readonly number[]): Promise<void> {
      const { book, task: taskKey } = of(owner)
      for (const one of await book.all({ taskKey })) if (ids.includes(numberOf(one.item))) await book.raised(taskKey, one)
    },

    /** Keeps something, in place of what it replaces. */
    learn: async (owner: Owner, what: New): Promise<void> => { const its = of(owner); await put(its, all(its), what) },
    /** What is known in a project, for somebody who works there and knows these numbers of it already: all that is told every time, what has to do with these words, and what they know that
     *  does not hold any more. Where nobody can say what they know, `since` is from when on they can have been told something. */
    async tells(owner: Owner, words: string, before: ReadonlySet<number> | { since: Date }): Promise<{ text: string; known: ReadonlySet<number> }> {
      const its = of(owner), { engine, task: taskKey } = its, { limit, ...room } = COMES, { authoritative = 0 } = (await engine.count(taskKey)) ?? {}, there = all(its), held = new Set(there.flatMap((one) => (holds(one) ? one.content : [])))
      const gone = there.filter((one) => isOf(one) !== undefined && !holds(one) && ('since' in before ? untilOf(one)! >= before.since : before.has(one.id))), known = new Set('since' in before ? [] : before)
      for (const { id } of gone) known.delete(id)
      const { items } = await engine.recall({ taskKey, ...looks(words, limit + authoritative) }), fresh = items.filter((item) => !known.has(numberOf(item))).map((item) => told(its, item))
      const { text, entries } = renderMemory('', fresh, { ...room, authoritativeHeading: 'This always holds here:', associativeHeading: 'This may have to do with it:' })
      // What was put back is another entry in the same words, and those hold.
      const over = [...new Set(gone.flatMap(({ content }) => (held.has(content) ? [] : `- ${flatten(content)}`)))]
      return { text: [text, over.length > 0 && ['This does not hold here any more:', ...over].join('\n')].filter(Boolean).join('\n\n'), known: new Set([...known, ...entries.flatMap(({ item, outcome }) => (outcome === 'cut-by-budget' ? [] : numberOf(item)))]) }
    },
    /** With which somebody's agent goes through all that is known in a project, adds to it and puts it right. What gives way stays as history with the reason, and the person can take it
     *  back. Without `isKept` they add nothing. */
    tools: (owner: Owner, by: string, { isKept = true }: { isKept?: boolean | undefined } = {}): Tool[] => projectTools(of(owner), by, isKept, now),
    /** With which a companion goes through all that they remember, notes what is not settled, and says what does not hold any more. What is on their page they change there. `talk` is the
     *  conversation they are in: what was only just said there they know. `work` is what that is about, and nothing is noted there where nothing is to be kept. `asker` is who speaks to
     *  them there just then, where that is not the person: what they note then is marked as that one's word. */
    ownTools: (owner: Owner, page: () => Promise<readonly Fact[]>, { talk, work: { project, folder } = {}, isKept = true, asker = () => undefined }: { talk?: string | undefined; work?: Work | undefined; isKept?: boolean | undefined; asker?: (() => string | undefined) | undefined } = {}): Tool[] =>
      ownTools(of(owner), { page, around: dreams.around, isKnown: (item) => isIn(item, talk, new Date(now().getTime() - JUST)), about: { ...(talk && { talk }), ...(project && { project }), ...(folder && { folder }) }, isKept, asker, now }),
    /** Whether something is known there that has at least half of what these words say. */
    async knowsOf(owner: Owner, words: string): Promise<boolean> {
      const { search, task: taskKey } = of(owner), { items: [best] } = await search.recall({ taskKey, ...looks(words, 1) })
      return (best?.score ?? 0) >= 0.5
    },
    /** With which an agent asks what is known elsewhere. */
    asksOthers: (among: () => readonly Known[]): Tool => asksOthers(among, of),

    /** Holds no longer. Nothing happens where it did not any more. */
    end: async (owner: Owner, id: Id, why: string): Promise<boolean> => { const its = of(owner); return typeof id === 'string' ? dreams.end(its, id, why) : endOne(its, id, why) },
    /** Puts something otherwise that is on no page, as somebody says it: it goes on being what it is, of the day it is of, and is brought up when it was to be. */
    async reword(owner: Owner, id: Id, { text, why, by }: { text: string; why?: string | undefined; by: string }): Promise<void> {
      const its = of(owner), one = all(its).find((one) => one.id === id && holds(one))
      if (!one) throw new Error('that does not hold any more')
      const { from, ...noted } = one.metadata
      await again(its, one, { content: text, metadata: { ...noted, ...(by !== PERSON && from && { from }), by: its.nameOf(by), before: one.content, ...(why && { why }) } })
    },
    /** What was put to an end, and by nothing else, holds again as it was, under another number. Lyntai has none come back. */
    async restore(owner: Owner, id: Id): Promise<boolean> {
      const its = of(owner)
      if (typeof id === 'string') return dreams.end(its, id)
      const one = all(its).find((one) => one.id === id)
      if (!one || holds(one) || one.supersededBy !== undefined) return false
      await again(its, one)
      return true
    },
    /** It was only a guess, and is right. */
    confirm: (owner: Owner, id: Id): Promise<void> => dreams.confirm(of(owner), String(id)),
    /** Everything there ever was, the newest last. */
    async history(owner: Owner): Promise<Remembered[]> {
      const its = of(owner), kept = all(its).filter((one) => isOf(one) !== undefined), byId = new Map(kept.map((one) => [one.id, one])), held = new Set(kept.filter(holds).map(({ content }) => content))
      // Why one was put otherwise stands with what took its place.
      return [...kept.map((one) => { const told = remembered(its, one); return { ...told, why: told.why ?? byId.get(one.supersededBy ?? -1)?.metadata.why } }), ...(await dreams.made(its)).filter(({ text }) => !held.has(text))]
    },
    /** The very words that something came of, each with where it stands: a conversation and the row in it. What was made of something that was made itself is followed to where that came
     *  from. Where that is nowhere, it is what was kept. */
    async lines(owner: Owner, ids: readonly number[]): Promise<Source[]> {
      const its = of(owner), there = all(its), byId = new Map(there.map((one) => [one.id, one])), seen = new Set(ids), found = new Set<Entry>()
      for (const id of seen) { const one = byId.get(id), of = one && isOf(one) === undefined ? [] : (one?.of ?? []); if (one && !of.length) found.add(one); for (const id of of) seen.add(id) }
      return there.filter((one) => found.has(one)).map((one) => { const { source = '', story, by } = one.metadata, [, talk = one.metadata.talk, line] = /^talk\/([^/]+)\/([^]+)$/.exec(source) ?? []; return { id: one.id, isSaid: isOf(one) === undefined, text: one.content, by: its.sideOf(by), at: whenOf(one), title: story, ...(talk && { talk }), ...(line && { line }) } })
    },
    /** Says of everything that is there what was only noted beside it before: who said it, when, and why. */
    async restate(owner: Owner, say: (noted: Readonly<Record<string, string>>, written: Date) => { by?: string | undefined; at?: Date | undefined; note?: string | undefined }): Promise<void> {
      const its = of(owner)
      for (const one of all(its)) if (isOf(one) !== undefined) { const { by, at, note: why } = say(one.metadata, one.createdAt); await its.engine.remember({ taskKey: its.task, scope: one.scope, content: one.content, occurrence: one.occurrence, metadata: { ...one.metadata, ...(by && { by }), ...(at && { at: at.toISOString() }), ...(why && { why }) } }) }
    },

    /** Begins to dream over what is new since the last night. Nothing is changed by it until it is kept. */
    night: (owner: Owner, given: Given) => dreams.open(of(owner), given),
    /** The nights there were, the latest first. */
    nights: (owner: Owner): Promise<Dreamt[]> => dreams.nights(of(owner)),
    /** Takes the last night back, and all that was made of it. */
    undoNight: (owner: Owner, night: Id): Promise<boolean> => dreams.undo(of(owner), String(night)),

    namesIn,
    /** Whoever is gone for good takes all of it along. A file that was there before they came stays as it is. */
    async forget(owner: Owner): Promise<void> {
      const { engine, curated, task: taskKey } = home(owner)
      await engine.forget(taskKey)
      for (const { id } of curated.list({ taskKey, limit: Number.MAX_SAFE_INTEGER })) curated.remove(id)
      void dreams.changed(home(owner))
    },
    close: async (): Promise<void> => close()
  }

  /** The same once more in place of itself, with these things otherwise. */
  async function again(its: Its, { id, scope, content, grade, recheck, metadata, of }: Entry, otherwise: { content?: string; metadata?: Record<string, string> } = {}): Promise<void> {
    await its.engine.remember({ taskKey: its.task, scope, content, headline: titled(otherwise.content ?? content, scope === LIVED ? metadata : {}), grade, metadata, occurrence: randomUUID(), ...(recheck !== undefined && { recheck }), supersedes: [refOf(its, id)], links: of.map((id) => ({ to: refOf(its, id), kind: 'comes-from' })), ...otherwise })
  }
}
export type Memories = ReturnType<typeof openMemories>
