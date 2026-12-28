// Stands in for the one way in which Orca works another program on this computer. There it is to be had by everybody, unless a team's rules forbid it. Here it sleeps
// until a plugin wants it, ends as soon as it is to sleep again, and says which program somebody is at, so that the person sees it.
import * as theirs from '../../../refs/orca/src/main/computer/sidecar-transport/computer-sidecar-process'
import { RuntimeClientError } from '../../../refs/orca/src/main/computer/runtime-client-error'
import { getActiveRpcAgentSessionId } from '../../../refs/orca/src/main/runtime/rpc/callers/active-call'
import { isAwake, isUsed, onWoken } from '../src/asleep'

export * from '../../../refs/orca/src/main/computer/sidecar-transport/computer-sidecar-process'

const HANDS = 'computer'
type Looked = { app?: { name?: string }; snapshot?: { app?: { name?: string }; window?: { title?: string } } } | null
export class ComputerSidecarProcess extends theirs.ComputerSidecarProcess {
  /** What the person sees written on a program, by what the agent calls it. */
  readonly #titles = new Map<string, string>()
  constructor(entry: string) {
    super(entry)
    onWoken(HANDS, (on) => { if (!on) this.shutdown() })
  }
  override async call(method: theirs.ComputerSidecarMethod, params: unknown): Promise<unknown> {
    if (!isAwake(HANDS)) throw new RuntimeClientError('unsupported_capability', 'Nobody can work other programs from here: the person has not opened that.')
    const { app = '' } = params as { app?: string }, session = getActiveRpcAgentSessionId(), tell = () => { const on = this.#titles.get(app); if (on) isUsed({ name: HANDS, on, session }) }
    tell()
    const got = await super.call(method, params) as Looked, title = got?.snapshot?.window?.title || got?.snapshot?.app?.name || got?.app?.name
    if (title) this.#titles.set(app, title)
    tell()
    return got
  }
}
