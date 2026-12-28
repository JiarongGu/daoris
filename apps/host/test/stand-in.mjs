// Stands in for an agent's program: `node stand-in.mjs <grok|opencode|copilot|codex|claude|pi> <its arguments>`. A real process
// speaking the maker's real protocol, doing the same thing whichever it is: it writes two pieces of an answer, waiting
// between them for the file STAND_IN_GO, asks to run a command, and then waits to be stopped. It runs nothing. A message
// can say in JSON what to ask: { command }, { title, command } for a maker whose question shows a title, with { also }
// for a command it has running beside, or { reads: path }.
// With STAND_IN_QUESTIONS, a list of { question, options }, it asks those instead. With STAND_IN_STAYS it starts
// a program of its own and leaves neither when its input closes nor of itself. What it was told goes to STAND_IN_REPORT,
// a line for every time it is told something.
//
// Two messages it works on, and is done with. { writes: { file: text } } writes those. { job } begins the job in job.txt
// and finishes it there. STAND_IN_LIMITS is a file that says until when which account is used up, { email: milliseconds }.
// `${email} has` in there is how often that account can have back at once what is used up, which Codex does when it is asked to.
// One that is stops between the two, and any other message finishes what was begun. One that is 'signed out' there does
// nothing at all. Asked to sign in, it does so at once, as whoever the file STAND_IN_PERSON names. With STAND_IN_PAGE it gives
// the pages its maker's gives and waits: for a browser to come back from the one, for the code 'right' of the other, or for the code
// it gave itself to be written into that file.
//
// With STAND_IN_SCRIPT, a module, it works through that instead and ends its turn: see ./notice.mjs. While the file
// STAND_IN_BROKEN names is there, it does not start, and while STAND_IN_HELD is, it is not done with starting. Asked for a title it says how the words began. The model `mini` holds little.
// Where the conversation comes to more, it refuses after a while as its maker does, and what it refused stays in its own record.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { text as whole } from 'node:stream/consumers'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const [, , agent, ...args] = process.argv
const VERSIONS = { grok: '0.1.0', opencode: '1.18.31', copilot: '1.0.130', codex: 'codex-cli 0.158.0', claude: '2.1.300 (Claude Code)', pi: '1.5.1' }
if (args.includes('--version')) {
  console.log(VERSIONS[agent])
  process.exit(0)
}
if (process.env.STAND_IN_BROKEN && existsSync(process.env.STAND_IN_BROKEN)) process.exit(1)
if (process.env.ORCA_AGENT_SESSION_ID && !args.includes('mcp')) while (existsSync(process.env.STAND_IN_HELD ?? '')) await delay(20)
if (agent === 'codex' && args.includes('mcp')) {
  console.log('[]')
  process.exit(0)
}
if (['claude', 'pi'].includes(agent) ? args.includes('text') : args[0] === 'exec') {
  const [, words = ''] = /First request:\n(.*)/.exec(await whole(process.stdin)) ?? []
  console.log(`About ${words.split(' ').slice(0, 3).join(' ')}`)
  process.exit(0)
}
if (agent === 'opencode' && args[0] === 'models') {
  console.log('stand/in\n{\n  "name": "Stand-in"\n}\nstand/mini\n{\n  "name": "Mini"\n}')
  process.exit(0)
}

/** What a message says to do. Orca may put what was said before in front of it. */
function order(heard) {
  const text = typeof heard === 'string' ? heard : heard.map((part) => part.text ?? '').join('')
  const last = text.slice(text.lastIndexOf('\n{') + 1)
  return { command: 'pwd', ...(last.startsWith('{') ? JSON.parse(last) : {}) }
}
/** The folder it was given for its account. */
const account = process.env[{ grok: 'GROK_HOME', opencode: 'XDG_DATA_HOME', copilot: 'COPILOT_HOME', codex: 'CODEX_HOME', claude: 'CLAUDE_CONFIG_DIR', pi: 'PI_CODING_AGENT_DIR' }[agent]]

/** The files each maker keeps its sign-in in, as far as Orca reads them. What is in them signs nobody in. */
const SIGN_IN = {
  claude: {
    file: join(account ?? '', '.claude.json'),
    write(email) {
      const kept = existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : {}
      writeFileSync(this.file, JSON.stringify({ ...kept, oauthAccount: { emailAddress: email, organizationUuid: `org-${email}` } }))
      const oauth = { accessToken: `access-${email}`, refreshToken: `refresh-${email}`, expiresAt: Date.now() + 86_400_000, subscriptionType: 'pro' }
      writeFileSync(join(account, '.credentials.json'), JSON.stringify({ claudeAiOauth: oauth }))
    },
    email() {
      return JSON.parse(readFileSync(this.file, 'utf8')).oauthAccount?.emailAddress
    }
  },
  codex: {
    file: join(account ?? '', 'auth.json'),
    write(email) {
      const claims = { email, exp: Math.floor(Date.now() / 1000) + 86_400, 'https://api.openai.com/auth': { chatgpt_user_id: `user-${email}`, chatgpt_account_id: `account-${email}`, chatgpt_plan_type: 'plus' } }
      const token = ['{}', JSON.stringify(claims), 'none'].map((part) => Buffer.from(part).toString('base64url')).join('.')
      const tokens = { id_token: token, access_token: token, refresh_token: `refresh-${email}`, account_id: `account-${email}` }
      writeFileSync(this.file, JSON.stringify({ auth_mode: 'chatgpt', tokens, last_refresh: new Date().toISOString() }))
    },
    email() {
      return JSON.parse(Buffer.from(JSON.parse(readFileSync(this.file, 'utf8')).tokens.id_token.split('.')[1], 'base64url')).email
    }
  }
}[agent]
/** What a test put into the host's environment and it was given all the same. */
const planted = Object.keys(process.env).filter((name) => process.env[name] === 'planted')
function letIn() {
  SIGN_IN.write(readFileSync(process.env.STAND_IN_PERSON, 'utf8').trim())
  if (process.env.STAND_IN_REPORT) appendFileSync(process.env.STAND_IN_REPORT, `${JSON.stringify({ planted, proxy: process.env.HTTPS_PROXY, heard: [] })}\n`)
}
/** A page on the maker's site that sends the browser back to this program, and what settles once it has come. */
async function pageThatReturns(page, path) {
  const state = randomUUID(), back = Promise.withResolvers()
  const server = createServer(({ url }, reply) => {
    const said = new URL(url, 'http://localhost').searchParams
    reply.end('You can close this page.')
    if (said.get('state') === state) back.resolve(said.get('error') ?? undefined)
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  return { state, back: back.promise, url: `${page}?${new URLSearchParams({ state, redirect_uri: `http://localhost:${server.address().port}${path}` })}` }
}
if (agent === 'claude' && args.includes('login')) {
  if (process.env.STAND_IN_PAGE) {
    const page = 'https://claude.ai/oauth/authorize', { state, back, url } = await pageThatReturns(page, '/callback')
    spawn(process.env.BROWSER, [url], { stdio: 'ignore', windowsHide: true })
    console.log(`Opening browser to sign in…\nIf the browser didn't open, visit: ${page}?${new URLSearchParams({ code: 'true', state })}\n`)
    const pasted = once(createInterface({ input: process.stdin }), 'line').then(([code]) => (code === `right#${state}` ? undefined : 'invalid code'))
    const why = await Promise.race([back, pasted])
    if (why) {
      console.error(`Login failed: ${why}`)
      process.exit(1)
    }
  }
  letIn()
  process.exit(0)
}
const email = SIGN_IN && existsSync(SIGN_IN.file) ? SIGN_IN.email() : undefined
const standing = () => process.env.STAND_IN_LIMITS && JSON.parse(readFileSync(process.env.STAND_IN_LIMITS, 'utf8'))[email]
const usedUpUntil = () => Number(standing()) || 0
/** How often it can have that back, and once more is said, having it back. */
const resets = () => (process.env.STAND_IN_LIMITS ? JSON.parse(readFileSync(process.env.STAND_IN_LIMITS, 'utf8'))[`${email} has`] : undefined)
function reset() {
  const all = JSON.parse(readFileSync(process.env.STAND_IN_LIMITS, 'utf8')), left = resets()
  if (left) writeFileSync(process.env.STAND_IN_LIMITS, JSON.stringify({ ...all, [email]: 0, [`${email} has`]: left - 1 }))
  return { outcome: left ? 'reset' : 'noCredit' }
}

const questions = JSON.parse(process.env.STAND_IN_QUESTIONS ?? 'null')
const report = { pid: process.pid, account, email, planted, draws: process.env.ORCA_CHAT_SCRATCH_DIR, path: process.env.PATH, proxy: process.env.HTTPS_PROXY, args, model: undefined, effort: undefined, knows: [], resumed: false, heard: [], answer: null, stopped: false }
function told(what) {
  Object.assign(report, what)
  // Orca also starts an agent to list its models or commands; that one is in no conversation.
  if (process.env.STAND_IN_REPORT && process.env.ORCA_AGENT_SESSION_ID) appendFileSync(process.env.STAND_IN_REPORT, `${JSON.stringify(report)}\n`)
}

/** How many tokens a model holds, and about how many a text is. */
const HOLDS = { mini: 4_000 }
const holds = () => HOLDS[String(report.model).split('/').at(-1)] ?? 200_000
const tokensIn = (text) => Math.ceil(text.length / 4)

const send = (frame) => process.stdout.write(`${JSON.stringify(frame)}\n`)
const waiting = new Map()
/** Sends a request of the agent's own and waits for the reply. */
const ask = (id, frame) =>
  new Promise((resolve) => {
    waiting.set(id, resolve)
    send(frame)
  })
let stop = () => {}
/** What it is at. It drops that when it is stopped, or for words it is to hear at once. */
let work = new AbortController()
function drop() {
  work.abort()
  work = new AbortController()
}

const script = process.env.STAND_IN_SCRIPT && (await import(pathToFileURL(process.env.STAND_IN_SCRIPT).href)).default
/** The MCP servers it was started with, by name: each an address and what to send along. */
let servers = {}
async function callTool(name, input) {
  const { url, headers } = servers.daoris
  const token = Object.entries(headers).map(([key, value]) => [key, value.replace(/\$\{(\w+)\}/g, (_, variable) => process.env[variable])])
  const response = await fetch(url, {
    method: 'POST',
    headers: { ...Object.fromEntries(token), 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: input } })
  })
  return (await response.json()).result.content[0].text
}

/** The one thing it does; `its` puts each step into the maker's words. Once it has dropped that, nothing more of it is written or asked,
 *  and it is not what ends the turn: whatever it was dropped for does. */
async function turn(heard, its) {
  if (standing() === 'signed out') return its.signedOut()
  const { signal } = work
  const say = Object.fromEntries(Object.entries(its).map(([name, does]) => [name, (...what) => (signal.aborted ? new Promise(() => {}) : does.apply(its, what))]))
  const stopped = new Promise((resolve) => (stop = () => (drop(), resolve({ isStopped: true }))))
  if (script) {
    const text = heard.map((part) => part.text ?? '').join('')
    // It asks leave for each, as its maker does where nothing says that it need not.
    const tool = (name, input, server = 'daoris') => say.use({ server, name, input }, () => (signal.aborted ? 'dropped' : server === 'daoris' ? callTool(name, input) : 'looked up'))
    // A picture is a part of its own, which each maker names in its own way.
    const pictures = heard.filter((part) => /image/i.test(part.type)).length
    const words = { agent, heard: text, told: report.told, pictures, model: report.model, effort: report.effort, mode: report.mode, folders: report.folders, leave: say.leave, plan: say.plan, look: say.look, edit: say.edit, piece: say.piece, whole: say.whole, tools: Object.keys(servers), usedUp: () => usedUpUntil() > Date.now(), write: say.write, mayRun: async (what) => (await say.ask({ command: what })) === 'allow', tool }
    words.mayWrite = async (...what) => (await say.askToWrite(...what)) === 'allow'
    const isTooLong = tokensIn(say.all?.() ?? text) > holds()
    const { isStopped, isFull, usedUp, failed } = (await Promise.race([stopped, isTooLong ? delay(400, { isFull: true }) : script(words)])) ?? {}
    if (isStopped) return its.end()
    if (isFull) return say.full()
    if (usedUp) return say.usedUp(usedUpUntil())
    return failed ? say.fail(failed) : say.end('completed')
  }
  // As an agent leaves a server running.
  const own = process.env.STAND_IN_STAYS && spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' })
  told({ heard: [...report.heard, heard], ...(own ? { started: own.pid } : {}) })
  const { writes, job } = order(heard)
  if (writes || job || process.env.STAND_IN_LIMITS) {
    for (const [file, text] of Object.entries(writes ?? {})) writeFileSync(file, text)
    if (job) appendFileSync('job.txt', `began ${job}\n`)
    say.piece('Working on it.')
    say.whole?.('Working on it.')
    if (usedUpUntil() > Date.now()) return say.usedUp(usedUpUntil())
    const begun = !writes && readFileSync('job.txt', 'utf8').trim().split('\n').at(-1).replace('began ', '')
    if (begun) appendFileSync('job.txt', `finished ${begun}\n`)
    return say.end('completed')
  }
  const goOn = async () => {
    say.piece('First words')
    while (process.env.STAND_IN_GO && !existsSync(process.env.STAND_IN_GO)) await delay(10)
    say.piece(' and the rest.')
    say.whole?.('First words and the rest.')
    told({ answer: await (questions ? say.choose() : say.ask(order(heard))) })
    return stopped
  }
  await Promise.race([stopped, goOn()])
  told({ stopped: true })
  its.end()
}

/** What it may do is an option of Copilot's conversation. The account here is one that has no `auto`. Its model is one too, and how hard that
 *  thinks, which it says of no other. */
const LEVELS = { 'stand/in': ['low', 'high'], 'stand/mini': ['low', 'medium'] }
const optionsOf = () => {
  if (agent !== 'copilot') return {}
  const model = report.model ?? 'stand/in', option = (id, category, currentValue, values) => ({ id, name: id, category, type: 'select', currentValue, options: values.map((value) => ({ value, name: value })) })
  return { configOptions: [option('allow_all', 'permissions', (report.mode ??= 'off'), ['off', 'on']), option('model', 'model', model, Object.keys(LEVELS)), option('reasoning_effort', 'thought_level', 'low', LEVELS[model])] }
}
const acp = {
  handle({ id, method, params, result }) {
    if (method === undefined) return waiting.get(id)?.(result)
    const reply = (value) => send({ jsonrpc: '2.0', id, result: value })
    const models = { currentModelId: report.model ?? 'stand/in', availableModels: [{ modelId: 'stand/in', name: 'Stand-in' }, { modelId: 'stand/mini', name: 'Mini' }] }
    if (method === 'initialize') {
      const agentCapabilities = { loadSession: true, promptCapabilities: { image: true } }
      return reply({ protocolVersion: 1, agentCapabilities, agentInfo: { name: agent, version: VERSIONS[agent] }, _meta: { modelState: models } })
    }
    if (params?.mcpServers) {
      servers = Object.fromEntries(params.mcpServers.map(({ name, url, headers }) => [name, { url, headers: Object.fromEntries(headers.map((one) => [one.name, one.value])) }]))
    }
    if (method === 'session/new') return reply({ sessionId: `ses_${randomUUID()}`, models, ...optionsOf() })
    if (method === 'session/load') return told({ resumed: true }), reply({ models, ...optionsOf() })
    if (method === 'session/set_config_option') return (report[{ allow_all: 'mode', model: 'model' }[params.configId] ?? 'effort'] = params.value), reply(optionsOf())
    if (method === 'session/set_model') return (report.model = params.modelId), reply({})
    if (method === 'session/cancel') return stop()
    if (method === 'session/prompt') {
      const { sessionId } = params
      const _meta = { promptId: params._meta?.promptId }
      const update = (value) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: value, _meta } })
      const messageId = `msg_${randomUUID()}`
      const toolCallId = `call_${randomUUID()}`
      const permitted = async (toolCall) => {
        const options = [
          { optionId: 'yes', name: 'Allow', kind: 'allow_once' },
          { optionId: 'no', name: 'Reject', kind: 'reject_once' }
        ]
        const request = { jsonrpc: '2.0', id: toolCall.toolCallId, method: 'session/request_permission', params: { sessionId, toolCall, options } }
        return { yes: 'allow', no: 'deny' }[(await ask(toolCall.toolCallId, request)).outcome.optionId]
      }
      return void turn(params.prompt, {
        piece: (text) => update({ sessionUpdate: 'agent_message_chunk', messageId, content: { type: 'text', text } }),
        write: (text) => update({ sessionUpdate: 'agent_message_chunk', messageId: `msg_${randomUUID()}`, content: { type: 'text', text } }),
        // As OpenCode does: a row for the call first, then the question, whose title is the command or the file.
        async ask({ command, title = command, reads, also }) {
          if (also) update({ sessionUpdate: 'tool_call', toolCallId: `${toolCallId}-also`, title: also, kind: 'execute', status: 'in_progress', rawInput: { command: also } })
          const call = reads ? { title: 'read', kind: 'read', rawInput: { filePath: reads } } : { title, kind: 'execute', rawInput: { command } }
          const toolCall = { toolCallId, status: 'pending', ...call, title: reads ?? title }
          update({ sessionUpdate: 'tool_call', toolCallId, status: 'pending', ...call })
          return permitted(toolCall)
        },
        // Neither puts what it writes into words. OpenCode's title is the file, and its question holds a diff for the text.
        async askToWrite(file, text, also) {
          const grok = agent === 'grok'
          if (also) update({ sessionUpdate: 'tool_call', toolCallId: `${toolCallId}-also`, title: also, kind: 'read', status: 'in_progress', rawInput: { filePath: file } })
          const call = { toolCallId, kind: 'edit', status: 'pending', title: grok ? 'Write `notice.txt`' : 'write', rawInput: { [grok ? 'file_path' : 'filePath']: file, content: text } }
          update({ sessionUpdate: 'tool_call', ...call })
          return permitted(grok ? call : { ...call, title: file, rawInput: { filepath: file, diff: text } })
        },
        // Grok calls every server's tools through one of its own; OpenCode puts the server and the tool in one name.
        async use({ server, name, input }, call) {
          const toolCallId = `call_${randomUUID()}`
          const through = { title: 'use_tool', rawInput: { tool_name: `${server}__${name}`, arguments: input }, _meta: { 'x.ai/tool': { name: 'use_tool' } } }
          const toolCall = { toolCallId, kind: 'other', status: 'pending', ...(agent === 'grok' ? through : { title: `${server}_${name}`, rawInput: input }) }
          update({ sessionUpdate: 'tool_call', ...toolCall })
          const said = (await permitted(toolCall)) === 'allow' ? await call() : 'refused'
          update({ sessionUpdate: 'tool_call_update', toolCallId, status: 'completed' })
          return said
        },
        // Grok's own request. Orca keeps OpenCode 1.x from asking, since it could not take the answer.
        async choose() {
          const asked = questions.map(({ question, options }) => ({ question, options: options.map((label) => ({ label })) }))
          const request = { jsonrpc: '2.0', id: toolCallId, method: '_x.ai/ask_user_question', params: { sessionId, toolCallId, questions: asked } }
          return (await ask(toolCallId, request)).answers
        },
        look(file, text) {
          const toolCallId = `call_${randomUUID()}`
          update({ sessionUpdate: 'tool_call', toolCallId, title: 'read', kind: 'read', status: 'in_progress', rawInput: { filePath: file } })
          update({ sessionUpdate: 'tool_call_update', toolCallId, status: 'completed', content: [{ type: 'content', content: { type: 'text', text } }] })
        },
        fail: (message) => send({ jsonrpc: '2.0', id, error: { code: -32000, message } }),
        full: () => send({ jsonrpc: '2.0', id, error: { code: -32603, message: 'Prompt is too long' } }),
        end: (how) => reply({ stopReason: how ? 'end_turn' : 'cancelled' })
      })
    }
    if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
  }
}

let threadId
/** The turns of the conversation, for Codex keeps them itself and is asked to go back. It writes them down in the folder of its
 *  account, and something of each into its databases, which its settings may have elsewhere. */
let turns = []
const rollout = () => join(account, 'sessions', '2026', '12', '26', `rollout-2026-12-26T01-02-03-${threadId}.jsonl`)
function keepTurns() {
  mkdirSync(dirname(rollout()), { recursive: true })
  // Each took 100 tokens, 40 of them out of what was kept, and wrote 20.
  const took = (times) => ({ input_tokens: 100 * times, cached_input_tokens: 40 * times, output_tokens: 20 * times, reasoning_output_tokens: 0, total_tokens: 120 * times })
  const rows = [{ type: 'session_meta', payload: { id: threadId, cwd: process.cwd() } }, ...turns.flatMap(({ timestamp, model, effort, ...payload }, at) => [
    { timestamp, type: 'turn_context', payload: { turn_id: payload.id, model, effort } }, { timestamp, type: 'event_msg', payload: { ...payload, timestamp, model, effort } },
    { timestamp, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: took(1), total_token_usage: took(at + 1) } } }
  ])]
  writeFileSync(rollout(), rows.map((row) => `${JSON.stringify({ timestamp: new Date().toISOString(), ...row })}\n`).join(''))
  const settings = existsSync(join(account, 'config.toml')) ? readFileSync(join(account, 'config.toml'), 'utf8') : ''
  const databases = process.env.CODEX_SQLITE_HOME ?? JSON.parse(/^sqlite_home = (".*?")/m.exec(settings)?.[1] ?? 'null') ?? account
  writeFileSync(join(databases, 'stand-in.sqlite'), threadId)
}
/** What was put into the running turn. Codex reads it at its next step, which here is as soon as none of the turn's tools is at work.
 *  It has one turn at a time, and ends none with something in it unread. */
const steers = []
let toolsAtWork = 0, readOn
async function signInToCodex(type, reply) {
  const loginId = randomUUID(), site = 'https://auth.openai.com', userCode = 'WDJB-MJHT7'
  const over = (error = null) => {
    if (!error) letIn()
    send({ method: 'account/login/completed', params: { loginId, success: !error, error } })
  }
  if (type === 'chatgptDeviceCode') {
    reply({ type, loginId, verificationUrl: `${site}/codex/device`, userCode })
    while (process.env.STAND_IN_PAGE && !(existsSync(process.env.STAND_IN_PAGE) && readFileSync(process.env.STAND_IN_PAGE, 'utf8').includes(userCode))) await delay(50)
    return over()
  }
  if (!process.env.STAND_IN_PAGE) return reply({ type, loginId, authUrl: `${site}/oauth/authorize` }), over()
  const { back, url } = await pageThatReturns(`${site}/oauth/authorize`, '/auth/callback')
  reply({ type, loginId, authUrl: url })
  over(await back)
}
const window = (resetsAt) => ({ usedPercent: resetsAt ? 100 : 20, windowDurationMins: 300, resetsAt: Math.ceil((resetsAt || Date.now() + 3_600_000) / 1000) })
const codex = {
  async handle({ id, method, params, result }) {
    if (method === undefined) return waiting.get(id)?.(result)
    if (id === undefined) return
    const reply = (value) => send({ id, result: value })
    const notify = (name, value) => send({ method: name, params: { threadId, ...value } })
    const LISTS = {
      'model/list': { data: [['stand-in', 'Stand-in'], ['mini', 'Mini']].map(([model, displayName], at) => ({ model, displayName, isDefault: at === 0, supportedReasoningEfforts: ['low', 'high'].map((reasoningEffort) => ({ reasoningEffort, description: '' })), defaultReasoningEffort: 'low' })), nextCursor: null },
      'config/read': { config: {}, origins: {} },
      'account/read': { account: null, requiresOpenaiAuth: false },
      'skills/list': { data: [] },
      'thread/backgroundTerminals/list': { data: [], nextCursor: null },
      'thread/turns/list': { data: turns.toReversed().map(({ id }) => ({ id })), nextCursor: null },
      'thread/read': { thread: { id: threadId, status: { type: 'idle' }, historyMode: 'paginated' } },
      'account/rateLimits/read': { rateLimits: { limitId: 'codex', planType: 'plus', primary: window(usedUpUntil()), secondary: null }, ...(resets() !== undefined && { rateLimitResetCredits: { availableCount: resets(), credits: [] } }) },
      initialize: {},
      'skills/extraRoots/set': {}
    }
    if (method in LISTS) return reply(LISTS[method])
    if (method === 'account/login/start') return void signInToCodex(params.type, reply)
    if (method === 'account/rateLimitResetCredit/consume') return reply(reset())
    if (method === 'thread/start' || method === 'thread/resume') {
      report.told = params.developerInstructions
      threadId = params.threadId ?? randomUUID()
      if (method === 'thread/start') keepTurns()
      else {
        if (!existsSync(rollout())) return send({ id, error: { code: -32600, message: `no rollout found for thread id ${threadId}` } })
        turns = readFileSync(rollout(), 'utf8').trim().split('\n').map((row) => JSON.parse(row).payload).filter(({ type }) => type === 'user_message')
        told({ resumed: true })
      }
      report.model = params.model ?? 'stand-in'
      const { 'mcp_servers.daoris.url': url, 'mcp_servers.daoris.http_headers': headers } = params.config ?? {}
      if (url) servers = { daoris: { url, headers } }
      return reply({ thread: { id: threadId }, model: report.model })
    }
    if (method === 'turn/interrupt') return reply({}), stop()
    if (method === 'turn/steer' && readOn) {
      steers.push(params)
      reply({ turnId: params.expectedTurnId })
      return toolsAtWork ? undefined : readOn()
    }
    if (method === 'thread/revert') {
      turns = turns.slice(0, turns.findIndex(({ id }) => id === params.beforeTurnId))
      keepTurns()
      return reply({ thread: { id: threadId } })
    }
    if (method === 'turn/start') {
      const turnId = randomUUID()
      if (params.model) report.model = params.model
      if (params.effort) report.effort = params.effort
      report.mode = `${params.approvalPolicy} ${params.sandboxPolicy?.type}`
      report.knows = turns.map(({ message }) => message)
      turns.push({ type: 'user_message', id: turnId, message: params.input.map(({ text }) => text ?? '').join(''), timestamp: new Date().toISOString(), model: report.model, effort: report.effort ?? 'low' })
      keepTurns()
      const itemId = `reply-${turnId}`
      // Told so, it makes a summary of all there was, and says only after that that it has these words.
      if (script && turns.at(-1).message.split('\n').at(-1).includes('SUMS')) {
        notify('item/completed', { turnId, item: { type: 'contextCompaction', id: `summary-${turnId}` } })
        await delay(300)
      }
      reply({ turn: { id: turnId, status: 'inProgress' } })
      notify('thread/status/changed', { status: { type: 'active' } })
      notify('turn/started', { turn: { id: turnId, status: 'inProgress' } })
      const read = (id, clientId) => {
        for (const step of ['item/started', 'item/completed']) notify(step, { turnId, item: { type: 'userMessage', id, clientId, content: [] } })
      }
      read(`user-${turnId}`, params.clientUserMessageId)
      notify('item/started', { turnId, item: { type: 'agentMessage', id: itemId, text: '' } })
      const say = {
        all: () => turns.map(({ message }) => message).join(''),
        piece: (delta) => notify('item/agentMessage/delta', { turnId, itemId, delta }),
        whole: (text) => notify('item/completed', { turnId, item: { type: 'agentMessage', id: itemId, text } }),
        write(text) {
          const id = `reply-${randomUUID()}`
          notify('item/started', { turnId, item: { type: 'agentMessage', id, text: '' } })
          notify('item/completed', { turnId, item: { type: 'agentMessage', id, text } })
        },
        async ask({ command }) {
          const call = { type: 'commandExecution', id: `command-${turnId}`, command, cwd: process.cwd(), status: 'inProgress', commandActions: [] }
          notify('item/started', { turnId, item: call })
          const request = { threadId, turnId, itemId: call.id, command, availableDecisions: ['accept', 'decline', 'cancel'] }
          const { decision } = await ask(turnId, { id: turnId, method: 'item/commandExecution/requestApproval', params: request })
          return { accept: 'allow', decline: 'deny' }[decision]
        },
        // The question names the change, whose files and texts are in its row.
        async askToWrite(file, text) {
          const id = `change-${turnId}`
          notify('item/started', { turnId, item: { type: 'fileChange', id, changes: [{ path: file, kind: { type: 'add' }, diff: text }], status: 'inProgress' } })
          const { decision } = await ask(id, { id, method: 'item/fileChange/requestApproval', params: { threadId, turnId, itemId: id, reason: null, grantRoot: null } })
          return { accept: 'allow', decline: 'deny' }[decision]
        },
        look(file, text) {
          const item = { type: 'commandExecution', id: `look-${randomUUID()}`, command: `cat ${file}`, cwd: process.cwd(), commandActions: [{ type: 'read', command: `cat ${file}`, name: file, path: file }] }
          notify('item/started', { turnId, item: { ...item, status: 'inProgress' } })
          notify('item/completed', { turnId, item: { ...item, status: 'completed', aggregatedOutput: text, exitCode: 0 } })
        },
        async use({ server, name, input }, call) {
          const id = `tool-${randomUUID()}`
          const item = { type: 'mcpToolCall', id, server, tool: name, arguments: input }
          toolsAtWork++
          notify('item/started', { turnId, item: { ...item, status: 'inProgress' } })
          const _meta = { codex_approval_kind: 'mcp_tool_call', tool_params: input }
          const message = `Allow the ${server} MCP server to run tool "${name}"?`
          const request = { threadId, turnId, serverName: server, mode: 'form', message, requestedSchema: { type: 'object', properties: {} }, _meta }
          const { action } = await ask(id, { id, method: 'mcpServer/elicitation/request', params: request })
          const said = action === 'accept' ? await call() : 'refused'
          notify('item/completed', { turnId, item: { ...item, status: 'completed' } })
          if (!--toolsAtWork) readOn?.()
          return said
        },
        async choose() {
          const asked = questions.map(({ question, options }, at) => ({ id: `question-${at}`, header: question, question, options: options.map((label) => ({ label })) }))
          const request = { threadId, turnId, itemId: `question-${turnId}`, questions: asked }
          const { answers } = await ask(turnId, { id: turnId, method: 'item/tool/requestUserInput', params: request })
          return Object.fromEntries(asked.map(({ id, question }) => [question, answers[id].answers[0]]))
        },
        signedOut() {
          const error = { message: 'Your access token could not be refreshed. Please log out and sign in again.', codexErrorInfo: 'unauthorized', additionalDetails: null }
          notify('error', { turnId, willRetry: false, error })
          this.end('failed', error)
        },
        fail(message) {
          const error = { message, codexErrorInfo: null, additionalDetails: null }
          notify('error', { turnId, willRetry: false, error })
          readOn = undefined
          notify('thread/status/changed', { status: { type: 'idle' } })
          notify('turn/completed', { turn: { id: turnId, status: 'failed', error } })
        },
        full() {
          const error = { message: "Codex ran out of room in the model's context window. Start a new thread or clear earlier history before retrying.", codexErrorInfo: 'contextWindowExceeded', additionalDetails: null }
          notify('error', { turnId, willRetry: false, error })
          this.end('failed', error)
        },
        usedUp(until) {
          const error = { message: "You've hit your usage limit.", codexErrorInfo: 'usageLimitExceeded' }
          notify('account/rateLimits/updated', { rateLimits: { limitId: 'codex', primary: window(until), secondary: null } })
          notify('error', { turnId, error, willRetry: false })
          this.end('failed', error)
        },
        end(status = 'interrupted', error) {
          const used = { totalTokens: 1000, inputTokens: 900, cachedInputTokens: 0, outputTokens: 100, reasoningOutputTokens: 0 }
          readOn = undefined
          notify('thread/tokenUsage/updated', { turnId, tokenUsage: { total: used, last: used, modelContextWindow: holds() } })
          notify('thread/status/changed', { status: { type: 'idle' } })
          notify('turn/completed', { turn: { id: turnId, status, error } })
        }
      }
      readOn = () => {
        if (steers.length) drop()
        for (const { clientUserMessageId, input } of steers.splice(0)) {
          read(`user-${randomUUID()}`, clientUserMessageId)
          void turn(input, say)
        }
      }
      return void turn(params.input, say)
    }
    send({ id, error: { code: -32601, message: 'method not found' } })
  }
}

/** Pi has a line protocol of its own, and nothing in it to ask leave with: it does what it is told to. */
const pi = {
  file: args.includes('--session') ? args[args.indexOf('--session') + 1] : join(account ?? '', 'sessions', `${randomUUID()}.jsonl`),
  handle({ id, type: command, message }) {
    const reply = (data) => send({ id, type: 'response', command, success: true, data })
    const model = { provider: 'stand', id: 'in', name: 'Stand-in', reasoning: false, contextWindow: holds() }
    const ANSWERS = {
      get_state: { model, sessionFile: pi.file, isStreaming: false, isCompacting: false, pendingMessageCount: 0 },
      get_available_models: { models: [model] }, get_commands: { commands: [] }, get_entries: { entries: [], leafId: null }, get_session_stats: { sessionFile: pi.file }
    }
    if (command === 'abort') return stop(), reply({})
    if (command !== 'prompt') return reply(ANSWERS[command] ?? {})
    mkdirSync(dirname(pi.file), { recursive: true })
    writeFileSync(pi.file, `${JSON.stringify({ type: 'session', cwd: process.cwd() })}\n`)
    const said = (role, text, more) => send({ type: 'message_end', message: { role, content: [{ type: 'text', text }], ...more } })
    send({ type: 'agent_start' })
    said('user', message)
    reply({ disposition: 'started' })
    let words = ''
    void turn([{ type: 'text', text: message }], {
      write: (text) => (words = text),
      ask: async () => 'allow',
      end(how) {
        said('assistant', words, { stopReason: how ? 'stop' : 'aborted' })
        for (const type of ['agent_end', 'agent_settled']) send({ type })
      }
    })
  }
}

function claudeStandIn() {
  const option = (name) => {
    const at = args.findIndex((argument) => argument === name || argument.startsWith(`${name}=`))
    return at < 0 ? undefined : (args[at].split('=')[1] ?? args[at + 1])
  }
  const resumed = option('--resume')
  const session = resumed ?? option('--session-id') ?? randomUUID()
  if (resumed) report.resumed = true
  servers = JSON.parse(option('--mcp-config') ?? '{}').mcpServers ?? {}
  const permissionMode = args.includes('--dangerously-skip-permissions') ? 'bypassPermissions' : (option('--permission-mode') ?? 'default')
  report.mode = permissionMode
  let model = (report.model = option('--model') ?? 'stand-in')
  report.effort = option('--effort')
  const usage = { input_tokens: 1, output_tokens: 1 }
  const message = (content) => ({ id: `msg_${randomUUID()}`, type: 'message', role: 'assistant', model, content, stop_reason: null, usage })
  const say = (frame) => send({ session_id: session, uuid: randomUUID(), parent_tool_use_id: null, ...frame })
  // Claude keeps a transcript in the account's folder. Orca looks for it before it resumes, and so does Claude.
  const folder = join(account, 'projects', process.cwd().replace(/[^a-zA-Z0-9]/g, '-'))
  const transcript = join(folder, `${session}.jsonl`)
  if (resumed && !existsSync(transcript)) {
    console.error(`No conversation found with session ID: ${resumed}`)
    process.exit(1)
  }
  const rows = existsSync(transcript) ? readFileSync(transcript, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : []
  // A copied one has a title in it too.
  const remembered = rows.filter(({ message }) => message)
  const remember = (frame) => {
    mkdirSync(folder, { recursive: true })
    const row = { uuid: randomUUID(), ...frame, parentUuid: remembered.at(-1)?.uuid ?? null, sessionId: session, cwd: process.cwd(), timestamp: new Date().toISOString() }
    remembered.push(row)
    appendFileSync(transcript, `${JSON.stringify(row)}\n`)
  }
  const texts = () => remembered.map(({ message }) => (typeof message.content === 'string' ? message.content : message.content.map(({ text }) => text).join('')))
  // What it knows of the conversation when it is started: the texts of its transcript.
  report.knows = texts()
  const begin = (name, input) => {
    const id = `toolu_${randomUUID()}`
    say({ type: 'assistant', message: message([{ type: 'tool_use', id, name, input }]) })
    return id
  }
  const mayUse = (name, input, description, id = begin(name, input)) =>
    ask(id, { type: 'control_request', request_id: id, request: { subtype: 'can_use_tool', tool_name: name, display_name: name.split('__').at(-1), input, description, tool_use_id: id } })
  const over = (id, text = 'ok', is_error = false) => say({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text, is_error }] } })
  const roster = (tasks) => say({ type: 'system', subtype: 'background_tasks_changed', tasks })
  const event = (value) => say({ type: 'stream_event', event: value })
  const result = (how, more) =>
    say({ type: 'result', subtype: how ? 'success' : 'error_during_execution', is_error: !how, terminal_reason: how ? 'completed' : 'aborted_streaming', duration_ms: 1, duration_api_ms: 1, num_turns: 1, total_cost_usd: 0, usage, modelUsage: {}, permission_denials: [], ...more })
  const left = new Map()
  /** There while a command goes on that it left running. */
  const leftover = join(folder, `${session}.left`)
  const over_ = (task, status, summary) => {
    rmSync(leftover, { force: true })
    say({ type: 'system', subtype: 'task_notification', task_id: task.task_id, run_id: task.run_id, tool_use_id: task.tool_use_id, status, summary })
  }
  // Started again, Claude first takes note, in a turn nobody called for, that such a command ended with the program before. It has
  // the words it was started for by then, and answers them in a turn of their own once that is over.
  let noting
  function takeNote() {
    if (!resumed || !existsSync(leftover)) return
    const task = JSON.parse(readFileSync(leftover, 'utf8'))
    over_(task, 'stopped', "It didn't finish before the previous session ended")
    event({ type: 'message_start', message: message([]) })
    if (/--tell-me/.test(task.description)) say({ type: 'assistant', message: message([{ type: 'text', text: 'It went out.' }]) })
    noting = async () => {
      noting = undefined
      await delay(100)
      result('success', { num_turns: 0 })
      await delay(200)
    }
  }
  // It carries out one tool after another. Words that are to be heard now cut off the one it is at, and the rest is not begun.
  let line = Promise.resolve()
  const underWay = new Set()
  function cutOff() {
    drop()
    line = Promise.resolve()
    for (const [at, end] of [...underWay].entries()) {
      end(at ? "The user doesn't want to take this action right now. STOP what you are doing and wait for the user to tell you how to proceed." : 'The tool call was interrupted before a result was received. It may or may not have completed on the server — verify before assuming it succeeded, and retry if needed.', true)
    }
  }
  const use = ({ server, name, input }, call) =>
    new Promise((resolve) => {
      const whole = `mcp__${server}__${name}`
      const id = begin(whole, input)
      const end = (text, is_error = false) => {
        if (!underWay.delete(end)) return
        say({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text, is_error }] } })
        resolve(text)
      }
      underWay.add(end)
      line = line.then(async () => {
        if (underWay.has(end)) end((await mayUse(whole, input, undefined, id)).behavior === 'allow' ? await call() : 'refused')
      })
    })
  return {
    handle(frame) {
      if (frame.type === 'control_response') return waiting.get(frame.response.request_id)?.(frame.response.response)
      if (frame.type === 'control_request') {
        const { subtype, settings, task_id } = frame.request
        if (subtype === 'set_model') model = report.model = frame.request.model
        if (subtype === 'apply_flag_settings') Object.assign(report, { effort: settings.effortLevel ?? report.effort, folders: settings.permissions?.additionalDirectories ?? report.folders })
        const efforts = { supportsEffort: true, supportedEffortLevels: ['low', 'high'] }
        const response = {
          // It says how hard it thinks also where nobody chose that.
          get_settings: { model, permissionMode, applied: { model, effort: report.effort ?? 'low' } },
          get_context_usage: { model, totalTokens: holds() / 4, maxTokens: holds(), percentage: 25, categories: [{ name: 'Messages', tokens: holds() / 4 }] }
        }[subtype] ?? { commands: [], models: [['stand-in', 'Stand-in'], ['mini', 'Mini']].map(([value, displayName]) => ({ value, displayName, description: displayName, ...efforts })), capabilities: ['msg_lifecycle_v1'] }
        send({ type: 'control_response', response: { subtype: 'success', request_id: frame.request_id, response } })
        if (subtype === 'initialize') say({ type: 'system', subtype: 'init', model, cwd: process.cwd(), tools: ['Bash'], permissionMode }), takeNote()
        if (subtype === 'interrupt') stop()
        if (subtype === 'stop_task') over_(left.get(task_id), 'stopped', 'stopped'), roster([])
        return
      }
      if (frame.type !== 'user') return
      if (noting) void noting().then(() => hear(frame))
      else hear(frame)
    }
  }
  function hear(frame) {
    if (frame.priority === 'now') cutOff()
    remember(frame)
    send({ ...frame, session_id: session })
    answer(frame.message.content)
  }
  /** `origin` is there for what nobody told it. */
  function answer(content, origin) {
      const reply = message([])
      // Orca has it owe an answer until it says that it is idle again.
      say({ type: 'system', subtype: 'session_state_changed', state: 'running' })
      event({ type: 'message_start', message: reply })
      event({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
      void turn(content, {
        all: () => texts().join(''),
        piece: (text) => event({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }),
        whole(text) {
          event({ type: 'content_block_stop', index: 0 })
          const whole = { uuid: randomUUID(), type: 'assistant', message: { ...reply, content: [{ type: 'text', text }] } }
          say(whole)
          // By this number Orca knows it for the answer it was shown while it was written.
          remember({ ...whole, apiBlockIndex: 0 })
        },
        write(text) {
          const whole = { uuid: randomUUID(), type: 'assistant', message: message([{ type: 'text', text }]) }
          say(whole)
          remember(whole)
        },
        use,
        /** Begins a command and goes on without waiting for it. Where that is over after a while, it wakes by itself. */
        leave(command, after) {
          const input = { command, run_in_background: true }
          const id = begin('Bash', input)
          const task = { task_id: `b-${id}`, run_id: `run-${id}`, tool_use_id: id, description: command, task_type: 'local_bash' }
          left.set(task.task_id, task)
          say({ type: 'system', subtype: 'task_started', is_backgrounded: true, ...task })
          roster([task])
          over(id, 'It is running in the background.')
          writeFileSync(leftover, JSON.stringify(task))
          if (after) setTimeout(() => (over_(task, 'completed', `${command} completed`), roster([]), answer([{ type: 'text', text: `<task-notification>${command} is over.` }], { kind: 'task-notification', runId: task.run_id })), after)
        },
        look: (file, text) => over(begin('Read', { file_path: file }), text),
        /** Puts one text in a file in the place of another. */
        edit(file, before, after) {
          const id = begin('Edit', { file_path: file, old_string: before, new_string: after })
          writeFileSync(file, readFileSync(file, 'utf8').replace(before, () => after))
          over(id)
        },
        /** The steps it means to take, each with how far it has got. */
        plan: (steps) => over(begin('TodoWrite', { todos: steps.map(([content, status]) => ({ content, status, activeForm: content })) })),
        askToWrite: async (file, text) => (await mayUse('Write', { file_path: file, content: text }, 'notice.txt')).behavior,
        async ask({ command, reads }) {
          const [name, input] = reads ? ['Read', { file_path: reads }] : ['Bash', { command }], id = begin(name, input)
          const { behavior } = await mayUse(name, input, undefined, id)
          if (script) over(id, behavior === 'allow' ? 'ok' : "The user doesn't want to proceed with this tool use.", behavior !== 'allow')
          return behavior
        },
        async choose() {
          const asked = questions.map(({ question, options }) => ({ header: question, question, multiSelect: false, options: options.map((label) => ({ label, description: label })) }))
          return (await mayUse('AskUserQuestion', { questions: asked })).updatedInput.answers
        },
        signedOut() {
          const text = 'Invalid API key · Please run /login'
          say({ type: 'assistant', error: 'authentication_failed', message: { ...message([{ type: 'text', text }]), model: '<synthetic>' } })
          this.end('success', { is_error: true, api_error_status: 401, result: text })
        },
        fail(text) {
          say({ type: 'assistant', error: 'server_error', message: { ...message([{ type: 'text', text }]), model: '<synthetic>' } })
          this.end('success', { is_error: true, api_error_status: 529, result: text })
        },
        full() {
          const text = 'Prompt is too long'
          say({ type: 'assistant', error: 'invalid_request', message: { ...message([{ type: 'text', text }]), model: '<synthetic>' } })
          this.end('success', { is_error: true, api_error_status: 400, result: text })
        },
        usedUp(until) {
          const text = "You've hit your session limit"
          say({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected', rateLimitType: 'five_hour', resetsAt: Math.ceil(until / 1000) } })
          say({ type: 'assistant', error: 'rate_limit', message: message([{ type: 'text', text }]) })
          this.end('success', { is_error: true, api_error_status: 429, result: text })
        },
        end(how, more) {
          result(how, { ...(origin && { origin }), ...more })
          say({ type: 'system', subtype: 'session_state_changed', state: 'idle' })
        }
      })
  }
}

const { handle } = { grok: acp, opencode: acp, copilot: acp, codex, pi, claude: agent === 'claude' && claudeStandIn() }[agent]
createInterface({ input: process.stdin })
  .on('line', (line) => handle(JSON.parse(line)))
  .on('close', () => (process.env.STAND_IN_STAYS ? setInterval(() => {}, 1000) : process.exit(0)))
