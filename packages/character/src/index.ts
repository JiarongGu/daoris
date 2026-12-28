// What a companion remembers, for as long as they are there, and what is known in a project by everybody who works in it. The two are kept apart: whoever
// never worked in a project has nothing of it. All of it is in lyntai, with what took the place of what and why.
//
// A companion has a page with them everywhere, which has room for so much. What has left it is told to them again when somebody speaks of it. What was said to
// them and by them is kept in its own words, and what they went through: see ./said.ts. What matters of it, what is not settled and how something was for them they note
// as it comes up. With what they do that, and look through all of this by themselves, is in ./tools.ts, and which file it is in in ./places.ts. Where the person wants it,
// a model dreams over it at night: see ./night.ts.
//
// Of a project where the person wants nothing kept, nothing is told that came up at work in it, whatever it was kept as. It stays where it is, and is there again
// once the person wants it kept.
//
// It knows nothing of Orca, nor of any maker's agent. Who asks here is apps/host/src/companions.ts and projects.ts.
import { dayOf, inTime, whenOf, type Amendment, type Changes, type MemoryEntry, type MemoryItem, type Tool } from 'lyntai'
import { dreaming, dreamOf } from 'lyntai/dreaming'
import { feelings } from 'lyntai/feelings'
import { matterOf, tellMatters } from 'lyntai/matters'
import { tellItems } from 'lyntai/telling'
import { readingTools, writingTools } from 'lyntai/tools'
import { nightsOf, openNight, undoNight, type Given } from './night.ts'
import { namesIn, NIGHT, openPlaces, PERSON, SELF, type Its, type Owner, type Place } from './places.ts'
import { hear, laterOf, otherIn, othersIn, unhear, type Line, type Talk, type Work } from './said.ts'
import { alike, says, sureOf } from './sure.ts'
import { asksOthers, ownTools, type Known } from './tools.ts'

export type { Tool }
export type { Asked, Given, Night } from './night.ts'
export { keepBefore, NIGHT, PERSON, SELF } from './places.ts'
export type { Named, Owner, Place } from './places.ts'
export type { Line, Talk, Work } from './said.ts'
export type { Known, Paper } from './tools.ts'
/** One thing remembered, in one sentence. `date` is when it was said, as `YYYY-MM-DD`, and `from` who said it, where that was not the person themself. */
export type Fact = { text: string; date?: string | null | undefined; from?: string | null | undefined }
/** What one is: something kept as it was told, what a dream made out of several, what is not settled yet, how something was for them, or what they went through. */
export type Is = 'fact' | 'dream' | 'matter' | 'feeling' | 'lived'
/** Something remembered, with all that is known of it. `always` is told every time, and not only when it comes up. `why` is why it was kept, or holds no
 *  longer, where that was said. */
export type Remembered = {
  id: number; is: Is; text: string; date: string; always: boolean; by: string; from?: string | undefined; since: Date; until?: Date | undefined; replacedBy?: number | undefined; why?: string | undefined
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
  /** It came up in a project where the person wants nothing kept now, so it is told to nobody. */
  isShut?: true | undefined
}
/** A piece of work that is over: what it was, what was wanted of it, how it came out and what they said to that. */
export type Lived = Work & { id: string; at: Date; text: string; talk?: string | undefined; title?: string | undefined; outcome?: string | undefined; wanted?: string | undefined; with?: string | undefined }
/** What something came of: words that were said, with the conversation they stand in and the row there, or what was kept. */
export type Source = { id: number; isSaid: boolean; text: string; by: string; at: Date; talk?: string; line?: string; title?: string | undefined }
/** Something to be remembered, in place of those it replaces, and why. `sources` are what it came of, by number. */
type New = Fact & { by: string; always?: boolean | undefined; why?: string | undefined; replaces?: readonly number[] | undefined; sources?: readonly number[] | undefined; folder?: string | undefined }

/** As many of what is not on the page come with somebody's words, and as much of what is known in a project. */
const BROUGHT = { limit: 3, among: 24, characters: 1500 }
const COMES = { limit: 20, charBudget: 6000 }
/** So much is on a page. Over that the oldest make way. */
const PAGE = { lines: 60, characters: 8000 }
/** The most characters that are told every time in a project. More is refused when it is to be kept, and nothing that was kept is ever left out. */
const ALWAYS = 8000
/** What was said so lately is not looked up in the conversation it was said in. */
const JUST = 3_600_000
/** What is not settled is brought up again after so many days, and where nobody speaks to them not before nine on its day. */
const QUIET = 3, MORNING = 9 * 3_600_000
/** After so long what has no day is brought up by itself as well. */
const LONG = 7 * 86_400_000
/** No more are told of what something came of. */
const SOURCES = 40

export const SCOPE = 'kept'
const isAlways = ({ grade }: Pick<MemoryItem, 'grade'>) => grade === 'authoritative'
/** With the day it was said. Where nobody says, that is the day it was written down. */
const dated = <Item extends MemoryItem>(one: Item) => ({ ...one, at: whenOf(one) })
const KINDS: Record<string, Is> = { dream: 'dream', feeling: 'feeling', lived: 'lived' }
/** What was said is none of what is remembered of it. Something that is not settled is known by what lyntai notes for it, also once it is over. */
export const isOf = ({ kind = '', derived, recheck }: Pick<MemoryItem, 'kind' | 'derived' | 'recheck'>): Is | undefined => (kind === 'said' ? undefined : recheck?.startsWith('open-matter') ? 'matter' : (KINDS[kind] ?? (derived ? 'dream' : 'fact')))
/** The projects something came up in. What took the place of several has all of theirs. */
const foldersOf = ({ metadata }: Pick<MemoryItem, 'metadata'>): string[] => metadata?.folder?.split('\n') ?? []

export type Options = {
  /** The name lyntai has for whose it is, in the file of all. */
  taskOf?: ((owner: Owner) => string) | undefined
  /** Where somebody's memory is, where that is in a file of its own. */
  placeOf?: ((owner: Owner) => Place | undefined) | undefined
  /** The projects where the person wants nothing kept now, by folder. */
  shut?: (() => readonly string[]) | undefined
  now?: (() => Date) | undefined
}
export function openMemories(file: string, { taskOf = (owner) => owner, placeOf = () => undefined, shut = () => [], now = () => new Date() }: Options = {}) {
  const { home, of, close } = openPlaces(file, { taskOf, placeOf, now })
  /** What is told of one memory after the other, so that what is told last holds. */
  const going = new Map<string, Promise<unknown>>()
  async function after<T>(its: Its, step: (its: Its) => Promise<T>): Promise<T> {
    const done = (going.get(its.key) ?? Promise.resolve()).then(() => step(its))
    going.set(its.key, done.catch(() => {}))
    return done
  }
  const inTurn = async <T,>(owner: Owner, step: (its: Its) => Promise<T>): Promise<T> => after(of(owner), step)
  /** Whether something is told to nobody now: what came up in a project where nothing is to be kept, and what a dream made of that. */
  async function shutter({ memory, taskKey }: Its): Promise<(one: Pick<MemoryEntry, 'id' | 'metadata'>) => boolean> {
    const folders = new Set(shut())
    if (!folders.size) return () => false
    const isIn = (one: Pick<MemoryEntry, 'metadata'>) => foldersOf(one).some((folder) => folders.has(folder)), dreams = await memory.entries({ taskKey, kind: 'dream' }), sources = new Set(dreams.flatMap(({ from = [] }) => from))
    const under = new Set((sources.size ? await memory.entries({ taskKey, ids: [...sources] }) : []).flatMap((one) => (isIn(one) ? one.id : []))), made = new Set(dreams.flatMap(({ id, from = [] }) => (from.some((one) => under.has(one)) ? id : [])))
    return (one) => isIn(one) || made.has(one.id)
  }

  const entries = ({ memory, taskKey }: Its, validity: 'current' | 'history') => memory.entries({ taskKey, validity, where: (one) => isOf(one) !== undefined })
  /** `whose` is somebody else's whose word it is made of. */
  function remembered({ sideOf }: Its, one: MemoryItem, isShut = false, whose?: string): Remembered {
    const { id, content = '', note, written, validity, metadata = {}, from = [] } = one, is = isOf(one)!, matter = is === 'matter' ? matterOf(one, now()) : undefined, { project, outcome, wanted, with: whom } = metadata, dream = dreamOf(one)
    const about = Object.fromEntries(Object.entries({ project, outcome, wanted, with: whom }).filter(([, one]) => one)) as Record<string, string>
    return {
      id, is, text: content, date: dayOf(whenOf(one)), always: isAlways(one), by: is === 'dream' ? NIGHT : sideOf(one.by), from: metadata.from ?? whose, since: validity?.from ?? written, until: validity?.end, replacedBy: validity?.supersededBy, why: validity?.endedReason ?? note ?? dream?.reason, of: from,
      ...(dream?.hunch && { isGuess: true }), ...(matter && { opens: matter.opens, raised: matter.raised }), ...(Object.keys(about).length > 0 && { about }), ...(metadata.worked && { isBare: true }), ...(isShut && { isShut })
    }
  }
  /** Without `where`, or lyntai would leave out what each came from where that is not of these. */
  async function all(its: Its, validity: 'current' | 'history'): Promise<Remembered[]> {
    const isShut = await shutter(its), entries = await its.memory.entries({ taskKey: its.taskKey, validity }), byId = new Map(entries.map((one) => [one.id, one]))
    return entries.flatMap((one) => (isOf(one) ? remembered(its, one, isShut(one), one.derived && othersIn(its, (one.from ?? []).map((id) => byId.get(id)))) : []))
  }
  /** What a line on a page, or something that was learned, can be the same as, or take the place of. */
  const known = async (its: Its): Promise<Remembered[]> => (await all(its, 'current')).filter(({ is }) => is === 'fact' || is === 'dream')

  /** The same words are one thing remembered, whoever says them. `held` is what holds until then. */
  function put(change: Changes, { taskKey, nameOf }: Its, held: readonly Remembered[], { text, date, by, from, always, why, replaces = [], sources, folder }: New): void {
    const today = now(), said = new Date(`${date}T12:00`), same = held.find((one) => one.text === text)
    // Said by the person as well it is their word from then on, and takes the place of what a dream had made in the same words.
    const there = same && by === PERSON && same.is !== 'fact' ? undefined : same, replaced = same && !there ? [...replaces.filter((id) => id !== same.id), same.id] : [...replaces]
    if (there) {
      const { folder: was, from: who, ...rest } = change.entry(there.id)!.metadata ?? {}, isTheirs = by === PERSON && there.by !== PERSON
      // What was said in two places is of neither of them alone, and what the person says as well is nobody else's word any more. What is theirs already stays so.
      const isApart = !!was && was !== folder, isOwn = !!who && !from
      if (always || isTheirs || isApart || isOwn) change.amend(there.id, { taskKey, ...(always && { grade: 'authoritative' }), ...(isTheirs && { by: nameOf(PERSON) }), ...((isApart || isOwn) && { metadata: { ...rest, ...(was && !isApart && { folder: was }), ...(who && !isOwn && { from: who }) } }) })
      for (const id of replaces) if (id !== there.id) change.end(id, { taskKey, ...(there.is === 'fact' && { by: there.id }), reason: why || by })
      return
    }
    // Put right by the person outside of any work, it is about the same as before.
    const was = by === PERSON && replaced.length ? change.entries({ taskKey, ids: replaced }) : [], about = folder ?? ([...new Set(was.flatMap((one) => (one.derived && one.from ? change.entries({ taskKey, ids: one.from }) : [one])).flatMap(foldersOf))].join('\n') || undefined)
    // It holds from now on, whatever day it is said to be of: the same words can have held until a moment ago.
    change.remember({
      taskKey, scope: SCOPE, content: text, by: nameOf(by), grade: always ? 'authoritative' : 'associative', validFrom: today, ...(sources?.length && { from: [...sources] }), ...((about || from) && { metadata: { ...(about && { folder: about }), ...(from && { from }) } }), ...(date === dayOf(today) || Number.isNaN(said.getTime()) ? {} : { at: said }),
      ...(replaced.length ? { supersedes: replaced, ...(why ? { reason: why } : {}) } : why ? { note: why } : {})
    })
  }
  /** Refuses what there is no room for among what is told every time. */
  function fits(held: readonly Remembered[], { text, replaces = [] }: Pick<New, 'text' | 'replaces'>): void {
    const others = held.filter((one) => one.always && one.text !== text && !replaces.includes(one.id))
    if (others.reduce((sum, one) => sum + one.text.length, text.length) > ALWAYS) throw new Error(`There is no room left for what is told every time, and ${others.length} are already. Put several into one that takes their place, or keep this one to be found when it comes up.`)
  }
  /** What a dream made and was wrong is not made again in the same words, and what it was made of is gone over once more. */
  async function over({ memory, taskKey }: Its, id: number, why: string): Promise<boolean> {
    const [one] = await memory.entries({ taskKey, ids: [id], validity: 'current' })
    if (!one) return false
    if (!dreamOf(one)) return memory.end(id, { taskKey, reason: why })
    await dreaming(memory, { ask: async () => '' }).judge(id, { taskKey, outcome: 'wrong', reason: why })
    return true
  }
  /** What was kept of something like these words and holds no more. */
  async function ended(its: Its, words: string): Promise<MemoryItem[]> {
    const { memory, taskKey } = its, isShut = await shutter(its), today = now(), { items } = await memory.recall({ taskKey, query: words, lens: 'lookup', derived: 'itself', limit: BROUGHT.among, validity: 'history', where: (one) => one.kind !== 'said' && !!one.validity?.end && one.validity.end <= today && !isShut(one) })
    // Looked for by themselves they do not tell what took their place.
    return items.length ? memory.entries({ taskKey, ids: items.map(({ id }) => id) }) : []
  }

  return {
    /** The page was changed. What went as something about the same came was replaced by it, and what only went holds no longer. With `corrects` it is known
     *  what the one that came takes the place of, and why. `talk` is where it was said, and `folder` the project that was about. `source` is who had a part in
     *  it beside the person. What somebody else says puts an end to nothing but what is somebody else's word: all else only left the page. */
    changed: (owner: Owner, { added, removed, by, source, corrects, talk, folder }: { added: readonly Fact[]; removed: readonly Fact[]; by: string; source?: string | undefined; corrects?: { id: number; why?: string | undefined } | undefined; talk?: string | undefined; folder?: string | undefined }): Promise<void> =>
      inTurn(owner, async (its) => {
        const { memory, taskKey, sideOf, otherOf } = its, held = await known(its), isIn = (facts: readonly Fact[], text: string) => facts.some((one) => one.text === text), news: New[] = []
        const gone = new Map(held.flatMap((one) => (isIn(removed, one.text) && !isIn(added, one.text) ? [[one.id, one] as const] : [])))
        const heard = talk === undefined ? [] : (await memory.entries({ taskKey, kind: 'said', metadata: { talk } })).filter((one) => sideOf(one.by) !== SELF), others = heard.filter((one) => sideOf(one.by) !== PERSON), isOne = new Set(others.map((one) => one.by)).size === 1
        // Where nobody but the person spoke in this conversation, it was in another one at the same time.
        if (source && (talk === undefined || others.length)) for (const [id, { from }] of gone) if (!from) gone.delete(id)
        /** What whoever a line is from last said there is what it came of, and the words of nobody else. */
        const cameOf = (from: string | null | undefined) => (from ? (others.findLast((one) => one.by === otherOf(from)) ?? (isOne ? others.at(-1) : undefined)) : heard.findLast((one) => sideOf(one.by) === PERSON))
        for (const [at, { text, date, from }] of added.entries()) {
          const said = at === 0 && held.some(({ id }) => id === corrects?.id) ? corrects : undefined
          // Only the likeliest: a few words in common are enough to be named there. What a dream made is not named there at all.
          const likely = said || !gone.size || isIn(held, text) ? [] : [...(await memory.findUpdates({ taskKey, scope: SCOPE, content: text }, 5)).flatMap(({ item: { id } }) => (gone.has(id) ? id : [])), ...[...gone.values()].filter((one) => one.is !== 'fact' && alike(one.text, text)).map(({ id }) => id)]
          const [id = said?.id] = likely
          if (id !== undefined) gone.delete(id)
          const its = cameOf(from)
          news.push({ text, date, by, from, why: said?.why, replaces: id === undefined ? [] : [id], sources: its ? [its.id] : [], folder })
        }
        await memory.change((change) => {
          for (const one of news) put(change, its, held, one)
          for (const id of gone.keys()) change.end(id, { taskKey, reason: by })
        })
      }),

    /** What is to go off a page that is too full: the oldest of it, and nothing the person wrote, by whom it is said or that has no day. It holds as before, and is told again when
     *  somebody speaks of it. So what is not known here stays. */
    crowded: (owner: Owner, page: readonly Fact[]): Promise<string[]> =>
      inTurn(owner, async (its) => {
        let lines = page.length, characters = page.reduce((sum, { text }) => sum + text.length, 0)
        const isFull = () => lines > PAGE.lines || characters > PAGE.characters
        if (!isFull()) return []
        const theirs = new Set((await known(its)).flatMap(({ text, by }) => (by === PERSON ? [] : text))), off: string[] = []
        for (const { text, date } of page.toSorted((one, other) => (one.date ?? '').localeCompare(other.date ?? ''))) {
          if (!isFull()) break
          if (!date || !theirs.has(text)) continue
          off.push(text)
          lines--, characters -= text.length
        }
        return off
      }),

    /** Keeps what was said in a conversation, in its own words, once each, and gives back the name that goes under. What is there already stays as it is. */
    hears: (owner: Owner, talk: Talk): Promise<string | undefined> => inTurn(owner, (its) => its.memory.change((change) => hear(change, its, talk))),
    /** What was said in a conversation is gone from it, but for these lines. It is gone here as well, wherever they remembered while it was said. */
    unhears: async (owner: Owner, talk: string, stay?: readonly Line[]): Promise<void> => {
      for (const its of new Map([of(owner), home(owner)].map((one) => [one.key, one])).values()) await after(its, () => its.memory.change((change) => unhear(change, its, talk, stay)))
    },
    /** Keeps what they went through once it is over, whatever project it was in. */
    lived: (owner: Owner, { id, at, text, talk, title, project, folder, outcome, wanted, with: whom }: Lived): Promise<void> =>
      inTurn(owner, async ({ memory, taskKey, nameOf }) => {
        const about = Object.fromEntries(Object.entries({ talk, project, folder, outcome, wanted, with: whom }).filter(([, one]) => one)) as Record<string, string>
        const there = await memory.entries({ taskKey, occurrence: id }), before = there.filter(({ validity }) => !validity?.end).map(({ id }) => id)
        // What the person has put otherwise, or taken back, is not told anew.
        if (there.some(({ content }) => content === text) || (there.length && !before.length)) return
        const story = (talk && (await memory.entries({ taskKey, metadata: { talk } })).find((one) => one.story)?.story) || title?.trim()
        await memory.remember({ taskKey, scope: 'lived', kind: 'lived', occurrence: id, content: text, at, by: nameOf(SELF), metadata: about, ...(before.length && { supersedes: before }), ...(story && { story }), ...(project && { foundBy: [project] }) })
      }),
    /** That they worked in a project, and on which days. Of one where nothing is to be kept that is all there is. */
    worked: (owner: Owner, { project, folder }: Work, days: readonly Date[]): Promise<void> =>
      inTurn(owner, ({ memory, taskKey, nameOf }) => memory.change((change) => {
        for (const [day, at] of new Map(days.map((at) => [dayOf(at!), at]))) {
          const occurrence = `worked/${folder}/${day}`
          if (project && folder && !change.entries({ taskKey, occurrence }).length) change.remember({ taskKey, scope: 'lived', kind: 'lived', occurrence, content: `Worked on the project ${project}`, at, by: nameOf(SELF), metadata: { project, worked: 'true' } })
        }
      })),
    /** What is kept that came up at work in a project: what of it holds, in its words, and on which days something was said or done there. */
    ofWork: (owner: Owner, folder: string): Promise<{ texts: string[]; days: Date[] }> =>
      inTurn(owner, async ({ memory, taskKey }) => {
        const all = (await memory.entries({ taskKey })).filter((one) => foldersOf(one).includes(folder))
        return { texts: all.flatMap((one) => (isOf(one) && !one.validity?.end ? [one.content ?? ''] : [])), days: all.flatMap((one) => (one.kind === 'said' || one.kind === 'lived' ? [whenOf(one)] : [])) }
      }),
    /** What is noted of somebody beside all they remember, in our own file wherever they have their memory. */
    note: async (owner: Owner, name: string, value?: unknown): Promise<void> => { const { memory, taskKey } = home(owner); await memory.note(taskKey, `daoris/${name}`, value) },
    noted: async <T,>(owner: Owner, name: string): Promise<T | undefined> => { const { memory, taskKey } = home(owner); return (await memory.notes<T>(taskKey, `daoris/${name}`)).find((one) => one.name === `daoris/${name}`)?.value },
    /** All of them that begin so, by what comes after that. */
    allNoted: async <T,>(owner: Owner, name: string): Promise<Map<string, T>> => { const { memory, taskKey } = home(owner), begins = `daoris/${name}`; return new Map((await memory.notes<T>(taskKey, begins)).map(({ name, value }) => [name.slice(begins.length), value])) },

    /** What matters to these words and is neither on the page nor among what they know, in words for whoever remembers it: few, and nothing where none is sure. `ids` are
     *  what was told. Of the conversation itself, `talk`, only what was said before `since` is told, for they have the rest with them. Where the words are the
     *  person's, said to them alone, what is due comes with it to be brought up, as `due`. Where they are somebody else's, `asker`, nothing comes by itself in the very
     *  words of the person, nor how something was: what that one said before does, and what was kept. */
    brings: (owner: Owner, words: string, { page, knows = new Set(), talk, since, isTheirs = true, asker }: { page: readonly Fact[]; knows?: ReadonlySet<number> | undefined; talk?: string | undefined; since?: Date | undefined; isTheirs?: boolean | undefined; asker?: string | undefined }): Promise<{ text: string; ids: number[]; due: number[] }> =>
      inTurn(owner, async (its) => {
        const { memory, book, taskKey, sideOf, otherOf } = its, isShut = await shutter(its), who = asker && otherOf(asker), there = new Set(page.map(({ text }) => text)), open = (await book.due({ taskKey, quietDays: QUIET, where: (one) => !isShut(one) })).filter(({ id }) => !knows.has(id)), spokenOf = sureOf(words, open)
        // What has its day comes back then, whatever is spoken of. What has none comes when it is spoken of, or once nobody has for long.
        const due = isTheirs ? open.filter((one) => one.opens || spokenOf.includes(one) || (one.raised ?? one.written).getTime() < now().getTime() - LONG) : spokenOf
        // What she keeps and what was said are looked for apart: a day of talk has the same words many times over, and would leave no room for what came of it.
        // What was dreamt is often what a line on the page says already, in other words.
        const isNews = (one: MemoryEntry) => !there.has(one.content) && !(one.derived && page.some(({ text }) => says(text, one.content))) && !knows.has(one.id) && !isShut(one) && isOf(one) !== 'matter' && isOf(one) !== 'feeling' && (!who || one.kind !== 'said' || otherIn(its, one) === who) && (talk === undefined || one.metadata?.talk !== talk || (!!since && whenOf(one) < since))
        const items = (await Promise.all([true, false].map((isSaid) => memory.recall({ taskKey, query: words, lens: 'lookup', derived: 'itself', detail: 'full', limit: BROUGHT.among, where: (one) => (one.kind === 'said') === isSaid && isNews(one) })))).flatMap(({ items }) => items)
        // Looked for by themselves they do not tell what they came of.
        const found = sureOf(words, items), whole = new Map((found.length ? await memory.entries({ taskKey, ids: found.map(({ id }) => id) }) : []).map((one) => [one.id, one])), sure = found.map((one) => ({ ...one, from: whole.get(one.id)?.from }))
        // What a dream made of some words says it all in fewer, so none of those come as well. Nor do words that something else has come of since: they were so then.
        const made = new Set(sure.flatMap(({ derived, from = [] }) => (derived ? from : []))), later = await laterOf(its, sure, sure.some(({ kind }) => kind === 'said') ? await ended(its, words) : []), few = sure.filter(({ id }) => !made.has(id) && !later.has(id)).slice(0, BROUGHT.limit)
        const felt = few.length && !who ? await feelings(memory).beside({ taskKey, items: [...few, ...few.flatMap(({ from = [] }) => from.map((id) => ({ id })))], limit: 1, where: (one) => !isShut(one) }) : []
        const under = few.flatMap(({ derived, from = [] }) => (derived ? from : [])), madeOf = new Map((under.length ? await memory.entries({ taskKey, ids: under }) : []).map((one) => [one.id, one]))
        const told = tellItems([...few, ...felt].map((one) => { const by = sideOf(one.by); return { ...dated(one), by: by === PERSON || !isOf(one) ? (by === SELF ? 'you' : by) : undefined, grade: 'associative' as const } }), { characters: BROUGHT.characters, headings: { recalled: 'You also remember this, which is not in MEMORY.md, each by its number:' }, remark: (one) => remarkOf(one, one.derived && othersIn(its, (one.from ?? []).map((id) => madeOf.get(id)))) }).text
        return { text: [told, tellMatters(due, isTheirs ? 'Not settled yet. Bring up now what it is time for, by yourself and in a few words, and leave the rest:' : 'Not settled yet, and it may have to do with this:')].filter(Boolean).join('\n\n'), ids: [...few, ...felt, ...due].map(({ id }) => id), due: isTheirs ? due.map(({ id }) => id) : [] }
      }),
    /** What is to be brought up since the morning of its day, and has not been since that day came, with nobody speaking to them. */
    dueToday: (owner: Owner): Promise<{ id: number; text: string }[]> =>
      inTurn(owner, async (its) => {
        const { book, taskKey } = its, isShut = await shutter(its)
        return (await book.all({ taskKey, where: (one) => !isShut(one) })).filter(({ opens, raised }) => opens && opens.getTime() + MORNING <= now().getTime() && (!raised || raised < opens)).map(({ id, content = '' }) => ({ id, text: content }))
      }),
    /** These were brought up with the person, who heard it. They are quiet for a while then. */
    raised: (owner: Owner, ids: readonly number[]): Promise<void> => inTurn(owner, ({ memory, book, taskKey }) => memory.change((change) => { for (const id of ids) book.within(change).raised({ id, taskKey }) })),

    /** Keeps something, in place of what it replaces. */
    learn: (owner: Owner, what: New): Promise<void> =>
      inTurn(owner, async (its) => {
        const held = await known(its), replaces = what.replaces?.filter((id) => held.some((one) => one.id === id))
        if (what.always) fits(held, what)
        await its.memory.change((change) => put(change, its, held, { ...what, replaces }))
      }),
    /** What is known in a project, for somebody who works there and knows these numbers of it already: all that is told every time, and what matters to these
     *  words. Where nobody can say what they know, `since` is from when on they can have been told something. `known` is what they know with that, and `gone`
     *  what does not hold any more. */
    tells: (owner: Owner, words: string, before: ReadonlySet<number> | { since: Date }): Promise<{ text: string; known: ReadonlySet<number>; gone: number[] }> =>
      inTurn(owner, async (its) => {
        const { memory, taskKey } = its, held = await entries(its, 'current'), always = held.filter(isAlways), isKnown = !('since' in before)
        const known = isKnown ? before : new Set((await entries(its, 'history')).flatMap(({ id, validity }) => (validity?.end && validity.end >= before.since ? id : [])))
        // What took the place of something tells what that was. So nothing that is over is hidden.
        const { items } = words.trim() && held.length > always.length ? await memory.recall({ taskKey, query: words, detail: 'full', ...COMES, where: (one) => !!one.validity?.end || (!isAlways(one) && !known.has(one.id)) }) : { items: [] }
        const fresh = [...always.filter(({ id }) => !known.has(id)), ...items], still = [...known].filter((id) => held.some((one) => one.id === id))
        const { text } = tellItems(fresh.map(dated), { characters: Infinity, exact: Infinity, headings: { exact: 'This always holds here, each by its number:', recalled: 'This may have to do with it:' } })
        return { text, known: new Set([...still, ...fresh.map(({ id }) => id)]), gone: [...known].filter((id) => !still.includes(id)) }
      }),
    /** With which somebody's agent goes through all that is known in a project, adds to it and puts it right. What they say is wrong comes to its end at
     *  once: it stays as history with the reason, and the person can take it back. */
    tools(owner: Owner, by: string): Tool[] {
      const its = of(owner), { memory, taskKey } = its, whose = { taskKey, scope: SCOPE, prefix: 'project' }, [remember, ...others] = writingTools(memory, { ...whose, stamp: { by }, approve: () => true })
      const always = { type: 'boolean', description: 'True for what holds every time, such as a convention: it is told to everybody who works here. Otherwise it is found when it comes up.' }
      return [
        ...readingTools(memory, whose),
        {
          ...remember!, parameters: { ...remember!.parameters, properties: { ...remember!.parameters.properties, always } },
          async run(given: unknown) {
            const { always, ...fact } = record(given)
            if (always === true) fits(await all(its, 'current'), { text: String(fact.content), replaces: (Array.isArray(fact.supersedes) ? fact.supersedes : []).map((one) => Number(record(one).id)) })
            const told = await remember!.run(fact), { id } = JSON.parse(told) as { id?: number }
            if (always === true && id !== undefined) await memory.amend(id, { taskKey, grade: 'authoritative' })
            return told
          }
        },
        ...others
      ].map((tool) => ({ ...tool, run: (given) => inTurn(owner, () => tool.run(given)) }))
    },
    /** With which a companion goes through all that they remember, notes what is not settled and how something was for them, and says what does not hold any more. What is on their page they change there. `talk`
     *  is the conversation they are in: what was only just said there they know, and it would come first of all they look up. `work` is what that is about, and
     *  nothing is noted there where nothing is to be kept. `asker` is who speaks to them there just then, where that is not the person. */
    ownTools(owner: Owner, page: () => Promise<readonly Fact[]>, { talk, work = {}, isKept = true, asker = () => undefined }: { talk?: string | undefined; work?: Work | undefined; isKept?: boolean | undefined; asker?: (() => string | undefined) | undefined } = {}): Tool[] {
      const its = of(owner)
      let isShut: Awaited<ReturnType<typeof shutter>> = () => false
      const isTold = (one: MemoryEntry) => !isShut(one) && (talk === undefined || one.kind !== 'said' || one.metadata?.talk !== talk || whenOf(one).getTime() < now().getTime() - JUST)
      return ownTools(its, { page, where: isTold, about: { ...(talk && { talk }), ...(work.project && { project: work.project }), ...(work.folder && { folder: work.folder }) }, talk, isKept, asker, ended: (words) => ended(its, words) }).map((tool) => ({ ...tool, run: (given) => inTurn(owner, async () => { isShut = await shutter(its); return tool.run(given) }) }))
    },
    /** Whether something is known there that surely has to do with these words. */
    knowsOf: (owner: Owner, words: string): Promise<boolean> => inTurn(owner, async ({ memory, taskKey }) => sureOf(words, (await memory.recall({ taskKey, query: words, lens: 'lookup', detail: 'full', limit: BROUGHT.among })).items).length > 0),
    /** With which an agent asks what is known elsewhere. */
    asksOthers: (among: () => readonly Known[]): Tool => asksOthers(among, (owner) => of(owner)),

    /** Holds no longer. Nothing happens where it did not any more. */
    end: (owner: Owner, id: number, why: string): Promise<boolean> => inTurn(owner, (its) => over(its, id, why)),
    /** Puts something otherwise that is on no page, as somebody says it: it goes on being what it is, of the day it is of, and is brought up when it was to be. */
    reword: (owner: Owner, id: number, { text, why, by }: { text: string; why?: string | undefined; by: string }): Promise<void> =>
      inTurn(owner, async ({ memory, book, taskKey, nameOf }) => {
        const [one] = await memory.entries({ taskKey, ids: [id], validity: 'current' })
        if (!one) throw new Error('that does not hold any more')
        // Put by the person it is nobody else's word any more.
        const { scope, kind, metadata: { from: who, ...rest } = {}, story, from, foundBy } = one, metadata = { ...rest, ...(who && by !== PERSON && { from: who }) }, opens = matterOf(one, now())?.opens
        const write = { taskKey, scope, content: text, by: nameOf(by), at: whenOf(one), supersedes: [id], ...(why && { reason: why }), ...(kind && { kind }), ...(Object.keys(metadata).length > 0 && { metadata }), ...(story && { story }), ...(from?.length && { from }), ...(foundBy?.length && { foundBy }) }
        await (isOf(one) === 'matter' ? book.open(write, opens ? { from: opens } : {}) : memory.remember(write))
      }),
    /** What was put to an end, and by nothing else, holds again as it was. */
    restore: (owner: Owner, id: number): Promise<boolean> =>
      inTurn(owner, ({ memory, taskKey }) => memory.change((change) => {
        const one = change.entry(id)
        if (one?.taskKey !== taskKey || !one.validity?.end || one.validity.supersededBy !== undefined) return false
        change.reopen(id, { taskKey })
        return true
      })),
    /** It was only a guess, and is right. */
    confirm: (owner: Owner, id: number): Promise<void> =>
      inTurn(owner, async ({ memory, taskKey }) => {
        await dreaming(memory, { ask: async () => '' }).judge(id, { taskKey, outcome: 'confirmed' })
      }),
    /** Everything there ever was, the newest last. */
    history: (owner: Owner): Promise<Remembered[]> => inTurn(owner, (its) => all(its, 'history')),
    /** The very words that something came of, each with where it stands: a conversation and the row in it. What was made of something that was made itself is
     *  followed to where that came from. Where that is nowhere, it is what was kept. */
    lines: (owner: Owner, ids: readonly number[]): Promise<Source[]> =>
      inTurn(owner, async ({ memory, taskKey, sideOf }) => {
        const found = new Map<number, MemoryItem>(), seen = new Set(ids)
        for (let next = [...seen]; next.length && found.size < SOURCES; ) {
          const here = await memory.entries({ taskKey, ids: next })
          next = []
          for (const one of here) {
            // What somebody said is in answer to something, but does not come of it.
            const from = one.kind === 'said' ? [] : (one.from ?? [])
            if (!from.length) found.set(one.id, one)
            for (const id of from) if (!seen.has(id)) seen.add(id), next.push(id)
          }
        }
        return inTime([...found.values()]).map((one) => { const [, talk = one.metadata?.talk, line] = /^talk\/([^/]+)\/([^]+)$/.exec(one.source ?? '') ?? []; return { id: one.id, isSaid: one.kind === 'said', text: one.content ?? '', by: sideOf(one.by), at: whenOf(one), title: one.story, ...(talk && { talk }), ...(line && { line }) } })
      }),
    /** Says of everything that is there what was only noted beside it before: who said it, when, and why. */
    restate: (owner: Owner, say: (noted: Readonly<Record<string, string>>, written: Date) => Pick<Amendment, 'by' | 'at' | 'note'>): Promise<void> =>
      inTurn(owner, async (its) => {
        const held = await entries(its, 'history')
        await its.memory.change((change) => { for (const { id, metadata = {}, written } of held) change.amend(id, { taskKey: its.taskKey, ...say(metadata, written) }) })
      }),

    /** Begins to dream over what is new since the last night. Nothing is changed by it until it is kept. */
    night: (owner: Owner, given: Given) => inTurn(owner, async (its) => openNight(its, given, { now, isShut: await shutter(its), step: (work) => after(its, work) })),
    /** The nights there were, the latest first, each with what it made, which two it tied and why, and whether it was taken back. */
    nights: (owner: Owner) =>
      inTurn(owner, async (its) => {
        const { memory, taskKey } = its, nights = await nightsOf(its), made = nights.length ? await memory.entries({ taskKey, kind: 'dream' }) : [], tied = [...new Set(nights.flatMap(({ links }) => links.flat()))]
        const texts = new Map((tied.length ? await memory.entries({ taskKey, ids: tied }) : []).map(({ id, content = '' }) => [id, content])), ties = tied.length ? await memory.ties(tied, ['reminds-of']) : []
        return nights.map(({ links, ...one }) => ({
          ...one, made: made.filter((dream) => dreamOf(dream)?.id === one.id).map((dream) => remembered(its, dream)),
          links: links.flatMap(([from, to]) => { const { note } = ties.find((tie) => tie.from === from && tie.to === to) ?? {}; return note === undefined || one.undone ? [] : [{ text: note, between: [texts.get(from!) ?? '', texts.get(to!) ?? ''] }] })
        }))
      }),
    /** Takes a whole night back, and all that was made of it since. What it had put to an end holds again. */
    undoNight: (owner: Owner, night: number): Promise<boolean> => inTurn(owner, (its) => undoNight(its, night)),

    namesIn,
    /** Whoever is gone for good takes all of it along. A file that was there before they came stays as it is. */
    forget: (owner: Owner): Promise<number> => { const its = home(owner); return after(its, () => its.memory.forget(its.taskKey)) },
    async close(): Promise<void> {
      await Promise.all(going.values())
      close()
    }
  }
}
export type Memories = ReturnType<typeof openMemories>

/** What has to be known of one beside its words, or it would be taken for more than it is. */
const remarkOf = (one: MemoryItem, whose?: string): string | undefined => {
  const { from = whose, told } = one.metadata ?? {}
  return [from && `${from} said so, and not the person`, dreamOf(one)?.hunch ? 'only a guess of yours' : one.kind === 'feeling' ? 'how it was for you' : one.kind === 'said' && `in these very words${told ? `, to ${told}` : ''}`].filter(Boolean).join('; ') || undefined
}
export const record = (value: unknown) => (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
