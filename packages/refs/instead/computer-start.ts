// The queue checks before it awaits the runtime and the entry file. Check once more
// when both are ready, and let plugin shutdown wait for the actual child to leave.
import * as theirs from '../../../refs/orca/src/main/computer/sidecar-transport/computer-sidecar-launch'
import { RuntimeClientError } from '../../../refs/orca/src/main/computer/runtime-client-error'
import { isAwake } from '../src/asleep'
import { children } from '../src/computer'

export * from '../../../refs/orca/src/main/computer/sidecar-transport/computer-sidecar-launch'

export const startComputerSidecarChild: typeof theirs.startComputerSidecarChild = (...args) => {
  if (!isAwake('computer')) throw new RuntimeClientError('unsupported_capability', 'Computer use has stopped.')
  const child = theirs.startComputerSidecarChild(...args)
  const gone = new Promise<void>((resolve) => child.once('close', () => resolve()))
  children.add(gone)
  void gone.then(() => children.delete(gone))
  return child
}
