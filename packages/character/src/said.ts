// What was said, in its own words: how it is kept, how it goes once it is said nowhere any more, and what became since of what was kept of it.
import { whenOf, type Changes, type MemoryItem } from 'lyntai'
import { dreamOf } from 'lyntai/dreaming'
import { isOf } from './index.ts'
import { NIGHTS } from './night.ts'
import { NIGHT, PERSON, SELF, type Its } from './places.ts'
import { alike } from './sure.ts'

/** The project something came up at work in, by the name the person knows it by and the one its folder is kept under. */
export type Work = { project?: string | undefined; folder?: string | undefined }
/** One thing that was said, by the person, by the companion or by somebody of that name, and in answer to which other. `told` is whom a companion said it to, where that was
 *  not the person. */
export type Line = { id: string; at: Date; by: 'person' | 'self' | { name: string }; text: string; to?: string | undefined; told?: string | undefined }
/** `story` is the name it goes under here since something of it was first heard, and `title` the one it has now. */
export type Talk = Work & { id: string; title?: string | undefined; story?: string | undefined; lines: readonly Line[] }

/** So much of one thing that was said is kept, its beginning and its end. All of it stands in the conversation. */
const SAID = 2400
const keyOf = (talk: string, line: string) => `${talk}/${line}`
const wordsOf = (text: string) => (text.length > SAID ? `${text.slice(0, SAID * 0.7).trimEnd()} … ${text.slice(-SAID * 0.3).trimStart()}` : text.trim())

export type Spoken = Pick<MemoryItem, 'by' | 'kind' | 'metadata'>
/** Whose word something rests on, where that is neither the person's nor whoever remembers it: what somebody else said, what a companion answered them, and what was kept of
 *  either. */
export const otherIn = ({ sideOf }: Pick<Its, 'sideOf'>, { by, kind, metadata }: Spoken): string | undefined => metadata?.from ?? (kind !== 'said' ? undefined : (metadata?.told ?? ([PERSON, SELF].includes(sideOf(by)) ? undefined : by)))
/** The same of what something is made of, and only where all of it is so. */
export const othersIn = (its: Pick<Its, 'sideOf'>, all: readonly (Spoken | undefined)[]): string | undefined => { const names = all.map((one) => one && otherIn(its, one)); return names.length > 0 && names.every(Boolean) ? [...new Set(names)].join('; ') : undefined }

/** Keeps each line once, and what is there already stays as it is. Gives back the name it goes under. */
export function hear(change: Changes, { taskKey, nameOf, otherOf }: Its, { id: talk, title, story, project, folder, lines }: Talk): string | undefined {
  // It goes on under the name it had first. What a night made of its words would be out of date with another.
  if (!story && title?.trim()) {
    const all = change.entries({ taskKey, metadata: { talk } })
    story = all.find((one) => one.story)?.story ?? title.trim()
    for (const one of all) if (!one.story && !change.derivedFrom([one.id]).length) change.amend(one.id, { taskKey, story })
  }
  const metadata = { talk, ...(project && { project }), ...(folder && { folder }) }, known = new Map<string, number | undefined>()
  const numberOf = (line: string) => { const key = keyOf(talk, line); if (!known.has(key)) known.set(key, change.entries({ taskKey, occurrence: key })[0]?.id); return known.get(key) }
  for (const { id, at, by, text, to, told } of lines) {
    if (!text.trim() || numberOf(id) !== undefined) continue
    const answers = to === undefined ? undefined : numberOf(to)
    known.set(keyOf(talk, id), change.remember({
      taskKey, scope: 'said', kind: 'said', occurrence: keyOf(talk, id), content: wordsOf(text), at, by: by === 'person' ? nameOf(PERSON) : by === 'self' ? nameOf(SELF) : otherOf(by.name), source: `talk/${talk}/${id}`, metadata: { ...metadata, ...(told && { told: otherOf(told) }) },
      ...(story && { story }), ...(text.length > SAID && { note: 'a part is left out' }), ...(answers !== undefined && { from: [answers] })
    }))
  }
  return story
}

/** Lets go of what was said in a conversation and is not there any more: all of it, but for the rows that `stay` and what has the words of one of them. What was kept of it
 *  stays, as a page does. Lyntai would have it go with the words it is made of, so it is put down once more by itself. */
export function unhear(change: Changes, { taskKey, nameOf }: Its, talk: string, stay: readonly Line[] = []): void {
  const rows = new Set(stay.map(({ id }) => keyOf(talk, id))), words = new Set(stay.map(({ text }) => wordsOf(text)))
  const said = change.entries({ taskKey, kind: 'said', metadata: { talk } }).filter(({ occurrence = '', content = '' }) => occurrence.startsWith(`${talk}/`) && !rows.has(occurrence) && !words.has(content))
  if (!said.length) return
  const out = new Set(said.map(({ id }) => id)), made: MemoryItem[] = []
  for (let next = [...out]; next.length; ) {
    const ids = change.derivedFrom(next).filter((id) => !out.has(id)), here = ids.length ? change.entries({ taskKey, ids }) : []
    for (const one of here) out.add(one.id), made.push(one)
    next = ids
  }
  const holds = made.filter(({ validity }) => !validity?.end).sort((one, other) => one.id - other.id), over = holds.length ? change.entries({ taskKey }).filter(({ id, validity }) => validity?.supersededBy !== undefined && !out.has(id)) : [], before = new Map(holds.map(({ id }) => [id, over.flatMap((one) => (one.validity!.supersededBy === id ? one.id : []))]))
  change.forget(taskKey, [...out])
  const now = new Map<number, number>()
  for (const { id, scope, content = '', metadata = {}, grade, story, foundBy, from = [], validity, ...one } of holds) {
    const own = Object.fromEntries(Object.entries(metadata).filter(([key]) => !key.startsWith('dream.'))), rest = from.flatMap((id) => now.get(id) ?? (out.has(id) ? [] : id)), replaced = before.get(id)!
    now.set(id, change.remember({
      taskKey, scope, content, kind: 'note', by: nameOf(NIGHT), at: whenOf(one), grade, metadata: { ...own, ...(dreamOf({ metadata })?.hunch && { guess: 'true' }) }, ...(validity?.from && { validFrom: validity.from }), ...(rest.length && { from: rest }),
      ...(story && { story }), ...(foundBy?.length && { foundBy }), ...(replaced.length && { supersedes: replaced })
    }))
  }
  // Whoever takes back the night that made them has these go.
  if (now.size) for (const { name, value } of change.notes<{ wrote: number[] }>(taskKey, NIGHTS)) if (value.wrote.some((id) => now.has(id))) change.note(taskKey, name, { ...value, wrote: value.wrote.map((id) => now.get(id) ?? id) })
}

/** What was kept of the same words since and holds no more, for each of these that has any: the words themselves are as they were said, and what they say is not so any
 *  longer. Known by what was written down as coming of them, and of words that were said also by saying the same as one of `ended`. That a night was wrong about
 *  something says nothing of the words. */
export async function laterOf({ memory, taskKey }: Its, items: readonly MemoryItem[], ended: readonly MemoryItem[] = []): Promise<Map<number, MemoryItem>> {
  const roots = new Map(items.map(({ id, from = [] }) => [id, new Set([id, ...from])])), ties = items.length ? await memory.ties([...new Set([...roots.values()].flatMap((ids) => [...ids]))], ['led-to']) : []
  const came = new Map((ties.length ? await memory.entries({ taskKey, ids: [...new Set(ties.map(({ to }) => to))] }) : []).map((one) => [one.id, one]))
  const isOver = (one: MemoryItem | undefined): one is MemoryItem => !!one?.validity?.end && isOf(one) !== undefined && (!one.derived || one.validity.supersededBy !== undefined)
  // What holds again in the same words is not over, nor is what had taken its place for a time anything that became of it.
  const contentsOf = ({ content, earlier = [] }: MemoryItem) => [content, ...earlier.map((one) => one.content)].flatMap((one) => one ?? [])
  const all = [...came.values(), ...ended].filter(isOver), again = new Set((await Promise.all([...new Set(all.flatMap(contentsOf))].map((content) => memory.entries({ taskKey, content, validity: 'current', where: (one) => isOf(one) !== undefined })))).flatMap((held) => held.map(({ content }) => content)))
  return new Map(items.flatMap((item) => {
    const isSaid = item.kind === 'said', since = isSaid ? whenOf(item) : item.written
    const over = [...ties.flatMap(({ from, to }) => (roots.get(item.id)!.has(from) && to !== item.id ? came.get(to) : undefined) ?? []), ...(isSaid ? ended.filter((one) => alike(one.content ?? '', item.content ?? '')) : [])].filter((one) => isOver(one) && !contentsOf(one).some((content) => again.has(content)) && one.validity!.end! > since)
    const [last] = over.sort((one, other) => other.validity!.end!.getTime() - one.validity!.end!.getTime())
    return last ? [[item.id, last] as const] : []
  }))
}
