// Stands in for the one way in which Orca works another program on this computer. There it is to be had by everybody, unless a team's rules forbid it. Here it sleeps
// until a plugin wants it, ends as soon as it is to sleep again, and says which program somebody is at, so that the person sees it.
import * as theirs from '../../../refs/orca/src/main/computer/sidecar-transport/computer-sidecar-process'
import { RuntimeClientError } from '../../../refs/orca/src/main/computer/runtime-client-error'
import { getActiveRpcAgentSessionId } from '../../../refs/orca/src/main/runtime/rpc/callers/active-call'
import { isUsed, keptElsewhere, onWoken, untilAsleep } from '../src/asleep'
import { children } from '../src/computer'

export * from '../../../refs/orca/src/main/computer/sidecar-transport/computer-sidecar-process'

const HANDS = 'computer'
type Looked = { app?: { name?: string }; snapshot?: { app?: { name?: string }; window?: { title?: string } } } | null
export class ComputerSidecarProcess extends theirs.ComputerSidecarProcess {
  readonly #pending = new Set<Promise<unknown>>()
  constructor(entry: string) {
    super(entry)
    onWoken(HANDS, (on) => { if (!on) this.shutdown() })
    keptElsewhere(HANDS, async () => {
      await Promise.allSettled(this.#pending)
      await Promise.all(children)
    })
  }
  override async call(method: theirs.ComputerSidecarMethod, params: unknown): Promise<unknown> {
    const stop = untilAsleep(HANDS)
    if (!stop) throw new RuntimeClientError('unsupported_capability', 'Nobody can work other programs from here: the person has not opened that.')
    const { app } = params as { app?: string }, session = getActiveRpcAgentSessionId()
    if (app) isUsed({ name: HANDS, on: app, session })
    const call = super.call(method, params)
    this.#pending.add(call)
    try {
      const got = await call as Looked
      stop.throwIfAborted()
      const on = got?.snapshot?.window?.title || got?.snapshot?.app?.name || got?.app?.name
      if (on) isUsed({ name: HANDS, on, session })
      return got
    } finally { this.#pending.delete(call) }
  }
}
