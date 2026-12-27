// Stands in for where it is written down that a helper is at work. It can be long after it was sent off, and whoever sent it off is not told by then.
import * as theirs from '../../../refs/orca/src/main/runtime/orchestration/db/worker-dispatch/worker-dispatch-outcome'

export * from '../../../refs/orca/src/main/runtime/orchestration/db/worker-dispatch/worker-dispatch-outcome'

const waiting = new Map<string, () => void>()
/** Has `then` called once that one is at work. It never is where nothing comes of it. */
export function onceItBegins(dispatchId: string, then: () => void): void {
  waiting.set(dispatchId, then)
}

export class WorkerDispatchStore extends theirs.WorkerDispatchStore {
  override markWorkerDispatchReady(...asked: Parameters<theirs.WorkerDispatchStore['markWorkerDispatchReady']>): ReturnType<theirs.WorkerDispatchStore['markWorkerDispatchReady']> {
    const row = super.markWorkerDispatchReady(...asked), [id] = asked, then = waiting.get(id)
    waiting.delete(id)
    then?.()
    return row
  }
}
