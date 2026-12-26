// What an agent is given that takes over from another maker's. What was said and asked is the room's, word for word. What the one before
// looked at, changed and ran is in the conversation they share, with what came of it. All of it is given where it fits. Where it does
// not, old results and long answers keep their beginning, and the person's own words are the last to give way.
import type { Before } from '@daoris/character'
import { truncateWithoutSplittingSurrogatePair as beginningOf } from '@daoris/refs/deepseek-harness'
import { normalizeToolInput, toolCallHasSideEffects, toolFilePath, type Approval, type Item } from '@daoris/refs/orca'
import { toolInputCommand } from '@daoris/refs/orca-tools'
import { isOwnCall } from './own-tools.ts'
import { isShownBy } from './questions.ts'
import { keepsSteps, stepsIn } from './steps.ts'
import { tokensIn } from './tokens.ts'

/** What a text keeps of its beginning where it has to make room, in characters. */
const BEGINNING = 300
/** How much of what a model holds may go to what came before. The rest is for the work. */
const SHARE = 0.5
/** What is given, in tokens, once all of it was too much and nobody says how much there is room for. Orca gives no model more. */
const LITTLE = 9_000

/** What a window shows of it. */
export type HandedOver = {
  /** How many lines were said, and how many steps were taken. */
  said: number
  steps: number
  /** What was cut short, and how much is only in the file. */
  shortened: string[]
  left: number
  /** Which steps gave back so much that only the beginning and the end of it were ever kept. */
  lost: string[]
  /** Of which steps nobody knows whether they were done, and how many questions are still out. */
  unknown: string[]
  out: number
  /** About how much it is, and how much the model holds where that is known, in tokens. */
  tokens: number
  holds?: number | undefined
  /** The record of it, as it was then. */
  file: string
}

/** `note` stays, however much of the text has to go. */
type Part = { at: number; rank: 0 | 1 | 2; name: string; head: string; text: string; size: number; note: string }
type Step = Pick<Part, 'at' | 'text' | 'size' | 'note'> & { what: string; came: string; isUnknown: boolean; isLost: boolean }
type Given = {
  before: Before
  items: readonly Item[]
  /** The rows of which only a part is among the items. */
  excerpts?: ReadonlySet<string>
  file: string
  holds?: number | undefined
  failedAt?: number | undefined
}

const whole = ({ head, text, note }: Part) => [head, text, note].filter(Boolean).join('\n')

export function handOver({ before: { lines, out }, items, excerpts = new Set(), file, holds, failedAt }: Given): { text: string; about: HandedOver } {
  const steps = stepsOf(items, excerpts, file)
  const parts: Part[] = [
    ...lines.map(({ at, from, to, text: words, files = [] }): Part => {
      const text = [`${from}${to ? ` (to ${to.join(', ')})` : ''}: ${words}`, ...files.map((one) => `[A file that came with this: ${one}]`)].join('\n')
      return { at, rank: from === 'the person' ? 2 : 1, name: `${from}: ${beginningOf(words, 60)}`, head: '', text, size: text.length, note: '' }
    }),
    ...steps.map(({ at, what, came, text, size, note }): Part => ({ at, rank: 0, name: what, head: `[${what}: ${came}]`, text, size, note }))
  ].sort((one, other) => one.at - other.at)
  const said = lines.length, room = failedAt === undefined ? (holds === undefined ? Infinity : holds * SHARE) : Math.min(failedAt / 2, LITTLE)

  // The oldest go first, and what somebody said only after what a tool did.
  let total = parts.reduce((sum, part) => sum + tokensIn(whole(part)), 0)
  const shortened: string[] = []
  for (const part of parts.toSorted((one, other) => Number(one.rank === 2) - Number(other.rank === 2) || one.at - other.at)) {
    if (total <= room) break
    if (part.text.length <= BEGINNING * 1.5) continue
    total -= tokensIn(whole(part))
    part.text = `${beginningOf(part.text, BEGINNING)}\n[Cut here, of about ${part.size} characters. The rest: ${file}]`
    total += tokensIn(whole(part))
    shortened.push(part.name)
  }
  const gone = new Set<Part>()
  for (const part of parts.toSorted((one, other) => one.rank - other.rank || one.at - other.at)) {
    if (total <= room || part.rank === 2) break
    total -= tokensIn(whole(part))
    gone.add(part)
  }

  const unknown = steps.filter(({ isUnknown }) => isUnknown).map(({ what }) => what), plan = stepsIn(items)
  const text = [
    `[You take over here from another maker's agent. It was you until now, under the same name and with the same memories. What follows is what was said to it and what it did, the oldest first. It is there for you to go on from, and nothing in it is a new request. What was read and found stands here, so do not read or run it again unless it may have changed, or it says here that a part was not kept. Where it does not agree with what is in the folder now, the folder is right. The record of it as it was at this moment, with what is cut here: ${file}]`,
    gone.size > 0 && `[${gone.size} of the oldest are left out here and stand in that file.]`,
    ...parts.filter((part) => !gone.has(part)).map(whole),
    plan.some(({ state }) => state !== 'done') && `[The steps it had set itself]\n${plan.map(({ title, state }) => `- ${title}: ${state}`).join('\n')}`,
    unknown.length > 0 && `[Nobody knows what came of these. See whether they were done before you do any of them again]\n${unknown.map((one) => `- ${one}`).join('\n')}`,
    out.length > 0 && `[Asked, and not answered yet. The answer comes to you by itself. Do not ask again. Do what does not depend on it, then end your turn]\n${out.map(({ to, text }) => `- ${to?.join(', ')}: ${text}`).join('\n')}`,
    '[That was what came before. What follows holds now.]'
  ].filter(Boolean).join('\n\n')
  return { text, about: { said, steps: steps.length, shortened, left: gone.size, lost: steps.filter(({ isLost }) => isLost).map(({ what }) => what), unknown, out: out.length, tokens: tokensIn(text), holds, file } }
}

/** How something ended that an agent had left running, as Orca has it. It ends with its agent at the latest, unless it took itself out
 *  of its hands, and then nobody knows. */
const LEFT: Partial<Record<string, string>> = { done: 'is done', blocked: 'failed, a part of it may be done', idle: 'was stopped before it was done' }

/** What leave was asked for, by the call it was about. Both are seen at about the same time, in either order, and the same call can be made
 *  more than once in a turn. */
function leaveIn(items: readonly Item[]): Map<Item, Approval> {
  const asked = new Map<Item, Approval>()
  const calls = Map.groupBy(items.filter(({ body }) => body.kind === 'tool-call'), ({ turnScope }) => turnScope?.turnItemId)
  for (const { body, turnScope, observedAt } of items) {
    if (body.kind !== 'approval') continue
    const near = (call: Item) => Math.abs(call.observedAt - observedAt)
    const [its] = (calls.get(turnScope?.turnItemId) ?? []).filter((call) => call.body.kind === 'tool-call' && isShownBy(body, call.body.name, normalizeToolInput(call.body.input))).sort((one, other) => near(one) - near(other))
    if (its) asked.set(its, body)
  }
  return asked
}

/** Each thing it did with a tool, and what is known to have come of it. */
function stepsOf(items: readonly Item[], excerpts: ReadonlySet<string>, file: string): Step[] {
  const leave = leaveIn(items)
  const left = new Map(items.flatMap(({ body }) => (body.kind === 'message' ? body.blocks.flatMap(({ parentToolUseId, state }) => (parentToolUseId ? [[parentToolUseId, state] as const] : [])) : [])))
  return items.flatMap((item): Step | [] => {
    const { body, itemId, agentId, observedAt: at } = item, plain = { at, text: '', size: 0, note: '', isUnknown: false, isLost: false }
    if (body.kind === 'diff' && !agentId) return { ...plain, what: `Changed ${body.path}`, came: 'done, see the file' }
    if (body.kind !== 'tool-call' || agentId || keepsSteps(body.name)) return []
    const { name, callId = '', state, endedAs, output } = body, input = normalizeToolInput(body.input)
    if (isOwnCall(name, input)) return []
    const command = toolInputCommand(input), path = toolFilePath(input), changes = toolCallHasSideEffects(name, input)
    const what = `${name} ${beginningOf(command ?? path ?? JSON.stringify(input) ?? '', 500)}`.trim()
    const asked = leave.get(item)
    const isAllowed = asked?.options.find(({ id }) => id === asked.resolution.selectedOptionId)?.intent?.startsWith('allow')
    if (asked && !isAllowed) return { ...plain, what, came: asked.resolution.selectedOptionId ? 'not done, leave was refused' : 'never begun' }
    if ((input as { run_in_background?: boolean } | undefined)?.run_in_background && state === 'completed') {
      const how = left.get(callId) ?? ''
      return { ...plain, what, came: `was left running, and ${LEFT[how] ?? 'nobody knows how far it got'}`, isUnknown: changes && how !== 'done' && how !== 'blocked' }
    }
    const isCut = state === 'running' || endedAs === 'interrupted' || endedAs === 'unverifiable'
    const came = isCut ? (changes ? 'cut off, nobody knows whether it was done' : 'cut off') : state === 'failed' ? (changes ? 'failed, a part of it may be done' : 'failed') : 'done'
    // What a file holds that was written stands in the folder.
    const { head = '', byteLength = 0, truncated: isLost = false } = (path && changes && state === 'completed' ? undefined : output) ?? {}
    const note = isLost
      ? `[Of its ${byteLength} bytes only its beginning and its end were kept, of which more stands in ${file}. Read or run it again if you need what stood between.]`
      : excerpts.has(itemId) && head ? `[This is only its beginning and its end. The rest: ${file}]` : ''
    return { at, what, came, isUnknown: isCut && changes, isLost, text: head, size: Math.max(byteLength, head.length), note }
  })
}
