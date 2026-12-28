// What was said, in its own words: how it is kept, how it goes once it is said nowhere any more, and what became since of what was kept of it.
import { isOf } from './index.ts'
import { whenOf, type Entry } from './memory.ts'
import { PERSON, SELF, type Its } from './places.ts'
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
const sourceOf = (talk: string, line: string) => `talk/${talk}/${line}`
const wordsOf = (text: string) => (text.length > SAID ? `${text.slice(0, SAID * 0.7).trimEnd()} … ${text.slice(-SAID * 0.3).trimStart()}` : text.trim())

export type Spoken = Pick<Entry, 'by' | 'kind' | 'metadata'>
/** Whose word something rests on, where that is neither the person's nor whoever remembers it: what somebody else said, what a companion answered them, and what was kept of
 *  either. */
export const otherIn = ({ sideOf }: Pick<Its, 'sideOf'>, { by, kind, metadata }: Spoken): string | undefined => metadata.from ?? (kind !== 'said' ? undefined : (metadata.told ?? ([PERSON, SELF].includes(sideOf(by)) ? undefined : by)))
/** The same of what something is made of, and only where all of it is so. */
export const othersIn = (its: Pick<Its, 'sideOf'>, all: readonly (Spoken | undefined)[]): string | undefined => { const names = all.map((one) => one && otherIn(its, one)); return names.length > 0 && names.every(Boolean) ? [...new Set(names)].join('; ') : undefined }

/** Keeps each line once, and what is there already stays as it is. Gives back the name it goes under. */
export async function hear({ memory, nameOf, otherOf }: Its, { id: talk, title, story, project, folder, lines }: Talk): Promise<string | undefined> {
  // It goes on under the name it had first.
  if (!story && title?.trim()) {
    const all = memory.entries({ metadata: { talk } })
    story = all.find((one) => one.story)?.story ?? title.trim()
    for (const one of all) if (!one.story) await memory.amend(one, { story })
  }
  const known = new Map<string, number | undefined>()
  const numberOf = (line: string) => { const source = sourceOf(talk, line); if (!known.has(source)) known.set(source, memory.entries({ metadata: { source } })[0]?.id); return known.get(source) }
  for (const { id, at, by, text, to, told } of lines) {
    if (!text.trim() || numberOf(id) !== undefined) continue
    const answers = to === undefined ? undefined : numberOf(to), source = sourceOf(talk, id)
    known.set(source, await memory.write({
      scope: 'said', kind: 'said', occurrence: `${talk}/${id}`, content: wordsOf(text), at, by: by === 'person' ? nameOf(PERSON) : by === 'self' ? nameOf(SELF) : otherOf(by.name), source, story,
      metadata: { talk, ...(project && { project }), ...(folder && { folder }), ...(told && { told: otherOf(told) }) }, ...(text.length > SAID && { note: 'a part is left out' }), ...(answers !== undefined && { from: [answers] })
    }))
  }
  return story
}

/** Lets go of what was said in a conversation and is not there any more: all of it, but for the rows that `stay` and what has the words of one of them. What they noted of it
 *  stays, as a page does, and what a dream made of it goes along. */
export async function unhear({ memory }: Its, talk: string, stay: readonly Line[] = []): Promise<void> {
  const rows = new Set(stay.map(({ id }) => sourceOf(talk, id))), words = new Set(stay.map(({ text }) => wordsOf(text)))
  const gone = memory.entries({ metadata: { talk, kind: 'said' } }, ({ source = '', content }) => source.startsWith(sourceOf(talk, '')) && !rows.has(source) && !words.has(content))
  if (!gone.length) return
  await memory.drop(gone.map(({ id }) => id))
  // What is left goes on being one conversation, whichever part of it went.
  const left = memory.entries({ metadata: { talk } }).map(({ id }) => id).sort((one, other) => one - other)
  for (const [at, id] of left.entries()) if (at) memory.tie(left[at - 1]!, id, 'precedes-in-thread', 'follows-in-thread', false)
}

/** What was kept of the same words since and holds no more, for each of these that has any: the words themselves are as they were said, and what they say is not so any
 *  longer. Known by what was written down as coming of them, and of words that were said also by saying the same as one of `ended`. That a night was wrong about
 *  something says nothing of the words. */
export function laterOf({ memory }: Its, items: readonly Entry[], ended: readonly Entry[] = []): Map<number, Entry> {
  const roots = new Map(items.map(({ id, from }) => [id, new Set([id, ...from])])), ties = memory.ties([...roots.values()].flatMap((ids) => [...ids]), 'led-to')
  const came = new Map(memory.entries({ ids: ties.map(({ to }) => to) }).map((one) => [one.id, one]))
  const isOver = (one: Entry | undefined): one is Entry => !!one?.validity.end && isOf(one) !== undefined && (!one.derived || one.validity.supersededBy !== undefined)
  // What holds again in the same words is not over, nor is what had taken its place for a time anything that became of it.
  const contentsOf = (one: Entry) => [one, ...memory.earlier(one)].map(({ content }) => content), isAgain = (content: string) => memory.entries({ content }, (one) => isOf(one) !== undefined && memory.holds(one)).length > 0
  return new Map(items.flatMap((item) => {
    const isSaid = item.kind === 'said', since = isSaid ? whenOf(item) : item.written
    const over = [...ties.flatMap(({ from, to }) => (roots.get(item.id)!.has(from) && to !== item.id ? came.get(to) : undefined) ?? []), ...(isSaid ? ended.filter((one) => alike(one.content, item.content)) : [])].filter((one) => isOver(one) && one.validity.end! > since && !contentsOf(one).some(isAgain))
    const [last] = over.sort((one, other) => other.validity.end!.getTime() - one.validity.end!.getTime())
    return last ? [[item.id, last] as const] : []
  }))
}
