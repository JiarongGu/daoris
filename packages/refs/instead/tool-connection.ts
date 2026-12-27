// Stands in for where Orca lets an agent connect to one of the tools there are for everybody, so that it goes by the conversation the agent is in.
import * as theirs from '../../../refs/orca/src/main/mcp-servers/mcp-server-connection'
import { inTalk } from '../src/whose-tools'

export * from '../../../refs/orca/src/main/mcp-servers/mcp-server-connection'

export const mcpServerConnection: typeof theirs.mcpServerConnection = (runtime, caller, ...how) => inTalk(caller.callerSessionId, () => theirs.mcpServerConnection(runtime, caller, ...how))
