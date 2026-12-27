// Stands in for where Orca says by which project a bot has the tools there are for everybody. Where a conversation is known to be about one it is that.
import * as theirs from '../../../refs/orca/src/main/bots/workspaces/bot-project-session-context'
import { projectNow } from '../src/whose-tools'

export * from '../../../refs/orca/src/main/bots/workspaces/bot-project-session-context'

export const getBotMcpWorkspaceKey: typeof theirs.getBotMcpWorkspaceKey = (...of) => projectNow() ?? theirs.getBotMcpWorkspaceKey(...of)
export const resolveBotMcpWorkspaceKey: typeof theirs.resolveBotMcpWorkspaceKey = (bot, runtime) => (bot && projectNow()) || theirs.resolveBotMcpWorkspaceKey(bot, runtime)
