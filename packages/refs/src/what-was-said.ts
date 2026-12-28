// What was said in a companion's conversations by both sides, a line for each thing the person said and one for the answer that came of a turn. Orca tells apart
// whose words a row holds and which turn they are of. In a room everybody is told all of it at once with more around it, so what was said there is asked of the room.
import type { Bot } from '../../../refs/orca/src/shared/bot-types'
import { journalRowReplyText } from '../../../refs/orca/src/shared/agent-session/view/messages/antigravity-invented-user-turn'
import { quietBotAnswer } from '../../../refs/orca/src/shared/bot-quiet-result'
import { nativeChatProseToMarkdown } from '../../../refs/orca/src/shared/native-chat/transcript/row-content/native-chat-prose'
import { withoutNativeChatVisualDirectiveLines } from '../../../refs/orca/src/shared/native-chat/visuals/native-chat-visual-directive'
import { folderWorkspaceKey } from '../../../refs/orca/src/shared/workspace/identity/workspace-scope'
import { isBotBackgroundRun } from '../../../refs/orca/src/main/bots/automations/bot-background-run-records'
import { botChatReads } from '../../../refs/orca/src/main/bots/chats/bot-chat-reads'
import { isUntaggedUserMessage } from '../../../refs/orca/src/main/bots/turns/bot-turn-rows'
import type { OrcaRuntimeService } from '../../../refs/orca/src/main/runtime/orca-runtime'
import { readAgentSessionRecordStore } from '../../../refs/orca/src/main/runtime/orchestration/addressing/session-lineage/structured-session-lineage'

/** Their conversations, and up to when something was said there. A night, or a look around, is none. */
export function talksOf(runtime: OrcaRuntimeService, { folderWorkspaceId }: Pick<Bot, 'folderWorkspaceId'>): { sessionId: string; title: string | null; createdAt: number; spokenAt: number }[] {
  const reader = readAgentSessionRecordStore(), home = folderWorkspaceKey(folderWorkspaceId)
  return (reader?.listRecordsInWorkspace?.(home) ?? reader?.listRecords() ?? []).flatMap((record) =>
    record.location.workspaceId !== home || isBotBackgroundRun(runtime.lookAround, record) || !record.lastTurn ? [] : [{ sessionId: record.sessionId, title: record.conversationName ?? null, createdAt: record.createdAt, spokenAt: Math.max(record.lastTurn.at, record.updatedAt) }]
  )
}

export type SaidLine = { id: string; at: number; by: 'person' | 'self' | { name: string }; text: string; to?: string }
/** `isOver` where nobody is at it any more, and all that was said is there. */
export async function linesOf(runtime: OrcaRuntimeService, sessionId: string, since: number): Promise<{ lines: SaidLine[]; isOver: boolean }> {
  const { items } = await botChatReads(runtime).messagesSince(sessionId, since), running = new Set(items.flatMap(({ itemId, body }) => (body.kind === 'turn' && body.state === 'running' ? [itemId] : [])))
  const lines: SaidLine[] = [], answers = new Map<string, SaidLine>()
  let asked: string | undefined
  for (const { itemId, body, observedAt: at, turnScope } of items) {
    if (body.kind !== 'message' || (body.role !== 'user' && body.role !== 'assistant')) continue
    const text = withoutNativeChatVisualDirectiveLines(journalRowReplyText(itemId, body.role, nativeChatProseToMarkdown(body.blocks))).trim()
    if (body.role === 'user') {
      const others = body.from?.senders?.flatMap(({ name }) => name ?? []) ?? []
      if (isUntaggedUserMessage(body) && !body.command) asked = itemId
      else if (!others.length) continue
      if (text && at >= since) lines.push({ id: itemId, at, by: others.length ? { name: [...new Set(others)].join(', ') } : 'person', text })
      continue
    }
    const turn = turnScope?.kind === 'turn' ? turnScope.turnItemId : undefined, { words } = quietBotAnswer(text, { botAnswer: true, streaming: false, inAutomationTurn: false, inActingTurn: false })
    if (turn === undefined || running.has(turn) || at < since || !words.trim()) continue
    // What is said on the way there is of no use once it is done.
    const before = answers.get(turn), line: SaidLine = { id: itemId, at, by: 'self', text: words, ...(asked !== undefined && { to: asked }) }
    if (before) lines.splice(lines.indexOf(before), 1)
    answers.set(turn, line)
    lines.push(line)
  }
  return { lines, isOver: running.size === 0 }
}

/** A night, or a look around: they are by themselves there, and have nothing with them but what they are asked. */
export const isTheirRun = ({ lookAround }: OrcaRuntimeService, sessionId: string): boolean => lookAround.botOfTidyUp(sessionId) !== null || lookAround.botOfLook(sessionId) !== null
