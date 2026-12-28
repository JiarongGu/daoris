// What an agent's open questions are about. A question holds what its maker shows a person, which may be no more than a
// title in the agent's own words. The command itself is in the row of the call, which Orca does not tie to the question.
import type { Item, ItemBody } from "@daoris/refs/orca";
import { normalizeToolInput, toolCallHasSideEffects } from "@daoris/refs/orca-tools";
import { isCommand } from "./commands.ts";

type Row<Kind extends ItemBody['kind']> = Item & { body: Extract<ItemBody, { kind: Kind }> }
type Call = { name: string; input: unknown }
/** The call with all it was given, or each it can be where that is not certain. Then `shown` is what the question itself holds: the only call under way can be another. */
export type Asked = { certain: boolean; shown?: string | undefined; calls: Call[]; command?: string | undefined; mayChange: boolean }

/** The calls under way in the turn a question belongs to. */
export function callsBeside({ turnScope }: Item, items: Iterable<Item>): Call[] {
  return [...items].flatMap(({ turnScope: at, body }) =>
    body.kind === 'tool-call' && body.state === 'running' && at?.turnItemId === turnScope?.turnItemId ? [{ name: body.name, input: body.input ?? null }] : []
  )
}

/** What a question asks leave for. */
export function askedAbout(question: Row<'approval'>, items: Iterable<Item>): Asked {
  const { toolName, detail, title } = question.body
  const said = normalizeToolInput(detail)
  // Claude's question names the tool and holds all it is given, unless that is too long.
  if (toolName && typeof said === 'object' && said !== null) return judged(true, [{ name: toolName, input: said }])
  const beside = callsBeside(question, items)
  const shown = detail ?? title
  const known = beside.filter(({ input }) => fits(input, shown))
  // A title is no more than the command or the file, and another call can be about the same.
  const proven = known.length > 0 && (detail !== null || beside.length === 1)
  const certain = proven && known.length === 1
  // A title of one line stands on the card as it is.
  return { ...judged(certain, proven ? known : beside, shown), ...!certain && (detail !== null || title.includes('\n')) && { shown } }
}

/** Whether what a question shows is this input: its command or its file, the beginning of its text, or the files it changes. */
function fits(input: unknown, shown: string): boolean {
  const { changes } = record(input)
  return (
    Object.values(record(input)).includes(shown) ||
    [JSON.stringify(input), JSON.stringify(input, null, 2)].some((text) => text.startsWith(shown.replace(/…$/, ''))) ||
    (Array.isArray(changes) && changes.some((change) => shown.includes(String(record(change).path))))
  )
}

/** The only one there is can be shown without being certain, but it is not called harmless. */
function judged(certain: boolean, calls: Call[], shown?: string): Asked {
  const commands = new Set(calls.map(({ input }) => record(input).command))
  const [only] = commands
  // Whatever a maker calls it, what it shows as a command is one. Another tool can have something it calls a command, and is none.
  const command = commands.size === 1 && typeof only === 'string' && (only === shown || calls.every(({ name, input }) => isCommand(name, input))) ? only : undefined
  const harmful = ({ name, input }: Call) => toolCallHasSideEffects(command !== undefined && command === shown ? 'Bash' : name, input)
  return { certain, calls, command, mayChange: !certain || calls.some(harmful) }
}

const record = (value: unknown) => (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
