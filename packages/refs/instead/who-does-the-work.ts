// Stands in for how a helper is started, for as long as it takes to ask whose agent it is to be. Everything else about helpers is Orca's.
import { defineOrchestrationMethod, type OrchestrationMethodAccess } from '../../../refs/orca/src/main/runtime/rpc/methods/orchestration/access/orchestration-method-access'
import * as theirs from '../../../refs/orca/src/main/runtime/rpc/methods/orchestration/worker/worker-start-method'
import { arranging } from '../src/arranging'

export * from '../../../refs/orca/src/main/runtime/rpc/methods/orchestration/worker/worker-start-method'

/** The makers whose agents a helper can run on here. The host says which those are. */
let makers: () => readonly string[] = () => []
export function setHelpers(who: typeof makers): void {
  makers = who
}

type Asked = Parameters<typeof theirs.startWorker>[0]
type Context = Pick<Parameters<typeof theirs.startWorker>[1], 'orchestrationCaller'>
/** One that goes on with what it did before stays who it is, and so does one on another computer. Whoever listens hears of it once there is a helper at it:
 *  what comes to nothing throws, or says so in what is given back. */
async function arranged(asked: Asked, { orchestrationCaller: caller }: Context, start: (asked: Asked) => Promise<unknown>): Promise<unknown> {
  const { agent, spec, terminal, retryOf, on } = asked, from = (caller && 'sessionId' in caller && caller.sessionId) || asked.from || ''
  if (terminal || retryOf || on) return start(asked)
  const usual = agent ? [agent] : [], said = { kind: 'work' as const, place: from, from, text: spec ?? '', named: agent !== undefined, among: makers() }, [to] = arranging.choose(said, usual)
  const started = await start(to === agent || to === undefined ? asked : ({ ...asked, agent: to } as Asked))
  if ((started as { state?: string } | undefined)?.state !== 'failed') arranging.tell(said, to === undefined ? [] : [to])
  return started
}

export const startWorker: typeof theirs.startWorker = (asked, context, followUp) => (followUp ? theirs.startWorker(asked, context, followUp) : arranged(asked, context, (one) => theirs.startWorker(one, context)))
/** Orca looks first whether the caller may do this, by the rule it has for its own handler. That one is told of another agent as if it had been asked for. */
export const ORCHESTRATION_WORKER_START_METHODS = theirs.ORCHESTRATION_WORKER_START_METHODS.map((method) =>
  defineOrchestrationMethod({ ...method, access: method.orchestrationAccess as OrchestrationMethodAccess<Asked, undefined>, handler: async (asked, context) => arranged(asked, context, (one) => method.handler(one, context)) }))
