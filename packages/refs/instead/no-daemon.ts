// Stands in for the program that Orca has keep its terminals while it is away. Nothing of Daoris's goes on once it is closed, so there is none, and
// a terminal runs in the host as Orca has it where that program cannot be started.
import * as theirs from '../../../refs/orca/src/main/orcad/daemon/orcad-daemon-supervision'

export * from '../../../refs/orca/src/main/orcad/daemon/orcad-daemon-supervision'

export const startOrcadDaemon: typeof theirs.startOrcadDaemon = async () => ({ state: 'unavailable', reason: 'Daoris keeps no terminals while it is closed' })
export const stopOrcadDaemon: typeof theirs.stopOrcadDaemon = async () => {}
