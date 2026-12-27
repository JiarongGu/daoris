// Stands in for how a helper is started, for as long as it takes to ask whose agent it is to be. Everything else about helpers is Orca's.
import * as theirs from '../../../refs/orca/src/main/runtime/rpc/methods/orchestration/worker/worker-start-method'
import { arranging } from '../src/arranging'

export * from '../../../refs/orca/src/main/runtime/rpc/methods/orchestration/worker/worker-start-method'

/** The makers whose agents a helper can run on here. The host says which those are. */
let makers: () => readonly string[] = () => []
export function setHelpers(who: typeof makers): void {
  makers = who
}

type Asked = Parameters<typeof theirs.startWorker>[0]
/** One that goes on with what it did before stays who it is, and so does one on another computer. */
function arranged(asked: Asked): Asked {
  const { agent, spec, task, from = '', terminal, retryOf, on } = asked
  if (terminal || retryOf || on) return asked
  const usual = agent ? [agent] : [], said = { kind: 'work' as const, place: task ?? '', from, text: spec ?? '', named: agent !== undefined, among: makers() }, [to] = arranging.choose(said, usual)
  arranging.tell(said, to === undefined ? [] : [to])
  return to === agent || to === undefined ? asked : ({ ...asked, agent: to } as Asked)
}

export const startWorker: typeof theirs.startWorker = (asked, context, followUp) => theirs.startWorker(followUp ? asked : arranged(asked), context, followUp)
/** The handler stays Orca's own, which looks first whether the caller may do this. It is told of another agent as if that had been asked for. */
export const ORCHESTRATION_WORKER_START_METHODS = theirs.ORCHESTRATION_WORKER_START_METHODS.map((method) => ({ ...method, params: method.params.transform(arranged) })) as unknown as typeof theirs.ORCHESTRATION_WORKER_START_METHODS
