// Stands in for how a night is asked and answered. Orca has the bot itself asked, once. Here somebody else can go over it, of whatever maker, and what they made
// of it can be held against what it is made of by another one. Each is asked in a conversation of Orca's own kind, without tools and nobody's to read, and what a
// night may take, that it is stopped then and what becomes of it when the computer sleeps meanwhile are Orca's.
import { randomUUID } from 'node:crypto'
import * as theirs from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-reply'
import { watchBackgroundRun, type RunGate, type RunStart } from '../../../refs/orca/src/main/bots/automations/bot-background-run'
import type { BotTidyUpRunnerDeps } from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-runner-deps'
import type { Bot } from '../../../refs/orca/src/shared/bot-types'
import { TIDY_UP_FAILURES } from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up'

export * from '../../../refs/orca/src/main/bots/soul-memory/bot-memory-tidy-up-reply'

/** Whose agent answers, with which model. */
export type Doer = { agent: string; model?: string | undefined; effort?: string | undefined }
export type Question = { question: string; by?: Doer | undefined }
/** A night that is under way, by the home it is of: two can be asked the very same. `next` takes an answer, and gives what is asked after that. */
type Asking = Question & { next(reply: string): Promise<Question | undefined> }
const asking = new Map<string, Asking>()
export const askOn = (folder: string, more: Asking): void => void asking.set(folder, more)
/** A night on which there is nothing to be asked. It costs nothing. */
export const NOTHING_TO_ASK = 'daoris:nothing-to-ask'

type Begun = { bot: Bot; night: Asking | undefined }
const begun = new WeakMap<RunStart, Begun>()
/** The bot as it is, but for whose agent it is that answers. */
const as = (bot: Bot, by: Doer | undefined): Bot => (by ? { ...bot, agent: by.agent as Bot['agent'], launch: { ...(by.model && { model: by.model }), ...(by.effort && { options: { effort: by.effort } }) } as Bot['launch'] } : bot)

export const startTidyUpTurn: typeof theirs.startTidyUpTurn = (watch, deps, gate, bot, sessionId, prompt) => {
  const { homeFolder } = deps as typeof deps & Pick<BotTidyUpRunnerDeps, 'homeFolder'>, asked = asking.get(homeFolder(bot)), night = asked?.question === prompt ? asked : undefined
  asking.delete(homeFolder(bot))
  const quiet = Promise.resolve({ outcome: 'success', message: '' } as Awaited<ReturnType<RunStart['turnEnd']>>)
  const start = prompt === NOTHING_TO_ASK ? { ended: quiet, timedOut: () => false, turnEnd: () => quiet, dispose() {} } : theirs.startTidyUpTurn(watch, deps, gate, as(bot, night?.by), sessionId, prompt)
  begun.set(start, { bot, night })
  return start
}

/** What the first was let in for holds for those that come of it. */
const OPEN: RunGate = { attach() {}, finish() {}, deferred: () => false, kept: () => true, beforeFirstMessage: async () => {}, beforeDelivery: () => true, afterStart() {} }
export const tidyUpReply: typeof theirs.tidyUpReply = async (watch, host, sessionId, start) => {
  // The runner hands on all that it has itself.
  const deps = host as typeof host & Pick<BotTidyUpRunnerDeps, 'store' | 'power' | 'sessions' | 'watchTurns'>, { bot, night } = begun.get(start)!
  let reply = await theirs.tidyUpReply(watch, host, sessionId, start)
  while (night && 'text' in reply) {
    const next = await night.next(reply.text).catch((error) => { console.warn('a night came to nothing', error); return null })
    if (next === null) return { error: TIDY_UP_FAILURES.noDraft, alerted: false }
    if (!next) break
    const id = randomUUID()
    // Known for one of a night before it is there, it is given no tools and is no conversation of theirs.
    deps.store.update(bot.id, (state) => ({ state: { ...state, tidyUp: { ...state.tidyUp, runs: state.tidyUp?.runs ?? [], pastSessionIds: [...(state.tidyUp?.pastSessionIds ?? []), id] } }, result: null }))
    const own = watchBackgroundRun(deps.power, id), more = theirs.startTidyUpTurn(own, deps, OPEN, as(bot, next.by), id, next.question)
    try {
      reply = await theirs.tidyUpReply(own, host, id, more)
      if (own.slept() && 'error' in reply) reply = { ...reply, asleep: true }
    } finally {
      more.dispose()
      own.end()
      void deps.sessions.release(id)
    }
  }
  return reply
}
