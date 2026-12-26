// What companions and projects remember, in one lyntai file. Each has a task of its own there, and nothing is read across two.
import type { Memory, Note, Owner } from '@daoris/character'
import { openMemory as openLyntai } from 'lyntai'

/** As much as is worth reading before a turn, beside what is always told. */
const PAGE = { limit: 20, charBudget: 6000 }
/** A companion's own comes with every turn, all of it for as long as it is no more than this. */
const OWN = { limit: 200, charBudget: 8000 }
/** The most that is always told. It comes with every turn, so more is refused when it is to be kept, and nothing that was
 *  kept is ever left out. */
const ALWAYS = { entries: 200, characters: 8000 }

/** Lyntai wants a reason, and the person need not give one. */
const TAKEN_BACK = 'the person took it back'

const SCOPE = 'kept'
const taskOf = (owner: Owner) => ('companion' in owner ? `companion/${owner.companion}` : `project/${owner.project}`)

export function openMemory(file: string) {
  const lyntai = openLyntai(file)
  /** Up to half of what lyntai returns is what is always told, so for all of that it is asked for twice as much. */
  async function recall(taskKey: string, query?: string, page = PAGE) {
    const { authoritative } = await lyntai.count(taskKey)
    const { items } = await lyntai.recall({ taskKey, query, detail: 'full', ...page, limit: Math.max(page.limit, 2 * authoritative), lens: query === undefined ? 'lookup' : undefined })
    return items.map(({ id, content, headline, grade }) => ({ id, text: content ?? headline, always: grade === 'authoritative' }))
  }
  const memory = {
    async find(owner: Owner, about: string) {
      const task = taskOf(owner), isOwn = 'companion' in owner
      const found = [...(isOwn ? await recall(task, undefined, OWN) : []), ...(await recall(task, about))]
      // The conversation may still have in it what was taken back since.
      if (isOwn && !found.length && (await lyntai.recall({ taskKey: task, validity: 'history', lens: 'lookup', limit: 1 })).items.length) return [{ id: 0, text: 'Nothing you had kept as your own holds any more.' }]
      return [...new Map(found.map(({ id, text }) => [id, { id, text }])).values()]
    },
    async keep({ owner, text, always, by, heardFrom, source, replaces, why }: Note & { why?: string | undefined }) {
      const entry = { taskKey: taskOf(owner), scope: SCOPE, content: text }
      if (replaces === undefined) {
        const updates = await lyntai.findUpdates(entry, 5)
        if (updates.length) return { mayReplace: updates.map(({ item }) => ({ id: item.id, text: item.content ?? item.headline })) }
      }
      if (always) {
        const others = (await recall(entry.taskKey)).filter((one) => one.always && one.text !== text && !replaces?.includes(one.id))
        if (others.length >= ALWAYS.entries || others.reduce((sum, one) => sum + one.text.length, text.length) > ALWAYS.characters) {
          throw new Error(`Not kept: there is no room left for what is told every time. Tell the person so. ${others.length} hold already. Put several into one and name them in \`replaces\`, or keep this one without \`always\`.`)
        }
      }
      const { id } = await lyntai.remember({
        ...entry,
        grade: always ? 'authoritative' : 'associative',
        metadata: { by, heardFrom, message: String(source), ...(why ? { why } : {}) },
        ...(replaces?.length ? { supersedes: [...replaces] } : {})
      })
      return { kept: id }
    }
  } satisfies Memory
  return {
    ...memory,
    /** All of it, what no longer holds included: who said each, since when, and what took its place. */
    async history(owner: Owner) {
      const { items } = await lyntai.recall({ taskKey: taskOf(owner), validity: 'history', lens: 'lookup', detail: 'full', limit: 1000 })
      return items
        .sort((one, other) => one.id - other.id)
        .map(({ id, content, grade, metadata, validity }) => ({
          id,
          text: content,
          always: grade === 'authoritative',
          ...(metadata as { by: string; heardFrom: string; message: string; why?: string }),
          since: validity?.from,
          until: validity?.end,
          replacedBy: validity?.supersededBy,
          whyEnded: validity?.endedReason === TAKEN_BACK ? undefined : validity?.endedReason
        }))
    },
    /** The person takes one back. It stays in the history. */
    async end(owner: Owner, id: number, why?: string) {
      if (!(await lyntai.end(id, { taskKey: taskOf(owner), reason: why?.trim() || TAKEN_BACK }))) throw new Error('that does not hold any more')
    },
    close: () => lyntai.close()
  }
}
