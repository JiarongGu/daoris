// What a companion remembers, for as long as they are there, and what is known in a project by everybody who works in it. The two are kept apart: whoever
// never worked in a project has nothing of it. All of it is in lyntai, with what took the place of what and why.
//
// A companion has a page with them everywhere, which has room for so much. What has left it is told to them again when somebody speaks of it. What was said to
// them and by them is kept in its own words, with what they went through, how that was for them, and what is not settled yet. At night a model goes over what is
// new: see ./night.ts. What an agent has to look through all of this by itself is in ./tools.ts.
//
// It knows nothing of Orca, nor of any maker's agent. Who asks here is apps/host/src/companions.ts and projects.ts.
import { dayOf, inTime, openMemory, whenOf, type Amendment, type Changes, type Memory, type MemoryItem, type Tool, type Where } from 'lyntai'
import { dreaming, dreamOf } from 'lyntai/dreaming'
import { feelings } from 'lyntai/feelings'
import { matterOf, openMatters, tellMatters, type Matters } from 'lyntai/matters'
import { tellItems } from 'lyntai/telling'
import { readingTools, writingTools } from 'lyntai/tools'
import { existsSync, renameSync, rmSync } from 'node:fs'
import { backup, DatabaseSync } from 'node:sqlite'
import { nightsOf, openNight, undoNight, type Given } from './night.ts'
import { alike, sureOf } from './sure.ts'
import { asksOthers, ownTools, type Known } from './tools.ts'

export type { Tool }
export type { Asked, Given, Going, Night } from './night.ts'
export type { Known, Paper } from './tools.ts'
/** Whose memory it is. */
export type Owner = `companion/${string}` | `project/${string}`
/** Where somebody's memory is, where that is not under their own name in the file of all: a file that was there before, and the names it has there. */
export type Place = { file: string; task: string; engine?: string | undefined }
/** One thing remembered, in one sentence. `date` is when it was said, as `YYYY-MM-DD`. */
export type Fact = { text: string; date?: string | null | undefined }
/** What one is: something kept as it was told, what a night noted of one thing that was said or made out of several, what is not settled yet, how something was for
 *  them, or what they went through. */
export type Is = 'fact' | 'note' | 'dream' | 'matter' | 'feeling' | 'lived'
/** Something remembered, with all that is known of it. `always` is told every time, and not only when it comes up. `why` is why it was kept, or holds no
 *  longer, where that was said. */
export type Remembered = {
  id: number; is: Is; text: string; date: string; always: boolean; by: string; since: Date; until?: Date | undefined; replacedBy?: number | undefined; why?: string | undefined
  /** What it was made of or came from, by number. Of what was said, `lines` has the words. */
  of: number[]
  /** Only a guess, that nothing says in full. */
  isGuess?: true | undefined
  /** From when on it is to be brought up, and when it last was. */
  opens?: Date | undefined
  raised?: Date | undefined
  /** Of what they went through: in which project, and how it came out. */
  about?: Readonly<Record<string, string>> | undefined
}
/** One thing that was said, by the person, by the companion or by somebody of that name, and in answer to which other. */
export type Line = { id: string; at: Date; by: 'person' | 'self' | { name: string }; text: string; to?: string | undefined }
export type Talk = { id: string; title?: string | undefined; project?: string | undefined; lines: readonly Line[] }
/** A piece of work that is over: what it was, what was wanted of it, how it came out and what they said to that. */
export type Lived = { id: string; at: Date; text: string; talk?: string | undefined; title?: string | undefined; project?: string | undefined; outcome?: string | undefined; wanted?: string | undefined; with?: string | undefined }
/** What something came of: words that were said, with the conversation they stand in and the row there, or what was kept. */
export type Source = { id: number; isSaid: boolean; text: string; by: string; at: Date; talk?: string; line?: string; title?: string | undefined }
/** Something to be remembered, in place of those it replaces, and why. */
type New = Fact & { by: string; always?: boolean | undefined; why?: string | undefined; replaces?: readonly number[] | undefined; from?: readonly number[] | undefined }

/** As many of what is not on the page come with somebody's words, and as much of what is known in a project. */
const BROUGHT = { limit: 3, among: 24, characters: 1500 }
const COMES = { limit: 20, charBudget: 6000 }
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
/** So much of one thing that was said is kept, its beginning and its end. All of it stands in the conversation. */
const SAID = 2400

export const PERSON = 'the person', SELF = 'they themselves', NIGHT = 'a night'
export const SCOPE = 'kept'
const isAlways = ({ grade }: Pick<MemoryItem, 'grade'>) => grade === 'authoritative'
/** With the day it was said. Where nobody says, that is the day it was written down. */
const dated = <Item extends MemoryItem>(one: Item) => ({ ...one, at: whenOf(one) })
const KINDS: Record<string, Is> = { dream: 'dream', feeling: 'feeling', lived: 'lived', note: 'note' }
/** What was said is none of what is remembered of it. Something that is not settled is known by what lyntai notes for it, also once it is over. */
export const isOf = ({ kind = '', derived, recheck }: Pick<MemoryItem, 'kind' | 'derived' | 'recheck'>): Is | undefined => (kind === 'said' ? undefined : recheck?.startsWith('open-matter') ? 'matter' : (KINDS[kind] ?? (derived ? 'note' : 'fact')))

/** The version of lyntai that last wrote a file, as we note it there: an earlier one cannot open it any more once it was opened by this one. */
const WRITES = 3
/** Copies a file as it stands before it is opened by this version for the first time, and gives back where to. What was copied before is never written over. */
export async function keepBefore(file: string): Promise<string | undefined> {
  if (!existsSync(file)) return undefined
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    if ((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version >= WRITES) return undefined
    const copy = [`${file}.before`, `${file}.before-0.3`].find((one) => !existsSync(one))
    if (!copy) return undefined
    rmSync(`${copy}.new`, { force: true })
    // In one step: whoever writes to it meanwhile would have it begin anew each time.
    await backup(db, `${copy}.new`, { rate: 2 ** 31 - 1 })
    renameSync(`${copy}.new`, copy)
    return copy
  } finally {
    db.close()
  }
}

type Opened = { memory: Memory; book: Matters; close(): void }
/** `at` is where lyntai has whose it is: the name in this file, or another file. */
export function openMemories(file: string, at: (owner: Owner) => string | Place = (owner) => owner, { now = () => new Date() }: { now?: () => Date } = {}) {
  const files = new Map<string, Opened>()
  function opened({ file, engine }: Pick<Place, 'file' | 'engine'>): Opened {
    const key = `${engine ?? ''}|${file}`, there = files.get(key)
    if (there) return there
    const memory = openMemory(file, { now, threadKey: 'talk', apart: { feeling: true }, ...(engine && { engine }) }), db = new DatabaseSync(file)
    db.exec(`PRAGMA user_version = ${WRITES}`)
    db.close()
    const one = { memory, book: openMatters(memory, { now }), close: () => memory.close() }
    files.set(key, one)
    return one
  }
  const own = opened({ file })
  /** The memory somebody has, and their name in it. */
  function of(owner: Owner): Opened & { taskKey: string } {
    const place = at(owner)
    return typeof place === 'string' ? { ...own, taskKey: place } : { ...opened(place), taskKey: place.task }
  }
  /** What is told of one after the other, so that what is told last holds. */
  const going = new Map<Owner, Promise<unknown>>()
  function inTurn<T>(owner: Owner, step: (its: Opened & { taskKey: string }) => Promise<T>): Promise<T> {
    const done = (going.get(owner) ?? Promise.resolve()).then(() => step(of(owner)))
    going.set(owner, done.catch(() => {}))
    return done
  }

  type Its = Opened & { taskKey: string }
  const entries = ({ memory, taskKey }: Its, validity: 'current' | 'history') => memory.entries({ taskKey, validity, where: (one) => isOf(one) !== undefined })
  function remembered(one: MemoryItem): Remembered {
    const { id, content = '', by = '', note, written, validity, metadata = {}, from = [] } = one, is = isOf(one)!, matter = is === 'matter' ? matterOf(one, now()) : undefined, { project, outcome, wanted, with: whom } = metadata
    const about = Object.fromEntries(Object.entries({ project, outcome, wanted, with: whom }).filter(([, one]) => one)) as Record<string, string>
    return {
      id, is, text: content, date: dayOf(whenOf(one)), always: isAlways(one), by: is === 'dream' ? NIGHT : by, since: validity?.from ?? written, until: validity?.end, replacedBy: validity?.supersededBy, why: validity?.endedReason ?? note ?? dreamOf(one)?.reason, of: from,
      ...(dreamOf(one)?.hunch && { isGuess: true }), ...(matter && { opens: matter.opens, raised: matter.raised }), ...(Object.keys(about).length > 0 && { about })
    }
  }
  /** Without `where`, or lyntai would leave out what each came from where that is not of these. */
  const all = async (its: Its, validity: 'current' | 'history'): Promise<Remembered[]> => (await its.memory.entries({ taskKey: its.taskKey, validity })).flatMap((one) => (isOf(one) ? remembered(one) : []))
  /** What a line on a page, or something that was learned, can be the same as, or take the place of. */
  const known = async (its: Its): Promise<Remembered[]> => (await all(its, 'current')).filter(({ is }) => is === 'fact' || is === 'note' || is === 'dream')

  /** The same words are one thing remembered, whoever says them. `held` is what holds until then. */
  function put(change: Changes, taskKey: string, held: readonly Remembered[], { text, date, by, always, why, replaces = [], from }: New): void {
    const today = now(), said = new Date(`${date}T12:00`), there = held.find((one) => one.text === text)
    if (there) {
      if (always) change.amend(there.id, { taskKey, grade: 'authoritative' })
      for (const id of replaces) if (id !== there.id) change.end(id, { taskKey, ...(there.is === 'fact' && { by: there.id }), reason: why || by })
      return
    }
    // It holds from now on, whatever day it is said to be of: the same words can have held until a moment ago.
    change.remember({
      taskKey, scope: SCOPE, content: text, by, grade: always ? 'authoritative' : 'associative', validFrom: today, ...(from?.length && { from: [...from] }), ...(date === dayOf(today) || Number.isNaN(said.getTime()) ? {} : { at: said }),
      ...(replaces.length ? { supersedes: [...replaces], ...(why ? { reason: why } : {}) } : why ? { note: why } : {})
    })
  }
  /** Refuses what there is no room for among what is told every time. */
  function fits(held: readonly Remembered[], { text, replaces = [] }: Pick<New, 'text' | 'replaces'>): void {
    const others = held.filter((one) => one.always && one.text !== text && !replaces.includes(one.id))
    if (others.reduce((sum, one) => sum + one.text.length, text.length) > ALWAYS) throw new Error(`There is no room left for what is told every time, and ${others.length} are already. Put several into one that takes their place, or keep this one to be found when it comes up.`)
  }
  /** What a night made and was wrong is not made again in the same words, and what it was made of is gone over once more. */
  async function over({ memory, taskKey }: Its, id: number, why: string): Promise<boolean> {
    const [one] = await memory.entries({ taskKey, ids: [id], validity: 'current' })
    if (!one) return false
    if (!dreamOf(one)) return memory.end(id, { taskKey, reason: why })
    await dreaming(memory, { ask: async () => '' }).judge(id, { taskKey, outcome: 'wrong', reason: why })
    return true
  }

  return {
    /** The page was changed. What went as something about the same came was replaced by it, and what only went holds no longer. With `corrects` it is known
     *  what the one that came takes the place of, and why. `line` is what was said as it was changed. */
    changed: (owner: Owner, { added, removed, by, corrects, talk }: { added: readonly Fact[]; removed: readonly Fact[]; by: string; corrects?: { id: number; why?: string | undefined } | undefined; talk?: string | undefined }): Promise<void> =>
      inTurn(owner, async (its) => {
        const { memory, taskKey } = its, held = await known(its), isIn = (facts: readonly Fact[], text: string) => facts.some((one) => one.text === text), news: New[] = []
        const gone = new Map(held.flatMap((one) => (isIn(removed, one.text) && !isIn(added, one.text) ? [[one.id, one] as const] : []))), from = talk === undefined ? [] : lastIn(await memory.entries({ taskKey, metadata: { talk } }))
        for (const [at, { text, date }] of added.entries()) {
          const said = at === 0 && held.some(({ id }) => id === corrects?.id) ? corrects : undefined
          // Only the likeliest: a few words in common are enough to be named there. What a night made is not named there at all.
          const likely = said || !gone.size || isIn(held, text) ? [] : [...(await memory.findUpdates({ taskKey, scope: SCOPE, content: text }, 5)).flatMap(({ item: { id } }) => (gone.has(id) ? id : [])), ...[...gone.values()].filter((one) => one.is !== 'fact' && alike(one.text, text)).map(({ id }) => id)]
          const [id = said?.id] = likely
          if (id !== undefined) gone.delete(id)
          news.push({ text, date, by, why: said?.why, replaces: id === undefined ? [] : [id], from })
        }
        await memory.change((change) => {
          for (const one of news) put(change, taskKey, held, one)
          for (const id of gone.keys()) change.end(id, { taskKey, reason: by })
        })
      }),

    /** Keeps what was said in a conversation, in its own words, once each. What is there already stays as it is. */
    hears: (owner: Owner, { id: talk, title, project, lines }: Talk): Promise<void> =>
      inTurn(owner, async ({ memory, taskKey }) => {
        const metadata = { talk, ...(project && { project }) }
        await memory.change((change) => {
          const all = change.entries({ taskKey, metadata: { talk } }), there = new Map(all.map(({ occurrence, id }) => [occurrence, id])), keyOf = (line: string) => `${talk}/${line}`
          // It goes on under the name it had first. What a night made of its words would be out of date with another.
          const story = all.find((one) => one.story)?.story ?? (title?.trim() || undefined)
          for (const one of story ? all : []) if (!one.story && !change.derivedFrom([one.id]).length) change.amend(one.id, { taskKey, story })
          for (const { id, at, by, text, to } of lines) {
            const occurrence = keyOf(id), answers = to === undefined ? undefined : there.get(keyOf(to))
            if (there.has(occurrence) || !text.trim()) continue
            const isCut = text.length > SAID, content = isCut ? `${text.slice(0, SAID * 0.7).trimEnd()} … ${text.slice(-SAID * 0.3).trimStart()}` : text.trim()
            there.set(occurrence, change.remember({
              taskKey, scope: 'said', kind: 'said', occurrence, content, at, by: by === 'person' ? PERSON : by === 'self' ? SELF : by.name, source: `talk/${talk}/${id}`, metadata, ...(story && { story }), ...(isCut && { note: 'a part is left out' }), ...(answers !== undefined && { from: [answers] })
            }))
          }
        })
      }),
    /** Keeps what they went through once it is over, whatever project it was in. */
    lived: (owner: Owner, { id, at, text, talk, title, project, outcome, wanted, with: whom }: Lived): Promise<void> =>
      inTurn(owner, async ({ memory, taskKey }) => {
        const about = Object.fromEntries(Object.entries({ talk, project, outcome, wanted, with: whom }).filter(([, one]) => one)) as Record<string, string>
        const there = await memory.entries({ taskKey, occurrence: id }), before = there.filter(({ validity }) => !validity?.end).map(({ id }) => id)
        // What the person has put otherwise, or taken back, is not told anew.
        if (there.some(({ content }) => content === text) || (there.length && !before.length)) return
        const story = (talk && (await memory.entries({ taskKey, metadata: { talk } })).find((one) => one.story)?.story) || title?.trim()
        await memory.remember({ taskKey, scope: 'lived', kind: 'lived', occurrence: id, content: text, at, by: SELF, metadata: about, ...(before.length && { supersedes: before }), ...(story && { story }), ...(project && { foundBy: [project] }) })
      }),
    /** Up to when a conversation was heard, or nothing where it never was. */
    heard: (owner: Owner, talk: string): Promise<Date | undefined> => inTurn(owner, async ({ memory, taskKey }) => (await memory.entries({ taskKey, metadata: { talk } })).map(whenOf).sort((one, other) => other.getTime() - one.getTime())[0]),
    note: (owner: Owner, name: string, value?: unknown): Promise<void> => inTurn(owner, ({ memory, taskKey }) => memory.note(taskKey, `daoris/${name}`, value)),
    noted: <T,>(owner: Owner, name: string): Promise<T | undefined> => inTurn(owner, async ({ memory, taskKey }) => (await memory.notes<T>(taskKey, `daoris/${name}`)).find((one) => one.name === `daoris/${name}`)?.value),

    /** What matters to these words and is neither on the page nor among what they know, in words for whoever remembers it: few, and nothing where none is sure. What
     *  is due comes with it, and is not brought up again for a while. `ids` are what was told. */
    brings: (owner: Owner, words: string, { page, knows = new Set(), talk }: { page: readonly Fact[]; knows?: ReadonlySet<number> | undefined; talk?: string | undefined }): Promise<{ text: string; ids: number[] }> =>
      inTurn(owner, async (its) => {
        const { memory, book, taskKey } = its, there = new Set(page.map(({ text }) => text)), open = await book.due({ taskKey, quietDays: QUIET }), spokenOf = sureOf(words, open)
        // What has its day comes back then, whatever is spoken of. What has none comes when it is spoken of, or once nobody has for long.
        const due = open.filter((one) => one.opens || spokenOf.includes(one) || (one.raised ?? one.written).getTime() < now().getTime() - LONG)
        // What she keeps and what was said are looked for apart: a day of talk has the same words many times over, and would leave no room for what came of it.
        const isNews = (one: Parameters<Where>[0]) => !there.has(one.content) && !knows.has(one.id) && isOf(one) !== 'matter' && (talk === undefined || one.metadata?.talk !== talk)
        const items = (await Promise.all([true, false].map((isSaid) => memory.recall({ taskKey, query: words, lens: 'lookup', derived: 'itself', detail: 'full', limit: BROUGHT.among, where: (one) => (one.kind === 'said') === isSaid && isNews(one) })))).flatMap(({ items }) => items)
        // What a night made of some words says it all in fewer, so none of those come as well.
        const sure = sureOf(words, items), made = new Set((sure.length ? await memory.entries({ taskKey, ids: sure.flatMap((one) => (one.derived ? one.id : [])) }) : []).flatMap(({ from = [] }) => from)), chosen = sure.filter(({ id }) => !made.has(id)).slice(0, BROUGHT.limit)
        // Looked for by themselves they do not tell what they came of.
        const whole = new Map((chosen.length ? await memory.entries({ taskKey, ids: chosen.map(({ id }) => id) }) : []).map((one) => [one.id, one])), few = chosen.map((one) => ({ ...one, from: whole.get(one.id)?.from }))
        const felt = few.length ? await feelings(memory).beside({ taskKey, items: [...few, ...few.flatMap(({ from = [] }) => from.map((id) => ({ id })))], limit: 1 }) : []
        for (const one of due) await book.raised(one)
        const told = tellItems([...few, ...felt].map((one) => ({ ...dated(one), ...(one.by === PERSON || !isOf(one) ? { by: one.by === SELF ? 'you' : one.by } : { by: undefined }), grade: 'associative' as const })), { characters: BROUGHT.characters, headings: { recalled: 'You also remember this, which is not in MEMORY.md, each by its number:' }, remark: (one) => remarkOf(one) }).text
        return { text: [told, tellMatters(due, 'Not settled yet. Bring up now what it is time for, by yourself and in a few words, and leave the rest:')].filter(Boolean).join('\n\n'), ids: [...few, ...felt, ...due].map(({ id }) => id) }
      }),
    /** What is to be brought up since the morning of its day, and has not been since that day came, with nobody speaking to them. It counts as brought up once
     *  `bring` has seen to it, and is there the next time where that came to nothing. */
    dueToday: (owner: Owner, bring: (due: { id: number; text: string }[]) => Promise<unknown>): Promise<void> =>
      inTurn(owner, async ({ book, taskKey }) => {
        const due = (await book.all({ taskKey })).filter(({ opens, raised }) => opens && opens.getTime() + MORNING <= now().getTime() && (!raised || raised < opens))
        if (!due.length) return
        await bring(due.map(({ id, content = '' }) => ({ id, text: content })))
        for (const one of due) await book.raised(one)
      }),

    /** Keeps something, in place of what it replaces. */
    learn: (owner: Owner, what: New): Promise<void> =>
      inTurn(owner, async (its) => {
        const held = await known(its), replaces = what.replaces?.filter((id) => held.some((one) => one.id === id))
        if (what.always) fits(held, what)
        await its.memory.change((change) => put(change, its.taskKey, held, { ...what, replaces }))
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
    /** With which a companion goes through all that they remember, notes what is not settled, and says what is. What is on their page they change there. `talk`
     *  is the conversation they are in: what was only just said there they know, and it would come first of all they look up. */
    ownTools(owner: Owner, page: () => Promise<readonly Fact[]>, talk?: string): Tool[] {
      const { memory, book, taskKey } = of(owner)
      return ownTools({ memory, book, taskKey, page, where: (one) => one.metadata?.talk !== talk || talk === undefined || whenOf(one).getTime() < now().getTime() - JUST }).map((tool) => ({ ...tool, run: (given) => inTurn(owner, () => tool.run(given)) }))
    },
    /** Whether something is known there that surely has to do with these words. */
    knowsOf: (owner: Owner, words: string): Promise<boolean> => inTurn(owner, async ({ memory, taskKey }) => sureOf(words, (await memory.recall({ taskKey, query: words, lens: 'lookup', detail: 'full', limit: BROUGHT.among })).items).length > 0),
    /** With which an agent asks what is known elsewhere. */
    asksOthers: (among: () => Promise<readonly Known[]>): Tool => asksOthers(among, (owner) => of(owner)),

    /** Holds no longer. Nothing happens where it did not any more. */
    end: (owner: Owner, id: number, why: string): Promise<boolean> => inTurn(owner, (its) => over(its, id, why)),
    /** Puts something otherwise that is on no page, as somebody says it: it goes on being what it is, of the day it is of, and is brought up when it was to be. */
    reword: (owner: Owner, id: number, { text, why, by }: { text: string; why?: string | undefined; by: string }): Promise<void> =>
      inTurn(owner, async ({ memory, book, taskKey }) => {
        const [one] = await memory.entries({ taskKey, ids: [id], validity: 'current' })
        if (!one) throw new Error('that does not hold any more')
        const { scope, kind, metadata, story, from, foundBy } = one, opens = matterOf(one, now())?.opens
        const write = { taskKey, scope, content: text, by, at: whenOf(one), supersedes: [id], ...(why && { reason: why }), ...(kind && { kind }), ...(metadata && { metadata }), ...(story && { story }), ...(from?.length && { from }), ...(foundBy?.length && { foundBy }) }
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
    confirm: (owner: Owner, id: number): Promise<void> => inTurn(owner, ({ memory, taskKey }) => dreaming(memory, { ask: async () => '' }).judge(id, { taskKey, outcome: 'confirmed' })),
    /** Everything there ever was, the newest last. */
    history: (owner: Owner): Promise<Remembered[]> => inTurn(owner, (its) => all(its, 'history')),
    /** The very words that something came of, each with where it stands: a conversation and the row in it. What was made of something that was made itself is
     *  followed to where that came from. Where that is nowhere, it is what was kept. */
    lines: (owner: Owner, ids: readonly number[]): Promise<Source[]> =>
      inTurn(owner, async ({ memory, taskKey }) => {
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
        return inTime([...found.values()]).map((one) => { const [, talk = one.metadata?.talk, line] = /^talk\/([^/]+)\/([^]+)$/.exec(one.source ?? '') ?? []; return { id: one.id, isSaid: one.kind === 'said', text: one.content ?? '', by: one.by ?? '', at: whenOf(one), title: one.story, ...(talk && { talk }), ...(line && { line }) } })
      }),
    /** Says of everything that is there what was only noted beside it before: who said it, when, and why. */
    restate: (owner: Owner, say: (noted: Readonly<Record<string, string>>, written: Date) => Pick<Amendment, 'by' | 'at' | 'note'>): Promise<void> =>
      inTurn(owner, async (its) => {
        const held = await entries(its, 'history')
        await its.memory.change((change) => { for (const { id, metadata = {}, written } of held) change.amend(id, { taskKey: its.taskKey, ...say(metadata, written) }) })
      }),

    /** Begins to go over what is new since the last night. What is on the page and not known here yet is taken down first. Nothing is changed by it until it is
     *  told what became of the page. */
    night: (owner: Owner, given: Given) =>
      inTurn(owner, async (its) => {
        const held = await known(its)
        await its.memory.change((change) => { for (const fact of given.page) put(change, its.taskKey, held, { ...fact, by: 'the page' }) })
        return openNight(its, given, { now, step: (work) => inTurn(owner, work) })
      }),
    /** The nights there were, the latest first, each with what it made and whether that was taken back. */
    nights: (owner: Owner) => inTurn(owner, async (its) => { const made = await all(its, 'history'); return (await nightsOf(its)).map(({ wrote, ended, settled, ...one }) => ({ ...one, made: made.filter(({ id }) => wrote.includes(id)), over: made.filter(({ id }) => ended.includes(id) || settled.includes(id)) })) }),
    /** Takes a whole night back, and all that was made of it since. What it had put to an end holds again. */
    undoNight: (owner: Owner, night: number): Promise<boolean> => inTurn(owner, (its) => undoNight(its, night)),

    /** Whose memories are in a file, by the names it has for them, and how many there are. Nothing is written to it. */
    async namesIn(file: string): Promise<{ engine: string; task: string; entries: number }[]> {
      const db = new DatabaseSync(file, { readOnly: true })
      try {
        const columns = (db.prepare('PRAGMA table_info(lyntai_memory_node)').all() as { name: string }[]).map(({ name }) => name)
        if (!columns.length) return []
        return db.prepare(`SELECT engine, task_key AS task, count(*) AS entries FROM lyntai_memory_node ${columns.includes('standing') ? "WHERE standing IS NULL OR standing = 'beside'" : ''} GROUP BY engine, task_key ORDER BY entries DESC`).all().map((one) => ({ ...one }) as { engine: string; task: string; entries: number })
      } finally {
        db.close()
      }
    },
    /** Whoever is gone for good takes all of it along. A file that was there before they came stays as it is. */
    forget: (owner: Owner): Promise<number> => inTurn(owner, () => { const place = at(owner); return own.memory.forget(typeof place === 'string' ? place : owner) }),
    async close(): Promise<void> {
      await Promise.all(going.values())
      for (const one of files.values()) one.close()
    }
  }
}
export type Memories = ReturnType<typeof openMemories>

/** What was last said there. */
const lastIn = (said: readonly MemoryItem[]): number[] => said.filter(({ kind, by }) => kind === 'said' && by === PERSON).slice(-1).map(({ id }) => id)
/** What has to be known of one beside its words, or it would be taken for more than it is. */
export const remarkOf = (one: MemoryItem): string | undefined => (dreamOf(one)?.hunch ? 'only a guess of yours' : one.kind === 'feeling' ? 'how it was for you' : one.kind === 'said' ? 'in these very words' : undefined)
export const record = (value: unknown) => (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
