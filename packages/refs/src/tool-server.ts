// Puts one more tool server beside those that Orca gives a conversation. Orca has a list of them for all conversations, and another for each bot, and no
// way in for one of a single conversation.
import { SessionMcpTools } from '../../../refs/orca/src/main/mcp-servers/session-mcp-tools'

const TOKEN = 'DAORIS_TOOLS_TOKEN'
/** These read a variable's name in what they are given, so the token itself stands in no command line. The others are given it as Orca gives them its own. */
const READS_NAMES = ['claude', 'pi']

export function withToolServer(theirs: SessionMcpTools = SessionMcpTools.none, server?: { name: string; url: string; token: string }, agent = ''): SessionMcpTools {
  if (!server) return theirs
  const { name, url, token } = server, byName = READS_NAMES.includes(agent)
  const own = { name, url, transport: 'http' as const, headers: { authorization: `Bearer ${byName ? `\${${TOKEN}}` : token}` } }
  // Orca makes these by itself alone. What it would check in one from outside is checked here: the address is this process's own.
  return Reflect.construct(SessionMcpTools as unknown as new (...of: unknown[]) => SessionMcpTools, [
    [...theirs.servers.filter((one) => one.name !== name), own], byName ? { ...theirs.env, [TOKEN]: token } : theirs.env, theirs.commandEnv, true, new Set([...theirs.hostNames, name]), theirs.front, theirs.botId, false
  ])
}
