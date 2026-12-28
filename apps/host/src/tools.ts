// The tools an agent has of Daoris's own: to look through what is known in the project it works in and keep something for whoever works there next, to ask the
// other projects, and for a companion to go through what they remember themselves. They are @daoris/character's. Here is only the way to them: an MCP server in this process, on the loopback address. Orca hands its address and a token to
// each maker's program.
import type { Tool } from '@daoris/character'
import { inTalk, withToolServer, type Approval, type HostNeeds } from '@daoris/refs/orca'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { conversations, type Orca } from './orca.ts'

const NAME = 'daoris'
/** They write in what is remembered and nowhere else, and reach nobody outside. All that they put otherwise stays as history, and the person can put it back. */
const annotations = { readOnlyHint: false, destructiveHint: false, openWorldHint: false }

/** `toolsIn` is what the agent of a conversation has now. */
export function openTools(toolsIn: (sessionId: string) => Tool[]) {
  /** Whose agent it is that calls, by the token it was given. */
  const tokens = new Map<string, string>(), equipped = new Set<string>()
  let address: Promise<string> | undefined

  const http = createServer((request, response) => {
    const sessionId = tokens.get((request.headers.authorization ?? '').replace(/^Bearer /, ''))
    if (!sessionId) return void response.writeHead(401).end()
    // Each request stands alone, so there is no stream to keep open and nothing to lose at a restart.
    if (request.method !== 'POST') return void response.writeHead(405).end()
    const server = new Server({ name: NAME, version: '0.0.0' }, { capabilities: { tools: {} } })
    server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: toolsIn(sessionId).map(({ name, description, parameters: inputSchema }) => ({ name, description, inputSchema, annotations })) }))
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      const said = (text: string, isError = false) => ({ content: [{ type: 'text' as const, text }], isError })
      try {
        // The person can have it kept elsewhere since the agent was started.
        const tool = toolsIn(sessionId).find(({ name }) => name === params.name)
        if (!tool) throw new Error(`there is no tool called ${params.name} here now. Tell the person what you would have kept`)
        return said(await tool.run(params.arguments ?? {}))
      } catch (error) {
        return said(error instanceof Error ? error.message : String(error), true)
      }
    })
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    response.on('close', () => void server.close())
    server
      .connect(transport as Parameters<Server['connect']>[0])
      .then(() => transport.handleRequest(request, response))
      .catch((error) => console.error('a tool call failed', error))
  })
  const listening = () => (address ??= once(http.listen(0, '127.0.0.1').unref(), 'listening').then(() => `http://127.0.0.1:${(http.address() as AddressInfo).port}`))

  return {
    /** Beside the tools that Orca gives a conversation, asked as its agent is started. */
    equip: (theirs: HostNeeds['resolveSessionToolServers']): HostNeeds['resolveSessionToolServers'] => async (record, ...about) => {
      const has = await inTalk(record.sessionId, () => theirs?.(record, ...about))
      if (!toolsIn(record.sessionId).length) return withToolServer(has)
      const token = randomUUID()
      tokens.set(token, record.sessionId)
      equipped.add(record.sessionId)
      return withToolServer(has, { name: NAME, url: await listening(), token }, record.provider)
    },
    /** Nobody is asked for leave to have something remembered, put otherwise or settled, however tight the person has it: it is only in what is remembered, also where
     *  that is a file of the person's, and can be put back. Claude's program asks all the same. */
    answerFor(orca: Orca): () => void {
      return orca.follow('agentSession.subscribeStatus', null, (event) => {
        const { sessionId, status } = event.type === 'status' ? event.session : ({} as { sessionId?: string; status?: string })
        if (status !== 'attention' || !equipped.has(sessionId!)) return
        void (async () => {
          const { page } = await conversations().history({ sessionId: sessionId!, direction: 'tail', limit: 20 })
          for (const { itemId, revision, body } of page.items) {
            // Codex's row has no name of the tool but the one in its question.
            const { kind, toolName, title, resolution, options } = body as Approval, isOurs = toolName?.startsWith(`mcp__${NAME}__`) || (!toolName && title?.startsWith(`Allow the ${NAME} MCP server to run tool `))
            const yes = kind === 'approval' && resolution.state === 'pending' && isOurs && options.find(({ intent }) => intent === 'allow_once')
            if (yes) await orca.act('agentSession.respondToApproval', sessionId!, { itemId, expectedRevision: revision, optionId: yes.id })
          }
        })().catch((error) => console.error('leave to remember something could not be given', error))
      })
    },
    close: () => void http.close()
  }
}
