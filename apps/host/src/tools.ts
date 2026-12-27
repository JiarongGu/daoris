// The tool an agent has of Daoris's own where it works in a project whose memory is kept here: to keep something for whoever works there next. An MCP
// server in this process, on the loopback address. Orca hands its address and a token to each maker's program.
import { withToolServer, type Approval, type HostNeeds } from '@daoris/refs/orca'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { conversations, type Orca } from './orca.ts'
import type { Projects } from './projects.ts'

const NAME = 'daoris'
const REMEMBER = {
  name: 'remember',
  description: 'Keep something in mind for everybody who works in this project after you: a convention you were told, or what you learned here. Say it in one sentence that can be understood alone.',
  inputSchema: {
    type: 'object' as const,
    properties: {
      text: { type: 'string' },
      always: { type: 'boolean', description: 'True for what holds every time, such as a convention. Otherwise it is found when it comes up.' },
      replaces: { type: 'array', items: { type: 'integer' }, description: 'The numbers of what this takes the place of, or an empty list where it stands beside what you were shown.' }
    },
    required: ['text']
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
}

export function openTools(projects: Projects) {
  /** Whose agent it is that calls, by the token it was given. */
  const tokens = new Map<string, string>(), equipped = new Set<string>()
  let address: Promise<string> | undefined

  async function remember(sessionId: string, { text, always, replaces }: { text?: unknown; always?: unknown; replaces?: unknown }): Promise<string> {
    if (typeof text !== 'string' || !text.trim()) throw new Error('say what is to be kept, in `text`')
    const kept = await projects.learn(sessionId, { text: text.trim(), always: always === true, replaces: Array.isArray(replaces) ? replaces.map(Number) : undefined })
    if ('kept' in kept) return `Kept as ${kept.kept}.`
    return `Not kept yet. These hold now:\n${kept.mayReplace.map(({ id, text }) => `[${id}] ${text}`).join('\n')}\nCall again with the numbers yours takes the place of in \`replaces\`, or with an empty list if it stands beside them.`
  }

  const http = createServer((request, response) => {
    const sessionId = tokens.get((request.headers.authorization ?? '').replace(/^Bearer /, ''))
    if (!sessionId) return void response.writeHead(401).end()
    // Each request stands alone, so there is no stream to keep open and nothing to lose at a restart.
    if (request.method !== 'POST') return void response.writeHead(405).end()
    const server = new Server({ name: NAME, version: '0.0.0' }, { capabilities: { tools: {} } })
    server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: [REMEMBER] }))
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      const said = (text: string, isError = false) => ({ content: [{ type: 'text' as const, text }], isError })
      try {
        if (params.name !== REMEMBER.name) throw new Error(`there is no tool called ${params.name}`)
        return said(await remember(sessionId, params.arguments ?? {}))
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
      const has = await theirs?.(record, ...about)
      if ((await projects.keepsIn(record.sessionId)) === undefined) return withToolServer(has)
      const token = randomUUID()
      tokens.set(token, record.sessionId)
      equipped.add(record.sessionId)
      return withToolServer(has, { name: NAME, url: await listening(), token }, record.provider)
    },
    /** Nobody is asked for leave to have something remembered, however tight the person has it: it changes none of their files. Claude's program asks all
     *  the same, by the name of the tool. */
    answerFor(orca: Orca): () => void {
      return orca.follow('agentSession.subscribeStatus', null, (event) => {
        const { sessionId, status } = event.type === 'status' ? event.session : ({} as { sessionId?: string; status?: string })
        if (status !== 'attention' || !equipped.has(sessionId!)) return
        void (async () => {
          const { page } = await conversations().history({ sessionId: sessionId!, direction: 'tail', limit: 20 })
          for (const { itemId, revision, body } of page.items) {
            const { kind, toolName, resolution, options } = body as Approval
            const yes = kind === 'approval' && resolution.state === 'pending' && toolName === `mcp__${NAME}__${REMEMBER.name}` && options.find(({ intent }) => intent === 'allow_once')
            if (yes) await orca.act('agentSession.respondToApproval', sessionId!, { itemId, expectedRevision: revision, optionId: yes.id })
          }
        })().catch((error) => console.error('leave to remember something could not be given', error))
      })
    },
    close: () => void http.close()
  }
}
