// Stopping one run of what is done at its time. Orca can stop a conversation, and write a run down as over, but has no name for this: a companion may do it in the
// conversation the person is speaking in, and there it waits behind their words or is one turn among others.
import { automationRunOperationId, withdrawUnsettledQueuedMessages, type Automation, type AutomationRun, type Item } from '@daoris/refs/orca'
import { conversations, type Orca } from './orca.ts'

/** `waiting` is that there is nothing to be stopped yet, and `over` that it is not at it any more. */
export type RunStopped = 'stopped' | 'waiting' | 'over'

export async function stopRun(orca: Orca, { automation: automationId, run: runId }: { automation: string; run: string }): Promise<RunStopped> {
  const [{ automations }, { runs }] = await Promise.all([orca.call('automation.list'), orca.call('automation.runs', { automationId })])
  const automation = (automations as Automation[]).find(({ id }) => id === automationId), run = (runs as AutomationRun[]).find(({ id }) => id === runId), sessionId = run?.chatSessionId
  if (!run || !sessionId) return 'waiting'
  const over = () => orca.call('automation.cancelRun', { automationId, runId })
  // One that was begun for it has nothing else in it.
  if (!automation?.reuseSession && automation?.bot?.runsIn !== 'chat') {
    await orca.act('agentSession.cancel', sessionId)
    return 'stopped'
  }

  const host = conversations(), sent = automationRunOperationId(run, 'reuse-send')
  const queued = (await host.deps.store.cardsQueuedByAutomation({ automationId, reuseSendIds: [sent] })).filter((card) => card.sessionId === sessionId && (card.runId ?? runId) === runId)
  if ((await withdrawUnsettledQueuedMessages(host, sessionId, { matches: ({ messageId }) => queued.some((card) => card.messageId === messageId) })).length) {
    await over()
    return 'stopped'
  }
  const { items } = (await host.history({ sessionId, direction: 'tail', limit: 200 })).page
  const at = items.findLastIndex(({ body }) => body.kind === 'turn'), turn = items[at]?.body
  if (turn?.kind !== 'turn' || turn.state !== 'running') return 'over'
  // The words that opened it go by another name with some makers, and then stand ahead of it.
  const opened = items.find(({ itemId }) => itemId === turn.userItemId) ?? items.slice(0, at).findLast(({ body }) => body.kind === 'message' && body.role === 'user')
  if (!isOf(opened, runId, sent)) return 'over'
  await orca.act('agentSession.cancel', sessionId, { turnId: turn.turnId })
  return 'stopped'
}

const isOf = (item: Item | undefined, runId: string, sent: string) => item?.body.kind === 'message' && (item.body.automationRun?.runId === runId || item.itemId.endsWith(sent))
