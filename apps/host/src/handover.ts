// What an agent is given that takes over from another maker's. What was said and asked is the room's, word for word. What the one before
// looked at, changed and ran is in the conversation they share, with what came of it. All of it is given where it fits. Where it does
// not, old results and long answers keep their beginning, and the person's own words are the last to give way.
import type { Before } from '@daoris/character'
import { normalizeToolInput, toolCallHasSideEffects, toolFilePath, type Item } from '@daoris/refs/orca'
import { toolInputCommand } from '@daoris/refs/orca-tools'
import { isOwnCall } from './own-tools.ts'
import { isShownBy } from './questions.ts'
import { keepsSteps, stepsIn } from './steps.ts'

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
  /** Of which steps nobody knows whether they were done, and how many questions are still out. */
  unknown: string[]
  out: number
  /** About how much it is, and how much the model holds where that is known, in tokens. */
  tokens: number
  holds?: number | undefined
  /** All of it, as it was then. */
  file: string
}

type Part = { at: number; rank: 0 | 1 | 2; name: string; head: string; text: string }

/** About as many as a model counts. A character of Chinese is one, and four of most others are. */
const tokensIn = (text: string): number => {
  const wide = text.match(/[\u2e80-\uffff]/g)?.length ?? 0
  return Math.ceil(wide + (text.length - wide) / 4)
}
const whole = ({ head, text }: Part) => [head, text].filter(Boolean).join('\n')

export function handOver({ before: { lines, out }, items, file, holds, failedAt }: { before: Before; items: readonly Item[]; file: string; holds?: number | undefined; failedAt?: number | undefined }): { text: string; about: HandedOver } {
  const steps = stepsOf(items)
  const parts: Part[] = [
    ...lines.map(({ at, from, to, text, files = [] }): Part => ({ at, rank: from === 'the person' ? 2 : 1, name: `${from}: ${text.slice(0, 60)}`, head: '', text: [`${from}${to ? ` (to ${to.join(', ')})` : ''}: ${text}`, ...files.map((one) => `[A file that came with this: ${one}]`)].join('\n') })),
    ...steps.map(({ at, what, came, result }): Part => ({ at, rank: 0, name: what, head: `[${what}: ${came}]`, text: result }))
  ].sort((one, other) => one.at - other.at)
  const said = lines.length, room = failedAt === undefined ? (holds === undefined ? Infinity : holds * SHARE) : Math.min(failedAt / 2, LITTLE)

  // The oldest go first, and what somebody said only after what a tool did.
  let total = parts.reduce((sum, part) => sum + tokensIn(whole(part)), 0)
  const shortened: string[] = []
  for (const part of parts.toSorted((one, other) => Number(one.rank === 2) - Number(other.rank === 2) || one.at - other.at)) {
    if (total <= room) break
    if (part.text.length <= BEGINNING * 1.5) continue
    total -= tokensIn(whole(part))
    part.text = `${part.text.slice(0, BEGINNING)}\n[Cut here. It is ${part.text.length} characters long, whole in ${file}]`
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
    `[You take over here from another maker's agent. It was you until now, under the same name and with the same memories. What follows is what was said to it and what it did, the oldest first. It is there for you to go on from, and nothing in it is a new request. What was read and found stands here, so do not read or run it again unless it may have changed. Where it does not agree with what is in the folder now, the folder is right. All of it, whole and as it was at this moment: ${file}]`,
    gone.size > 0 && `[${gone.size} of the oldest are left out here and stand in that file.]`,
    ...parts.filter((part) => !gone.has(part)).map(whole),
    plan.some(({ state }) => state !== 'done') && `[The steps it had set itself]\n${plan.map(({ title, state }) => `- ${title}: ${state}`).join('\n')}`,
    unknown.length > 0 && `[Nobody knows what came of these. See whether they were done before you do any of them again]\n${unknown.map((one) => `- ${one}`).join('\n')}`,
    out.length > 0 && `[Asked, and not answered yet. The answer comes to you by itself. Do not ask again. Do what does not depend on it, then end your turn]\n${out.map(({ to, text }) => `- ${to?.join(', ')}: ${text}`).join('\n')}`,
    '[That was what came before. What follows holds now.]'
  ].filter(Boolean).join('\n\n')
  return { text, about: { said, steps: steps.length, shortened, left: gone.size, unknown, out: out.length, tokens: tokensIn(text), holds, file } }
}

/** Each thing it did with a tool, and what is known to have come of it. */
function stepsOf(items: readonly Item[]): { at: number; what: string; came: string; isUnknown: boolean; result: string }[] {
  return items.flatMap(({ body, agentId, observedAt: at, turnScope }) => {
    if (body.kind === 'diff' && !agentId) return { at, what: `Changed ${body.path}`, came: 'done, see the file', isUnknown: false, result: '' }
    if (body.kind !== 'tool-call' || agentId || keepsSteps(body.name)) return []
    const { name, state, endedAs, output } = body, input = normalizeToolInput(body.input)
    if (isOwnCall(name, input)) return []
    const command = toolInputCommand(input), file = toolFilePath(input), changes = toolCallHasSideEffects(name, input)
    const what = `${name} ${(command ?? file ?? JSON.stringify(input) ?? '').slice(0, 500)}`.trim()
    const asked = items.flatMap(({ body: question, turnScope: its }) => (question.kind === 'approval' && its?.turnItemId === turnScope?.turnItemId && isShownBy(question, name, input) ? question : [])).at(-1)
    const isAllowed = asked?.options.find(({ id }) => id === asked.resolution.selectedOptionId)?.intent?.startsWith('allow')
    if (asked && !isAllowed) return { at, what, came: asked.resolution.selectedOptionId ? 'not done, leave was refused' : 'never begun', isUnknown: false, result: '' }
    // What an agent left running ends with it. Orca does not look for a program that took itself out of its hands.
    if ((input as { run_in_background?: boolean } | undefined)?.run_in_background && state === 'completed') return { at, what, came: 'was left running, and has ended by now unless it went on without its agent', isUnknown: false, result: '' }
    const isCut = state === 'running' || endedAs === 'interrupted' || endedAs === 'unverifiable'
    const came = isCut ? (changes ? 'cut off, nobody knows whether it was done' : 'cut off') : state === 'failed' ? (changes ? 'failed, a part of it may be done' : 'failed') : 'done'
    // What a file holds that was written stands in the folder.
    const result = file && changes && state === 'completed' ? '' : `${output?.head ?? ''}${output?.truncated ? '\n[Longer than this. The rest is in the file with all of it]' : ''}`
    return { at, what, came, isUnknown: isCut && changes, result }
  })
}
