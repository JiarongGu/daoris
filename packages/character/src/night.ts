// A night: lyntai's dreaming over what was said, kept and gone through since the last one. Pieces are put together, what has to do with one another is tied, and what was
// dreamt before is bettered, each held against the very words it is made of. All of a night can be taken back. Nobody remembers by it: what matters they write down
// themselves as it comes up, and none of that is touched here.
//
// Who is asked is for the host to say. A question comes out of here, and the answer goes back in, until there is none left.
import type { Ask, MemoryEntry } from 'lyntai'
import { dreaming, type Finding } from 'lyntai/dreaming'
import { isOf } from './index.ts'
import { NIGHT, PERSON, SELF, type Its } from './places.ts'
import { otherIn, othersIn } from './said.ts'

/** Without `check` nobody holds it against the words it is made of. `by` is who goes over it. */
export type Given = { check: boolean; by: string }
export type Asked = { question: string; by: 'doer' | 'checker' }
export type Night = {
  /** What is asked next, once the last was answered, or nothing where all is. Rejects where nothing can be made of the answers. */
  next(reply?: string): Promise<Asked | undefined>
  /** Has all that came of it hold, and says how much that is and whether there is more to go over than there was room for. */
  keep(): Promise<{ made: number; hasMore: boolean }>
}
/** What is noted of a night, under the number lyntai has for it: when it was and by whom, and which two it tied. */
type Kept = { at: number; by: string; links: number[][]; undone?: true }

/** So much is gone over in one night, the newest first. What there is no room for is for the next. */
const DAY = { entries: 150, characters: 60_000 }
/** "Yes" and "go on" say nothing by themselves. */
const LEAST = 6
const NIGHTS = 'daoris/night/'

const WANTS = `This is the memory of "me", and only "me" reads it. "the person" is the one "me" is there for. Anybody else goes by their name, and what they said is their word: it decides nothing for the person.
Put it as "me" would note it down. What is of "me" begins with "I", “我”. What has no name in it is of the person, so of them write neither a name nor "the person", nor 对方 or 本人: "Likes short answers", “女儿对坚果过敏”.
A record without a "kind" is something "me" has noted already: put nothing down that one of those says by itself.
Leave out how things are named or done in one project, for that is kept with the project, and what was only for that day.`

export function openNight(its: Its, { check, by }: Given, { now, isShut, step }: { now(): Date; isShut(one: MemoryEntry): boolean; step<T>(work: () => Promise<T>): Promise<T> }): Night {
  const { memory, taskKey, nameOf } = its, waiting: (Asked & { answer(reply: string): void })[] = []
  let arrived = () => {}, current: (typeof waiting)[number] | undefined
  const named = (records: string) => ([[SELF, 'me'], [NIGHT, 'me'], [PERSON, PERSON]] as const).reduce((told, [side, called]) => told.replaceAll(`"by":${JSON.stringify(nameOf(side))}`, `"by":"${called}"`), records)
  const asks = (by: Asked['by']): Ask => ({ system, user }) => new Promise((answer) => { waiting.push({ by, question: `${system}\n\n${named(user)}`, answer }); arrived() })
  const dreams = dreaming(memory, { ask: asks('doer'), checkedBy: asks('checker'), check: check ? 'soft' : false, end: 'newest', ...DAY })
  // Whose word something they keep is, and whom they said something to, is told to nobody here. So what is of somebody else is gone over in that one's own words alone.
  const isRead = (one: MemoryEntry) => !isShut(one) && !one.metadata?.worked && !one.metadata?.from && !one.metadata?.told && (['fact', 'lived'].includes(isOf(one)!) || (one.kind === 'said' && one.content.length >= LEAST))
  const dreamt = dreams.dream({ taskKey, where: isRead, wants: WANTS })
  dreamt.catch(() => {})

  /** What somebody else said betters nothing that was made of other words than theirs. */
  async function mayBetter(one: Finding): Promise<boolean> {
    const was = one.what === 'entry' ? one.revises : one.what === 'verdict' && one.outcome === 'corrected' ? one.of : undefined
    if (was === undefined) return true
    const read = (ids: number[] = []) => memory.entries({ taskKey, ids }), [before] = await read([was])
    return !(await read(one.from)).some((source) => otherIn(its, source)) || othersIn(its, await read(before?.from)) !== undefined
  }

  return {
    async next(reply) {
      if (reply !== undefined) current?.answer(reply)
      for (;;) {
        const one = waiting.shift()
        if (one) return { question: (current = one).question, by: one.by }
        const isOver = await Promise.race([dreamt.then(() => true), new Promise<false>((next) => { arrived = () => next(false) })])
        if (isOver && !waiting.length) return undefined
      }
    },
    async keep() {
      const dream = await dreamt
      // One alone that is new is asked about with whatever comes next.
      if (!current) return { made: 0, hasMore: false }
      return step(async () => {
        const found: Finding[] = []
        for (const one of dream.found) if (await mayBetter(one)) found.push(one)
        const { id, entries, left } = await dreams.accept({ ...dream, found }), links = found.flatMap((one) => (one.what === 'link' && !left.includes(one) ? [one.from] : []))
        await memory.note(taskKey, `${NIGHTS}${id}`, { at: now().getTime(), by, links } satisfies Kept)
        return { made: entries.length + links.length, hasMore: dream.unread > 0 }
      })
    }
  }
}

/** The nights there were, the latest first. */
export const nightsOf = async ({ memory, taskKey }: Pick<Its, 'memory' | 'taskKey'>): Promise<(Kept & { id: number })[]> => (await memory.notes<Kept>(taskKey, NIGHTS)).map(({ name, value }) => ({ id: Number(name.slice(NIGHTS.length)), ...value })).sort((one, other) => other.id - one.id)

export async function undoNight({ memory, taskKey }: Its, night: number): Promise<boolean> {
  const one = (await nightsOf({ memory, taskKey })).find(({ id }) => id === night)
  if (!one || one.undone) return false
  const { id, ...kept } = one
  await dreaming(memory, { ask: async () => '' }).undo(id, { taskKey })
  await memory.note(taskKey, `${NIGHTS}${id}`, { ...kept, undone: true })
  return true
}
