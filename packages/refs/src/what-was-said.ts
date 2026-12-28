// What was said in a companion's conversations, a line for each thing the person or somebody else said and one for the answer that came of a turn. Orca tells apart
// whose words a row holds, which turn they are of, who had that turn begin and how it ended. The person is the same one on their phone and in the window. In a room
// everybody is told all of it at once with more around it, so what was said there is asked of the room.
import type { AgentJournalItemBody, AgentJournalRenderItem } from '../../../refs/orca/src/shared/agent-session/journal/agent-session-journal-types'
import { isRootAgentJournalItem } from '../../../refs/orca/src/shared/agent-session/journal/agent-session-journal-producer'
import { readAgentJournalTurnOutcome } from '../../../refs/orca/src/shared/agent-session/lifecycle/records/agent-session-turn-record'
import { chatPaneKey } from '../../../refs/orca/src/shared/agent-session/view/chat-pane-address'
import { journalRowReplyText } from '../../../refs/orca/src/shared/agent-session/view/messages/antigravity-invented-user-turn'
import type { Bot } from '../../../refs/orca/src/shared/bot-types'
import { quietBotAnswer } from '../../../refs/orca/src/shared/bot-quiet-result'
import { botGroupCompletedReply } from '../../../refs/orca/src/shared/bots/groups/bot-group'
import { nativeChatProseToMarkdown } from '../../../refs/orca/src/shared/native-chat/transcript/row-content/native-chat-prose'
import { structuredAgentTurnAnchors } from '../../../refs/orca/src/shared/native-chat/transcript/turns/native-chat-turn-membership'
import { withoutNativeChatVisualDirectiveLines } from '../../../refs/orca/src/shared/native-chat/visuals/native-chat-visual-directive'
import type { OrchestrationSessionWorker } from '../../../refs/orca/src/shared/orchestration-session-workers'
import { folderWorkspaceKey } from '../../../refs/orca/src/shared/workspace/identity/workspace-scope'
import { isBotBackgroundRun } from '../../../refs/orca/src/main/bots/automations/bot-background-run-records'
import { botChatReads } from '../../../refs/orca/src/main/bots/chats/bot-chat-reads'
import { isUntaggedUserMessage, ownerOnlyTurns } from '../../../refs/orca/src/main/bots/turns/bot-turn-rows'
import type { OrcaRuntimeService } from '../../../refs/orca/src/main/runtime/orca-runtime'
import { readAgentSessionRecordStore } from '../../../refs/orca/src/main/runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { orchestrationReader } from '../../../refs/orca/src/main/runtime/orchestration/db/reader-worker/orchestration-reader-client'
import { readDispatchWorkers } from '../../../refs/orca/src/main/runtime/rpc/methods/orchestration/worker/session-workers-method'
import { isByPhone, whoElse, wordsByPhone } from './by-phone'

function records() {
  const reader = readAgentSessionRecordStore()
  // To find nothing then is not that there is nothing.
  if (!reader) throw new Error('the conversations are not open')
  return reader
}
/** How the last turn of each of these conversations stands. It is another one after any that began, ended or was taken back, and none where there is no turn. */
export const edgeOf = (...sessionIds: readonly string[]): string => sessionIds.map((id) => { const { state, at } = records().getRecord(id)?.lastTurn ?? {}; return at === undefined ? '' : `${state} ${at}` }).join()

/** Their conversations, also those in which nothing is said any more. A night, or a look around, is none. */
export function talksOf(runtime: OrcaRuntimeService, { folderWorkspaceId }: Pick<Bot, 'folderWorkspaceId'>): { sessionId: string; title: string | null }[] {
  const reader = records(), home = folderWorkspaceKey(folderWorkspaceId)
  return (reader.listRecordsInWorkspace?.(home) ?? reader.listRecords()).flatMap((record) => (record.location.workspaceId !== home || isBotBackgroundRun(runtime.lookAround, record) ? [] : [{ sessionId: record.sessionId, title: record.conversationName ?? null }]))
}

/** In which of them they are at work, or were until then. */
export const atWork = (runtime: OrcaRuntimeService, bot: Pick<Bot, 'folderWorkspaceId'>, since: number): string[] => talksOf(runtime, bot).flatMap(({ sessionId }) => { const { state, at = 0 } = records().getRecord(sessionId)?.lastTurn ?? {}; return state === 'open' || at >= since ? sessionId : [] })

/** `to` is the line that an answer is to, and `told` whom it was said to where that was not the person. */
export type SaidLine = { id: string; at: number; by: 'person' | 'self' | { name: string }; text: string; to?: string; told?: string }
/** What was said since a time. `there` are the rows of all that is there since then, counted or not, and `open` is since when somebody has been at it, where they
 *  still are: what was said since then can still have more to it. `asked` are the lines that they are at. */
export type SaidSince = { lines: SaidLine[]; there: string[]; open?: number; asked: string[] }

type Turn = Extract<AgentJournalItemBody, { kind: 'turn' }>
const isDone = (turn: Turn | undefined): boolean => turn?.state === 'completed' && (turn.outcome === undefined || readAgentJournalTurnOutcome(turn) === 'success')
const turnsIn = (items: readonly AgentJournalRenderItem[]) => new Map(items.flatMap(({ itemId, body }) => (body.kind === 'turn' ? [[itemId, body] as const] : [])))

type Journal = Parameters<typeof ownerOnlyTurns>[0]
/** As if whoever this is had written theirs in the window, and nobody else had written there. */
const asOf = (body: AgentJournalItemBody, who: string | undefined): AgentJournalItemBody => (isByPhone(body) ? { ...body, origin: whoElse(body) === who ? undefined : body.origin } : body.kind === 'message' && who !== undefined && isUntaggedUserMessage(body) ? { ...body, origin: 'connector' } : body)
/** The turns that one alone had a part in, by who that was: the person, or somebody else by their name. */
function askersIn({ items, submissions }: Journal): Map<string, string | undefined> {
  const all = new Set([undefined, ...items.map(({ body }) => whoElse(body))])
  return new Map([...all].flatMap((who) => [...ownerOnlyTurns({ submissions, items: items.map((item) => ({ ...item, body: asOf(item.body, who) })) })].map((turn) => [turn, who] as const)))
}

/** An answer counts once its turn came to its end by itself, and only where one alone had a part in what it answers: what another one said would come back as said to
 *  the person otherwise, or as a companion's own word. So nothing counts that answers another agent. What a helper of theirs said on the way is not theirs either. */
export async function linesOf(runtime: OrcaRuntimeService, sessionId: string, since: number): Promise<SaidSince> {
  const { items, submissions } = await botChatReads(runtime).messagesSince(sessionId, since), turns = turnsIn(items), askers = askersIn({ items, submissions }), openers = structuredAgentTurnAnchors(items, submissions)
  const seen = new Map(items.map(({ itemId, observedAt }) => [itemId, observedAt])), running = [...turns].flatMap(([id, { state }]) => (state === 'running' ? [seen.get(id)!, seen.get(openers.get(id) ?? id) ?? seen.get(id)!] : []))
  const lines: SaidLine[] = [], answers = new Map<string, SaidLine>(), there: string[] = []
  for (const item of items) {
    const { itemId: id, body, observedAt: at, turnScope } = item
    if (body.kind !== 'message' || (body.role !== 'user' && body.role !== 'assistant') || !isRootAgentJournalItem(item)) continue
    there.push(id)
    if (at < since) continue
    const text = withoutNativeChatVisualDirectiveLines(journalRowReplyText(id, body.role, nativeChatProseToMarkdown(body.blocks))).trim()
    if (body.role === 'user') {
      const others = body.from?.senders?.flatMap(({ name }) => name ?? []) ?? [], who = whoElse(body)
      if (isByPhone(body)) {
        const words = wordsByPhone(body).trim()
        if (words && !body.command) lines.push({ id, at, by: who === undefined ? 'person' : { name: who }, text: words })
        continue
      }
      if (text && (others.length || (isUntaggedUserMessage(body) && !body.command))) lines.push({ id, at, by: others.length ? { name: [...new Set(others)].join(', ') } : 'person', text })
      continue
    }
    const turn = turnScope?.kind === 'turn' ? turnScope.turnItemId : undefined, { words } = quietBotAnswer(text, { botAnswer: true, streaming: false, inAutomationTurn: false, inActingTurn: false })
    if (turn === undefined || !askers.has(turn) || !isDone(turns.get(turn)) || !words.trim()) continue
    // What is said on the way there is of no use once it is done.
    const before = answers.get(turn), to = openers.get(turn), told = askers.get(turn), line: SaidLine = { id, at, by: 'self', text: words, ...(to !== undefined && { to }), ...(told !== undefined && { told }) }
    if (before) lines.splice(lines.indexOf(before), 1)
    answers.set(turn, line)
    lines.push(line)
  }
  // Orca has a turn be open from when it took the words for it, which is before there is a row of it.
  const { state, at: taken } = records().getRecord(sessionId)?.lastTurn ?? {}
  if (state === 'open' && taken !== undefined) running.push(taken)
  const open = running.length ? Math.min(...running) : undefined
  return { lines, there, asked: open === undefined ? [] : lines.flatMap(({ id, at }) => (at >= open ? id : [])), ...(open !== undefined && { open }) }
}
/** All of an answer in a room, of which the room itself tells only so much. */
export const wholeReply = (rows: readonly AgentJournalRenderItem[]): string | undefined => botGroupCompletedReply(rows)?.full

/** Whether the person said these words here themselves, and they are neither another agent's nor those of a time that was kept. */
export const isSaidHere = (message: object): boolean => isUntaggedUserMessage(message as AgentJournalItemBody)

/** A night, or a look around: they are by themselves there, and have nothing with them but what they are asked. */
export const isTheirRun = ({ lookAround }: OrcaRuntimeService, sessionId: string): boolean => lookAround.botOfTidyUp(sessionId) !== null || lookAround.botOfLook(sessionId) !== null

/** What became of something that was to be done once, in the conversation it was to be done in, and nothing where its words have not come there. Orca keeps no run
 *  of it once it is over, but the words stay, with the turn that they began. */
export async function cameOf(runtime: OrcaRuntimeService, sessionId: string, automationId: string, since: number): Promise<'done' | 'going' | 'failed' | undefined> {
  const { items, submissions } = await botChatReads(runtime).messagesSince(sessionId, since), words = items.findLast(({ body }) => body.kind === 'message' && body.automationRun?.automation.id === automationId)
  if (!words) return undefined
  const [began] = [...structuredAgentTurnAnchors(items, submissions)].findLast(([, opener]) => opener === words.itemId) ?? [], turn = turnsIn(items).get(began ?? '')
  return !turn || turn.state === 'running' ? 'going' : isDone(turn) ? 'done' : 'failed'
}

/** So many of those sent off last are looked at, and more where all of them were begun since the last look. */
const LATELY = 40
/** Whom these conversations sent off to work, each with the one it was: all who are still at it, all who began since then, and those of `also`. */
export async function sentOff(runtime: OrcaRuntimeService, sessionIds: readonly string[], since: number, also: readonly string[]): Promise<{ worker: OrchestrationSessionWorker; from: string | undefined }[]> {
  const creators = { orcaSessionIds: [...sessionIds], paneKeys: sessionIds.map(chatPaneKey) }, panes = new Map(sessionIds.map((id) => [chatPaneKey(id), id]))
  for (let most = LATELY; ; most *= 4) {
    const created = await orchestrationReader().read(runtime.getOrchestrationDb(), 'dispatchesCreatedByAny', { creators, recentLimit: most })
    const from = new Map(created.map(({ id, creatorOrcaSessionId, creatorPaneKey }) => [id, creatorOrcaSessionId ?? panes.get(creatorPaneKey ?? '')])), workers = await readDispatchWorkers(runtime, [...new Set([...from.keys(), ...also])], { lostTerminalsEnded: true })
    if (created.length >= most && workers.every(({ startedAt, settledAt }) => settledAt === null || startedAt >= since)) continue
    return workers.map((worker) => ({ worker, from: from.get(worker.dispatchId) }))
  }
}
