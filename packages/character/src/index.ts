// What a companion remembers, for as long as they are there, and what is known in a project by everybody who works in it. The two are kept apart: whoever
// never worked in a project has nothing of it. All of it is in lyntai, with what took the place of what and why: see ./memory.ts.
//
// A companion has a page with them everywhere, which has room for so much. What has left it is told to them again when somebody speaks of it. What was said to
// them and by them is kept in its own words, and what they went through: see ./said.ts. What matters of it they write on the page as
// it comes up. With what they note what is not settled, and look through all of this by themselves, is in ./tools.ts, and which file it is in in ./places.ts. Where the
// person wants it, a model dreams over it at night: see ./night.ts.
//
// Here is only kept and found. What has to do with some words is told with whose word it is, of which day and what became of it, to whoever remembers it. What they say of
// it, and to whom, is theirs to judge, and that something is not to be passed on is remembered as anything else is.
//
// It knows nothing of Orca, nor of any maker's agent. Who asks here is apps/host/src/companions.ts and projects.ts.
import type { Tool } from 'lyntai'
import { readMatter } from 'lyntai/matters'
import { dayOf, inTime, lineOf, whenOf, type Entry } from './memory.ts'
import { dreamOf, nightsOf, openNight, undoNight, unread, type Given } from './night.ts'
import { namesIn, NIGHT, openPlaces, PERSON, SELF, type Its, type Owner, type Place } from './places.ts'
import { hear, laterOf, othersIn, unhear, type Line, type Talk, type Work } from './said.ts'
import { alike, says, sureOf } from './sure.ts'
import { asksOthers, ownTools, projectTools, type Known } from './tools.ts'

export type { Tool }
export type { Asked, Given, Night } from './night.ts'
export { keepBefore, NIGHT, PERSON, SELF } from './places.ts'
export type { Named, Owner, Place } from './places.ts'
export type { Line, Talk, Work } from './said.ts'
export type { Known, Paper } from './tools.ts'
/** One thing remembered, in one sentence. `date` is when it was said, as `YYYY-MM-DD`, and `from` who said it, where that was not the person themself. */
export type Fact = { text: string; date?: string | null | undefined; from?: string | null | undefined }
/** What one is: something kept as it was told, what a dream made out of several, what is not settled yet, or what they went through. */
export type Is = 'fact' | 'dream' | 'matter' | 'lived'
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
}
/** A piece of work that is over: what it was, what was wanted of it, how it came out and what they said to that. */
export type Lived = Work & { id: string; at: Date; text: string; talk?: string | undefined; title?: string | undefined; outcome?: string | undefined; wanted?: string | undefined; with?: string | undefined }
/** What something came of: words that were said, with the conversation they stand in and the row there, or what was kept. */
export type Source = { id: number; isSaid: boolean; text: string; by: string; at: Date; talk?: string; line?: string; title?: string | undefined }
/** Something to be remembered, in place of those it replaces, and why. `sources` are what it came of, by number. */
type New = Fact & { by: string; always?: boolean | undefined; why?: string | undefined; replaces?: readonly number[] | undefined; sources?: readonly number[] | undefined }

/** As many of what is not on the page come with somebody's words, and as much of what is known in a project. */
const BROUGHT = { limit: 3, among: 24, characters: 1500 }
const COMES = { limit: 20, characters: 6000 }
/** So much is on a page. Over that the oldest make way. */
const PAGE = { lines: 60, characters: 8000 }
/** The most characters that are told every time in a project. More is refused when it is to be kept, and nothing that was kept is ever left out. */
const ALWAYS = 8000
/** What was said so lately is not looked up in the conversation it was said in. */
const JUST = 3_600_000
const DAY = 86_400_000
/** What is not settled is brought up again after so long, and where nobody speaks to them not before nine on its day. */
const QUIET = 3 * DAY, MORNING = 9 * 3_600_000
/** After so long what has no day is brought up by itself as well. So many come at once. */
const LONG = 7 * DAY, DUE = 10
/** No more are told of what something came of. */
const SOURCES = 40

export const SCOPE = 'kept'
const isAlways = ({ grade }: Pick<Entry, 'grade'>) => grade === 'authoritative'
const KINDS: Record<string, Is> = { dream: 'dream', lived: 'lived' }
/** What was said is none of what is remembered of it. Something that is not settled is known by what lyntai notes for it, also once it is over. */
export const isOf = ({ kind = '', derived, recheck }: Pick<Entry, 'kind' | 'derived' | 'recheck'>): Is | undefined => (kind === 'said' ? undefined : recheck?.startsWith('open-matter') ? 'matter' : (KINDS[kind] ?? (derived ? 'dream' : 'fact')))
/** The day something that is not settled is to be brought up again, where it has one. */
export const opensOf = ({ recheck }: Pick<Entry, 'recheck'>): Date | undefined => readMatter({ recheck } as Parameters<typeof readMatter>[0])?.from

export type Options = {
  /** The name lyntai has for whose it is, in the file of all. */
  taskOf?: ((owner: Owner) => string) | undefined
  /** Where somebody's memory is, where that is in a file of its own. */
  placeOf?: ((owner: Owner) => Place | undefined) | undefined
  now?: (() => Date) | undefined
}
export function openMemories(file: string, { taskOf = (owner) => owner, placeOf = () => undefined, now = () => new Date() }: Options = {}) {
  const { home, of, close } = openPlaces(file, { taskOf, placeOf, now })
  const inTurn = async <T,>(owner: Owner, step: (its: Its) => Promise<T>): Promise<T> => { const its = of(owner); return its.inTurn(() => step(its)) }

  /** `whose` is somebody else's whose word it is made of. */
  function remembered({ sideOf }: Its, one: Entry, whose?: string): Remembered {
    const { id, content, note, written, validity, metadata, from, confirmed } = one, is = isOf(one)!, isOpen = is === 'matter' && !validity.end, { project, outcome, wanted, with: whom } = metadata, dream = dreamOf(one)
    const about = Object.fromEntries(Object.entries({ project, outcome, wanted, with: whom }).filter(([, one]) => one)) as Record<string, string>
    return {
      id, is, text: content, date: dayOf(whenOf(one)), always: isAlways(one), by: is === 'dream' ? NIGHT : sideOf(one.by), from: metadata.from ?? whose, since: validity.from ?? written, until: validity.end, replacedBy: validity.supersededBy, why: validity.endedReason ?? note ?? dream?.reason, of: from,
      ...(dream?.isGuess && { isGuess: true }), ...(isOpen && { opens: opensOf(one), raised: confirmed }), ...(Object.keys(about).length > 0 && { about }), ...(metadata.worked && { isBare: true })
    }
  }
  /** Of all that is and was kept, those that hold or all. */
  function all(its: Its, { isPast = true } = {}): Remembered[] {
    const { memory } = its, entries = memory.entries({ not: 'said' }, (one) => isOf(one) !== undefined && (isPast || memory.holds(one))), sources = new Map(memory.entries({ ids: entries.flatMap(({ derived, from }) => (derived ? from : [])) }).map((one) => [one.id, one]))
    return entries.map((one) => remembered(its, one, one.derived ? othersIn(its, one.from.map((id) => sources.get(id))) : undefined))
  }
  /** What a line on a page, or something that was learned, can be the same as, or take the place of. */
  const known = (its: Its): Remembered[] => all(its, { isPast: false }).filter(({ is }) => is === 'fact' || is === 'dream')

  /** The same words are one thing remembered, whoever says them. `held` is what holds until then. */
  async function put({ memory, nameOf }: Its, held: readonly Remembered[], { text, date, by, from, always, why, replaces = [], sources = [] }: New): Promise<void> {
    const today = now(), said = new Date(`${date}T12:00`), same = held.find((one) => one.text === text)
    // Said by the person as well it is their word from then on, and takes the place of what a dream had made in the same words.
    const there = same && by === PERSON && same.is !== 'fact' ? undefined : same, replaced = same && !there ? [...replaces.filter((id) => id !== same.id), same.id] : [...replaces]
    if (there) {
      const entry = memory.one(there.id)!, isTheirs = by === PERSON && there.by !== PERSON, isOwn = !!entry.metadata.from && !from
      if (always || isTheirs || isOwn) await memory.amend(entry, { ...(isTheirs && { by: nameOf(PERSON) }), ...(isOwn && { from: undefined }) }, always ? 'authoritative' : undefined)
      for (const id of replaces) if (id !== there.id) await memory.end(id, why || by, there.is === 'fact' ? there.id : undefined)
      return
    }
    // It holds from now on, whatever day it is said to be of: the same words can have held until a moment ago.
    await memory.write({
      scope: SCOPE, content: text, by: nameOf(by), grade: always ? 'authoritative' : 'associative', holdsFrom: today, from: [...sources], ...(from && { metadata: { from } }), ...(date === dayOf(today) || Number.isNaN(said.getTime()) ? {} : { at: said }),
      ...(replaced.length ? { replaces: replaced, why } : { note: why || undefined })
    })
  }
  /** Refuses what there is no room for among what is told every time. */
  function fits(held: readonly Remembered[], { text, replaces = [] }: Pick<New, 'text' | 'replaces'>): void {
    const others = held.filter((one) => one.always && one.text !== text && !replaces.includes(one.id))
    if (others.reduce((sum, one) => sum + one.text.length, text.length) > ALWAYS) throw new Error(`There is no room left for what is told every time, and ${others.length} are already. Put several into one that takes their place, or keep this one to be found when it comes up.`)
  }
  /** What was kept of something like these words and holds no more. */
  const ended = ({ memory }: Its, words: string): Promise<Entry[]> => memory.recallKept(words, { limit: BROUGHT.among, validity: 'history', where: ({ validity: { end } }) => !!end && end <= now() })
  /** What is not settled and can be brought up now: its day has come and it has not been since, or it was left alone for long enough. */
  function openIn({ memory }: Its): Entry[] {
    const turnOf = (one: Entry) => (one.confirmed ?? opensOf(one))?.getTime() ?? Infinity, at = now().getTime()
    return memory.entries({ not: 'said' }, (one) => isOf(one) === 'matter' && memory.holds(one)).filter((one) => { const opens = opensOf(one)?.getTime() ?? 0, raised = one.confirmed?.getTime(); return opens <= at && (raised === undefined || opens > raised || raised + QUIET <= at) })
      .sort((one, other) => Number(!!one.confirmed) - Number(!!other.confirmed) || turnOf(one) - turnOf(other) || one.id - other.id).slice(0, DUE)
  }
  /** What has to be known of one beside its words, or it would be taken for more than it is. */
  function remarkOf(its: Its, one: Entry): string | undefined {
    const { from = one.derived ? othersIn(its, its.memory.entries({ ids: one.from })) : undefined, told } = one.metadata
    return [from && `${from} said so, and not the person`, dreamOf(one)?.isGuess ? 'only a guess of yours' : one.kind === 'said' && `in these very words${told ? `, to ${told}` : ''}`].filter(Boolean).join('; ') || undefined
  }

  return {
    /** The page was changed. What went as something about the same came was replaced by it, and what only went holds no longer. With `corrects` it is known
     *  what the one that came takes the place of, and why. `talk` is where it was said. `source` is who had a part in
     *  it beside the person. What somebody else says puts an end to nothing but what is somebody else's word: all else only left the page. */
    changed: (owner: Owner, { added, removed, by, source, corrects, talk }: { added: readonly Fact[]; removed: readonly Fact[]; by: string; source?: string | undefined; corrects?: { id: number; why?: string | undefined } | undefined; talk?: string | undefined }): Promise<void> =>
      inTurn(owner, async (its) => {
        const { memory, sideOf, otherOf } = its, held = known(its), isIn = (facts: readonly Fact[], text: string) => facts.some((one) => one.text === text), news: New[] = []
        const gone = new Map(held.flatMap((one) => (isIn(removed, one.text) && !isIn(added, one.text) ? [[one.id, one] as const] : [])))
        const heard = talk === undefined ? [] : memory.entries({ metadata: { talk, kind: 'said' } }, (one) => sideOf(one.by) !== SELF), others = heard.filter((one) => sideOf(one.by) !== PERSON), isOne = new Set(others.map((one) => one.by)).size === 1
        // Where nobody but the person spoke in this conversation, it was in another one at the same time.
        if (source && (talk === undefined || others.length)) for (const [id, { from }] of gone) if (!from) gone.delete(id)
        /** What whoever a line is from last said there is what it came of, and the words of nobody else. */
        const cameOf = (from: string | null | undefined) => (from ? (others.findLast((one) => one.by === otherOf(from)) ?? (isOne ? others.at(-1) : undefined)) : heard.findLast((one) => sideOf(one.by) === PERSON))
        for (const [at, { text, date, from }] of added.entries()) {
          const said = at === 0 && held.some(({ id }) => id === corrects?.id) ? corrects : undefined
          // Only the likeliest: a few words in common are enough to be named there. What a dream made is not named there at all.
          const likely = said || !gone.size || isIn(held, text) ? [] : [...(await memory.engine.findUpdates({ taskKey: memory.task, scope: SCOPE, content: text }, 5)).flatMap(({ item: { reference } }) => { const one = gone.get(Number(reference.id)); return one?.is === 'fact' ? one.id : [] }), ...[...gone.values()].filter((one) => one.is !== 'fact' && alike(one.text, text)).map(({ id }) => id)]
          const [id = said?.id] = likely
          if (id !== undefined) gone.delete(id)
          const its = cameOf(from)
          news.push({ text, date, by, from, why: said?.why, replaces: id === undefined ? [] : [id], sources: its ? [its.id] : [] })
        }
        await memory.change(async () => {
          for (const one of news) await put(its, held, one)
          for (const id of gone.keys()) await memory.end(id, by)
        })
      }),

    /** What is to go off a page that is too full: the oldest of it, and nothing the person wrote, by whom it is said or that has no day. It holds as before, and is told again when
     *  somebody speaks of it. So what is not known here stays. */
    crowded: (owner: Owner, page: readonly Fact[]): Promise<string[]> =>
      inTurn(owner, async (its) => {
        let lines = page.length, characters = page.reduce((sum, { text }) => sum + text.length, 0)
        const isFull = () => lines > PAGE.lines || characters > PAGE.characters
        if (!isFull()) return []
        const theirs = new Set(known(its).flatMap(({ text, by }) => (by === PERSON ? [] : text))), off: string[] = []
        for (const { text, date } of page.toSorted((one, other) => (one.date ?? '').localeCompare(other.date ?? ''))) {
          if (!isFull()) break
          if (!date || !theirs.has(text)) continue
          off.push(text)
          lines--, characters -= text.length
        }
        return off
      }),

    /** Keeps what was said in a conversation, in its own words, once each, and gives back the name that goes under. What is there already stays as it is. */
    hears: (owner: Owner, talk: Talk): Promise<string | undefined> => inTurn(owner, (its) => its.memory.change(() => hear(its, talk))),
    /** What was said in a conversation is gone from it, but for these lines. It is gone here as well, wherever they remembered while it was said. */
    unhears: async (owner: Owner, talk: string, stay?: readonly Line[]): Promise<void> => {
      for (const its of [of(owner), home(owner)]) await its.inTurn(() => its.memory.change(() => unhear(its, talk, stay)))
    },
    /** Keeps what they went through once it is over, whatever project it was in. */
    lived: (owner: Owner, { id, at, text, talk, title, project, folder, outcome, wanted, with: whom }: Lived): Promise<void> =>
      inTurn(owner, async ({ memory, nameOf }) => {
        const metadata = { ...(Object.fromEntries(Object.entries({ talk, project, folder, outcome, wanted, with: whom }).filter(([, one]) => one)) as Record<string, string>), event: id }
        const there = memory.entries({ ids: [...memory.entries({ metadata: { event: id } }), ...memory.entries({ occurrence: id })].map(({ id }) => id) }), before = there.filter(memory.holds).map(({ id }) => id)
        // What the person has put otherwise, or taken back, is not told anew.
        if (there.some(({ content }) => content === text) || (there.length && !before.length)) return
        const story = (talk && memory.entries({ metadata: { talk } }).find((one) => one.story)?.story) || title?.trim() || undefined
        await memory.change(() => memory.write({ scope: 'lived', kind: 'lived', occurrence: id, content: text, at, by: nameOf(SELF), story, metadata, replaces: before }))
      }),
    /** That they worked in a project, and on which days. Of one where nothing is to be kept that is all there is. */
    worked: (owner: Owner, { project, folder }: Work, days: readonly Date[]): Promise<void> =>
      inTurn(owner, ({ memory, nameOf }) => memory.change(async () => {
        for (const [day, at] of new Map(days.map((at) => [dayOf(at!), at]))) {
          const occurrence = `worked/${folder}/${day}`
          if (project && folder && !memory.entries({ metadata: { event: occurrence } }).length && !memory.entries({ occurrence }).length) await memory.write({ scope: 'lived', kind: 'lived', occurrence, content: `Worked on the project ${project}`, at, by: nameOf(SELF), metadata: { project, worked: 'true', event: occurrence } })
        }
      })),
    /** What is noted of somebody beside all they remember, in our own file wherever they have their memory. */
    note: async (owner: Owner, name: string, value?: unknown): Promise<void> => { const { memory, inTurn } = home(owner); await inTurn(async () => memory.note(`daoris/${name}`, value)) },
    noted: async <T,>(owner: Owner, name: string): Promise<T | undefined> => home(owner).memory.notes<T>(`daoris/${name}`).find((one) => one.name === `daoris/${name}`)?.value,
    /** All of them that begin so, by what comes after that. */
    allNoted: async <T,>(owner: Owner, name: string): Promise<Map<string, T>> => { const begins = `daoris/${name}`; return new Map(home(owner).memory.notes<T>(begins).map(({ name, value }) => [name.slice(begins.length), value])) },

    /** What matters to these words and is neither on the page nor among what they know, in words for whoever remembers it: few, and nothing where none is sure. `ids` are
     *  what was told. Of the conversation itself, `talk`, only what was said before `since` is told, for they have the rest with them. What is not settled comes where it has to do with
     *  the words, and where these are the person's, said to them alone, also what is due by now, as `due`. */
    brings: (owner: Owner, words: string, { page, knows = new Set(), talk, since, isTheirs = true }: { page: readonly Fact[]; knows?: ReadonlySet<number> | undefined; talk?: string | undefined; since?: Date | undefined; isTheirs?: boolean | undefined }): Promise<{ text: string; ids: number[]; due: number[] }> =>
      inTurn(owner, async (its) => {
        const { memory, sideOf } = its, there = new Set(page.map(({ text }) => text)), open = openIn(its).filter(({ id }) => !knows.has(id)), spokenOf = sureOf(words, open)
        // What has its day comes back then, whatever is spoken of. What has none comes when it is spoken of, or once nobody has for long.
        const due = isTheirs ? open.filter((one) => opensOf(one) || spokenOf.includes(one) || (one.confirmed ?? one.written).getTime() < now().getTime() - LONG) : spokenOf
        // What was dreamt is often what a line on the page says already, in other words.
        const isNews = (one: Entry) => !there.has(one.content) && !(one.derived && page.some(({ text }) => says(text, one.content))) && !knows.has(one.id) && isOf(one) !== 'matter' && (talk === undefined || one.metadata.talk !== talk || (!!since && whenOf(one) < since))
        const sure = sureOf(words, [...(await memory.recallKept(words, { limit: BROUGHT.among, where: isNews })), ...(await memory.recall(words, { limit: BROUGHT.among, scope: 'said', where: (one) => one.kind === 'said' && isNews(one) }))])
        // What a dream made of some words says it all in fewer, so none of those come as well. Nor do words that something else has come of since: they were so then.
        const made = new Set(sure.flatMap(({ derived, from }) => (derived ? from : []))), later = laterOf(its, sure, sure.some(({ kind }) => kind === 'said') ? await ended(its, words) : []), told: string[] = [], ids: number[] = []
        let room = BROUGHT.characters
        for (const one of sure.filter(({ id }) => !made.has(id) && !later.has(id)).slice(0, BROUGHT.limit)) {
          const by = sideOf(one.by), line = lineOf(memory, one, { by: by === PERSON || !isOf(one) ? (by === SELF ? 'you' : by) : undefined, remark: remarkOf(its, one) })
          ids.push(one.id)
          if (line.length <= room) told.push(line), room -= line.length
        }
        const text = [told.length && ['You also remember this, which is not in MEMORY.md, each by its number:', ...told], due.length && ['Not settled yet, each by its number:', ...due.map((one) => lineOf(memory, one, { remark: dueOf(one) }))]].filter((some) => !!some).map((some) => some.join('\n')).join('\n\n')
        return { text, ids: [...ids, ...due.map(({ id }) => id)], due: isTheirs ? due.map(({ id }) => id) : [] }
      }),
    /** What is to be brought up since the morning of its day, and has not been since that day came, with nobody speaking to them. */
    dueToday: (owner: Owner): Promise<{ id: number; text: string }[]> =>
      inTurn(owner, async ({ memory }) => memory.entries({ not: 'said' }, (one) => { const opens = isOf(one) === 'matter' && memory.holds(one) && opensOf(one); return !!opens && opens.getTime() + MORNING <= now().getTime() && (!one.confirmed || one.confirmed < opens) }).map(({ id, content: text }) => ({ id, text }))),
    /** These were brought up with the person, who heard it. They are quiet for a while then. */
    raised: (owner: Owner, ids: readonly number[]): Promise<void> => inTurn(owner, async ({ memory }) => { for (const one of memory.entries({ ids })) if (isOf(one) === 'matter' && memory.holds(one)) await memory.confirm(one.id) }),

    /** Keeps something, in place of what it replaces. */
    learn: (owner: Owner, what: New): Promise<void> =>
      inTurn(owner, async (its) => {
        const held = known(its), replaces = what.replaces?.filter((id) => held.some((one) => one.id === id))
        if (what.always) fits(held, what)
        await its.memory.change(() => put(its, held, { ...what, replaces }))
      }),
    /** What is known in a project, for somebody who works there and knows these numbers of it already: all that is told every time, and what matters to these
     *  words. Where nobody can say what they know, `since` is from when on they can have been told something. `known` is what they know with that, and `gone`
     *  what does not hold any more. */
    tells: (owner: Owner, words: string, before: ReadonlySet<number> | { since: Date }): Promise<{ text: string; known: ReadonlySet<number>; gone: number[] }> =>
      inTurn(owner, async (its) => {
        const { memory, sideOf } = its, entries = memory.entries({ not: 'said' }, (one) => isOf(one) !== undefined), held = entries.filter(memory.holds), always = held.filter(isAlways)
        const known = 'since' in before ? new Set(entries.flatMap(({ id, validity: { end } }) => (end && end >= before.since ? id : []))) : before
        // As somebody would who works there: what was told lately, or together with it, comes first.
        const items = words.trim() && held.length > always.length ? await memory.recall(words, { limit: COMES.limit, lens: null, where: (one) => isOf(one) !== undefined && !isAlways(one) && !known.has(one.id) }) : []
        let room = COMES.characters
        const comes = items.filter(({ content: { length } }, at) => (length <= room || !at) && ((room -= length), true)), exact = always.filter(({ id }) => !known.has(id)), fresh = [...exact, ...comes], still = [...known].filter((id) => held.some((one) => one.id === id)), tell = (one: Entry) => lineOf(memory, one, { by: sideOf(one.by) })
        const text = [exact.length && ['This always holds here, each by its number:', ...exact.map(tell)], comes.length && ['This may have to do with it:', ...comes.map(tell)]].filter((some) => !!some).map((some) => some.join('\n')).join('\n\n')
        return { text, known: new Set([...still, ...fresh.map(({ id }) => id)]), gone: [...known].filter((id) => !still.includes(id)) }
      }),
    /** With which somebody's agent goes through all that is known in a project, adds to it and puts it right. What they say is wrong comes to its end at
     *  once: it stays as history with the reason, and the person can take it back. Without `isKept` they add nothing. */
    tools(owner: Owner, by: string, { isKept = true }: { isKept?: boolean | undefined } = {}): Tool[] {
      const its = of(owner)
      return projectTools(its, by, isKept, (what) => fits(all(its, { isPast: false }), what)).map((tool) => ({ ...tool, run: (given) => its.inTurn(() => tool.run(given)) }))
    },
    /** With which a companion goes through all that they remember, notes what is not settled, and says what does not hold any more. What is on their page they change there. `talk`
     *  is the conversation they are in: what was only just said there they know, and it would come first of all they look up. `work` is what that is about, and
     *  nothing is noted there where nothing is to be kept. `asker` is who speaks to them there just then, where that is not the person: what they note then is marked as that one's word. */
    ownTools(owner: Owner, page: () => Promise<readonly Fact[]>, { talk, work = {}, isKept = true, asker = () => undefined }: { talk?: string | undefined; work?: Work | undefined; isKept?: boolean | undefined; asker?: (() => string | undefined) | undefined } = {}): Tool[] {
      const its = of(owner), where = (one: Entry) => talk === undefined || one.kind !== 'said' || one.metadata.talk !== talk || whenOf(one).getTime() < now().getTime() - JUST
      return ownTools(its, { page, where, about: { ...(talk && { talk }), ...(work.project && { project: work.project }), ...(work.folder && { folder: work.folder }) }, isKept, asker, ended: (words) => ended(its, words) }).map((tool) => ({ ...tool, run: (given) => its.inTurn(() => tool.run(given)) }))
    },
    /** Whether something is known there that surely has to do with these words. */
    knowsOf: (owner: Owner, words: string): Promise<boolean> => inTurn(owner, async ({ memory }) => sureOf(words, await memory.recall(words, { limit: BROUGHT.among })).length > 0),
    /** With which an agent asks what is known elsewhere. */
    asksOthers: (among: () => readonly Known[]): Tool => asksOthers(among, inTurn),

    /** Holds no longer. Nothing happens where it did not any more. What a dream made and was wrong is not made again in the same words, and what it was made of is gone over once more. */
    end: (owner: Owner, id: number, why: string): Promise<boolean> =>
      inTurn(owner, async ({ memory }) => {
        const one = memory.one(id)
        if (!one || !memory.holds(one)) return false
        return memory.change(async () => { if (one.derived) unread(memory, one.from); return memory.end(id, why) })
      }),
    /** Puts something otherwise that is on no page, as somebody says it: it goes on being what it is, of the day it is of, and is brought up when it was to be. */
    reword: (owner: Owner, id: number, { text, why, by }: { text: string; why?: string | undefined; by: string }): Promise<void> =>
      inTurn(owner, async ({ memory, nameOf }) => {
        const one = memory.one(id)
        if (!one || !memory.holds(one)) throw new Error('that does not hold any more')
        // Put by the person it is nobody else's word any more, and it is not what is told anew of the same piece of work.
        const { scope, kind, recheck, story, from, metadata: { from: who, event: _, ...rest } } = one
        await memory.change(() => memory.write({ scope, kind, recheck, story, from, content: text, by: nameOf(by), at: whenOf(one), metadata: { ...rest, ...(who && by !== PERSON && { from: who }) }, replaces: [id], why }))
      }),
    /** What was put to an end, and by nothing else, holds again as it was, under another number. */
    restore: (owner: Owner, id: number): Promise<boolean> =>
      inTurn(owner, async ({ memory }) => {
        const one = memory.one(id)
        if (!one?.validity.end || one.validity.supersededBy !== undefined) return false
        await memory.change(() => memory.again(one))
        return true
      }),
    /** It was only a guess, and is right. */
    confirm: (owner: Owner, id: number): Promise<void> =>
      inTurn(owner, async ({ memory }) => {
        const one = memory.one(id)
        if (!one || !dreamOf(one)) throw new Error('no dream made that')
        await memory.amend(one, { 'dream.hunch': undefined, 'dream.confirmed': 'true' })
      }),
    /** Everything there ever was, the newest last. */
    history: (owner: Owner): Promise<Remembered[]> => inTurn(owner, async (its) => all(its)),
    /** The very words that something came of, each with where it stands: a conversation and the row in it. What was made of something that was made itself is
     *  followed to where that came from. Where that is nowhere, it is what was kept. */
    lines: (owner: Owner, ids: readonly number[]): Promise<Source[]> =>
      inTurn(owner, async ({ memory, sideOf }) => {
        const found = new Map<number, Entry>(), seen = new Set(ids)
        for (let next = [...seen]; next.length && found.size < SOURCES; ) {
          const here = memory.entries({ ids: next })
          next = []
          for (const one of here) {
            // What somebody said is in answer to something, but does not come of it.
            const from = one.kind === 'said' ? [] : one.from
            if (!from.length) found.set(one.id, one)
            for (const id of from) if (!seen.has(id)) seen.add(id), next.push(id)
          }
        }
        return inTime([...found.values()]).map((one) => { const [, talk = one.metadata.talk, line] = /^talk\/([^/]+)\/([^]+)$/.exec(one.source ?? '') ?? []; return { id: one.id, isSaid: one.kind === 'said', text: one.content, by: sideOf(one.by), at: whenOf(one), title: one.story, ...(talk && { talk }), ...(line && { line }) } })
      }),
    /** Says of everything that is there what was only noted beside it before: who said it, when, and why. */
    restate: (owner: Owner, say: (noted: Readonly<Record<string, string>>, written: Date) => { by?: string | undefined; at?: Date | undefined; note?: string | undefined }): Promise<void> =>
      inTurn(owner, ({ memory }) => memory.change(async () => {
        for (const one of memory.entries({ not: 'said' }, (one) => isOf(one) !== undefined)) { const { at, ...says } = say(one.noted, one.written); await memory.amend(one, { ...says, ...(at && { at: at.toISOString() }) }) }
      })),

    /** Begins to dream over what is new since the last night. Nothing is changed by it until it is kept. */
    night: (owner: Owner, given: Given) => inTurn(owner, (its) => openNight(its, given, now)),
    /** The nights there were, the latest first, each with what it made, which two it tied and why, and whether it was taken back. */
    nights: (owner: Owner) =>
      inTurn(owner, async (its) => {
        const { memory } = its, nights = nightsOf(memory), made = nights.length ? memory.entries({ metadata: { kind: 'dream' } }) : [], texts = new Map(memory.entries({ ids: nights.flatMap(({ links }) => links.flatMap(([from, to]) => [from, to])) }).map(({ id, content }) => [id, content]))
        return nights.map(({ id, at, by, undone, links }) => ({ id, at, by, ...(undone && { undone }), made: made.filter((one) => dreamOf(one)?.night === id).map((one) => remembered(its, one)), links: undone ? [] : links.flatMap(([from, to, text]) => (texts.has(from) && texts.has(to) ? [{ text, between: [texts.get(from)!, texts.get(to)!] }] : [])) }))
      }),
    /** Takes a whole night back, and all that was made of it since. What it had put to an end holds again. */
    undoNight: (owner: Owner, night: number): Promise<boolean> => inTurn(owner, ({ memory }) => memory.change(() => undoNight(memory, night))),

    namesIn,
    /** Whoever is gone for good takes all of it along. A file that was there before they came stays as it is. */
    forget: (owner: Owner): Promise<number> => { const { memory, inTurn } = home(owner); return inTurn(() => memory.change(memory.forget)) },
    close
  }
}
export type Memories = ReturnType<typeof openMemories>

/** Of which day something that is not settled is, where it has one. */
const dueOf = (one: Entry): string | undefined => { const opens = opensOf(one); return opens && `for ${dayOf(opens)}` }
