// Drives the built host as a window would: a separate process, JSON-RPC over its standard input and output.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import type { TestContext } from 'node:test'
import { pathToFileURL } from 'node:url'

const ROOT = join(import.meta.dirname, '..', '..', '..')
const HOST = join(import.meta.dirname, '..', 'dist', 'main.js')
/** What Node has compiled of the host stays here from one start to the next. The bundle is some 100 MB, and to compile it anew is a good
 *  part of a start, and more of it where the computer is busy. */
const COMPILED = join(ROOT, '_fixtures', 'host-tests', 'compiled')

/** Each played by ./stand-in.mjs. Grok and OpenCode speak ACP, in two of its dialects. */
export const AGENTS = ['grok', 'opencode', 'codex', 'claude']
/** One that never asks leave, and one that speaks as the first two do, have nothing to show in most of the tests. */
const ALL = [...AGENTS, 'copilot', 'pi']

/** How many tests of one file run side by side. `npm test` runs six files at a time, so there are some 16 hosts at once at the most, each with its agents and
 *  programs. With all of them begun together there were 40 and more, and a host took longer to be ready than it is waited for. */
export const AT_ONCE = 3

export type Item = { sessionId: string; itemId: string; revision: number; body: Record<string, any> & { kind: string } }

type At = (...path: string[]) => string

/** What a person who works with Claude and Codex has of their own, in the home folder and in the folders below. The conversations have
 *  taken tokens, none of which are Daoris's to count, and have words that are not Daoris's to find. */
const TOOK = { timestamp: '2026-12-20T12:00:00.000Z', sessionId: 'own', type: 'assistant', message: { id: 'own', role: 'assistant', model: 'claude-opus-5-6', content: [{ type: 'text', text: 'the marmalade is private' }], usage: { input_tokens: 9_000_000, output_tokens: 9_000_000 } } }
const TOTAL = { input_tokens: 9_000_000, cached_input_tokens: 0, output_tokens: 9_000_000, reasoning_output_tokens: 0, total_tokens: 18_000_000 }
const OWN = {
  '.claude.json': '{"oauthAccount":{"emailAddress":"person@example.invalid"}}',
  '.claude/.credentials.json': '{}', '.claude/settings.json': '{"model":"own"}', '.claude/CLAUDE.md': 'own', '.claude/history.jsonl': '{"display":"own"}\n',
  '.claude/skills/own/SKILL.md': 'own', '.claude/projects/own/own.jsonl': `${JSON.stringify(TOOK)}\n`,
  '.codex/auth.json': '{}', '.codex/config.toml': 'model = "own"\n', '.codex/AGENTS.md': 'own', '.codex/skills/own/SKILL.md': 'own',
  '.codex/sessions/2026/12/20/rollout-2026-12-20T12-00-00-0199a213-81c0-7800-8aa1-bbab2a035a53.jsonl': `${JSON.stringify({ timestamp: TOOK.timestamp, type: 'event_msg', payload: { type: 'token_count', info: { model: 'gpt-5.5', last_token_usage: TOTAL, total_token_usage: TOTAL } } })}\n`
}
/** The variables of one who keeps it all elsewhere. */
export const elsewhere = (at: At) => ({
  CLAUDE_CONFIG_DIR: at('person', 'elsewhere', '.claude'), CLAUDE_SECURESTORAGE_CONFIG_DIR: at('person', 'elsewhere', '.claude'),
  CODEX_HOME: at('person', 'elsewhere', '.codex'), CODEX_SQLITE_HOME: at('person', 'elsewhere', '.codex')
})
/** All of that as it is now, with how many names each file has: a second one is a way to write into it. */
const theirs = (at: At) =>
  readdirSync(at('person'), { recursive: true, encoding: 'utf8' })
    .filter((path) => /^(\.claude|\.codex|elsewhere)/.test(path))
    .map((path) => [path, lstatSync(at('person', path)).nlink, lstatSync(at('person', path)).isFile() && readFileSync(at('person', path), 'utf8')])
const before = new WeakMap<At, ReturnType<typeof theirs>>()

/** An empty folder for one test, with a workspace, the host's data and the person's home in it. */
export function place(name: string): At {
  const dir = join(ROOT, '_fixtures', 'host-tests', name)
  rmSync(dir, { recursive: true, force: true })
  const at = (...path: string[]) => join(dir, ...path)
  // Without the last one PowerShell keeps its cache in whatever folder it is started in.
  for (const folder of ['workspace', 'data', 'person/AppData/Local']) mkdirSync(at(folder), { recursive: true })
  for (const [path, text] of Object.entries(OWN).flatMap(([path, text]) => [[at('person', path), text], [at('person', 'elsewhere', path), text]] as const)) {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text)
  }
  before.set(at, theirs(at))
  const standIn = join(import.meta.dirname, 'stand-in.mjs')
  const commands = Object.fromEntries(ALL.map((agent) => [agent, `"${process.execPath}" "${standIn}" ${agent}`]))
  writeFileSync(at('data', 'host.json'), JSON.stringify({ commands }))
  // Signing in and reading limits use the program that is installed. PowerShell starts it, so ./watch.mjs would not see.
  mkdirSync(at('programs'))
  for (const agent of ALL) writeFileSync(at('programs', `${agent}.cmd`), `@${commands[agent]} %*\r\n`)
  return at
}
/** Git's own folder and Windows's: enough to work with, and no agent in them. */
const GIT = join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '..', '..', 'bin')
const WINDOWS = process.env.SystemRoot ?? 'C:\\Windows'
const PROGRAMS = [GIT, join(WINDOWS, 'System32'), join(WINDOWS, 'System32', 'WindowsPowerShell', 'v1.0')]

/** Says until when each account is used up, or that its maker does not know it any more. */
export type Limits = Record<string, number | 'signed out'>
export const limit = (at: (...path: string[]) => string, until: Limits) => writeFileSync(at('limits.json'), JSON.stringify(until))
/** Orca saves within a second who is used up. Killed before that, it tries them once more, and then waits two minutes for
 *  Claude's limits, which no test can read. */
export const saved = () => new Promise((next) => setTimeout(next, 2_000))
/** Signs the person in as `email`, to a new account or to the one that is named, and says which it is. */
export async function addAccount(host: Awaited<ReturnType<typeof openHost>>, at: (...path: string[]) => string, agent: string, email: string, accountId?: string): Promise<string> {
  writeFileSync(at('person.txt'), email)
  const had = (await makerOf(host, agent)).accounts.map((one: any) => one.accountId)
  await host.call(accountId ? 'accounts.signIn' : 'accounts.add', { agent, accountId })
  for (;;) {
    const { signIn, accounts } = await makerOf(host, agent)
    if (signIn?.phase === 'failed') throw new Error(signIn.problem.detail)
    if (!signIn) return accountId ?? accounts.find((one: any) => !had.includes(one.accountId)).accountId
    await new Promise((next) => setTimeout(next, 20))
  }
}
export const makerOf = async (host: Awaited<ReturnType<typeof openHost>>, agent: string): Promise<any> => (await host.call('accounts.list')).find((maker: any) => maker.agent === agent)

export async function until<T>(what: string, read: () => T | undefined | false | null, ms = 15_000): Promise<T> {
  for (const deadline = Date.now() + ms; ; await new Promise((next) => setTimeout(next, 20))) {
    const found = read()
    if (found) return found
    if (Date.now() > deadline) throw new Error(`waited ${ms} ms for ${what}`)
  }
}

/** Whatever a test does, nothing that is the person's own may be changed by it once the host is gone. `test` stops the host if
 *  the test ends without closing it. */
export async function openHost(test: TestContext, at: (...path: string[]) => string, env: Record<string, string> = {}, ...more: string[]) {
  // No writing but in the test's folder, and where Node keeps what it has compiled. Its workers, and the programs it starts with Node, inherit this.
  const limits = ['--permission', '--allow-fs-read=*', `--allow-fs-write=${at('*')}`, `--allow-fs-write=${join(COMPILED, '*')}`]
  // Orca serves its command line on a pipe and the loopback address, and ./watch.mjs keeps it there.
  const allowed = ['--allow-child-process', '--allow-worker', '--allow-addons', '--allow-net']
  const watch = `--import=${pathToFileURL(join(import.meta.dirname, 'watch.mjs')).href}`
  // Whoever runs the tests may have agents of their own on PATH, or be one, signed in. Begun from Git's own shell, git takes it that all it needs is on PATH.
  const kept = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(PATH$|MSYSTEM$|CLAUDE|ANTHROPIC|CODEX|OPENAI)/i.test(name)))
  const child = spawn(process.execPath, [...limits, ...allowed, ...more, HOST, '--data', at('data')], {
    // The person's home folder is one made up here, so that no test reads the real one.
    env: {
      ...kept, PATH: [at('programs'), ...PROGRAMS].join(delimiter), USERPROFILE: at('person'), HOME: at('person'), APPDATA: at('person'), LOCALAPPDATA: at('person'),
      // The workspace is no repository, and git is kept from finding the one that all of this is in.
      ...env, GIT_CEILING_DIRECTORIES: at(), NODE_OPTIONS: watch, NODE_NO_WARNINGS: '1', NODE_COMPILE_CACHE: COMPILED, WATCH: at('watch.jsonl')
    },
    stdio: 'pipe',
    windowsHide: true
  })
  test.after(() => child.kill())
  let log = ''
  child.stderr.on('data', (chunk) => (log += chunk))
  const exited = new Promise<number | null>((resolve) => child.on('exit', resolve))
  /** Once all that it said has been heard as well. */
  const closed = new Promise<number | null>((resolve) => child.on('close', resolve))
  const untouched = () => assert.deepEqual(theirs(at), before.get(at), "the person's own Claude and Codex")
  const waiting = new Map<number, (frame: any) => void>()
  const items = new Map<string, Item>()
  const streamed: string[] = []
  const beside = new Map<string, any>()
  const notices: { method: string; params: any }[] = []
  const statuses = new Map<string, any>(), names = new Map<string, string>()
  const accounts: any[] = []
  const answers: Record<string, (params: any) => unknown> = {}
  let ready = false
  let heldUp: string[] | undefined
  createInterface({ input: child.stdout }).on('line', (line) => {
    const frame = JSON.parse(line)
    if (frame.method === 'ready') ready = true
    else if (frame.method === 'heldUp') heldUp = frame.params.threads
    else if (frame.method === 'accounts.event') accounts.push(frame.params.makers)
    else if (frame.method === 'orca.told' && frame.params.id === 'status') {
      const { event } = frame.params
      // As a window does, which has nothing else to go by.
      if (event.type === 'removed') for (const gone of event.sessionIds) statuses.delete(gone)
      for (const one of event.sessions ?? (event.session ? [event.session] : [])) statuses.set(one.sessionId, one)
      for (const { sessionId, conversationName } of [...(event.sessions ?? []), ...(event.conversationNames ?? []), ...(event.session ? [event.session] : [])]) if (conversationName) names.set(sessionId, conversationName)
    } else if (frame.method === 'orca.told' && frame.params.id.startsWith('talk/')) {
      const { id, event } = frame.params, sessionId = id.slice(5)
      if (event.backgroundTasks !== undefined) beside.set(sessionId, event.backgroundTasks)
      if (event.page) for (const [itemId, item] of items) if (item.sessionId === sessionId) items.delete(itemId)
      for (const gone of event.batch?.removedItemIds ?? []) items.delete(gone)
      for (const row of event.page?.items ?? event.batch?.items ?? []) {
        const item: Item = { ...row, sessionId }
        items.set(item.itemId, item)
        if (item.body.kind === 'message' && item.body.role === 'assistant') streamed.push(textOf(item))
      }
    } else if (frame.method && frame.id !== undefined) {
      const answer = answers[frame.method]?.(frame.params) ?? {}
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: frame.id, result: answer })}\n`)
    } else if (frame.method) notices.push(frame)
    else waiting.get(frame.id)?.(frame)
  })
  let id = 0
  const call = async (method: string, params: object = {}): Promise<any> => {
    const frame = await new Promise<any>((resolve, reject) => {
      waiting.set(++id, resolve)
      void exited.then((code) => reject(new Error(`the host exited with ${code}\n${log}`)))
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
    })
    if (frame.error) throw new Error(`${method}: ${frame.error.message}\n${log}`)
    return frame.result
  }
  // Why it ended is the last that it says, and is heard only after it has.
  let ended = false
  void closed.then(() => (ended = true))
  await until('the host to be ready', () => {
    if (ended) throw new Error(`the host exited with ${child.exitCode}\n${log}`)
    return ready
  })
  await call('orca.follow', { id: 'status', method: 'agentSession.subscribeStatus' })
  return {
    pid: child.pid!,
    call,
    items,
    /** Every state an answer was shown in, in order. */
    streamed,
    /** What it last said each conversation's agent has going beside its turn. */
    beside,
    /** All else that it said of its own accord, in order. */
    notices,
    /** What it asks of the window, by name. What nobody put in here is answered with nothing. */
    answers,
    /** How each conversation was last said to stand, and what it is called. */
    statuses,
    names,
    /** Asks Orca, by the name it has for it. */
    orca: (method: string, params?: unknown) => call('orca.call', { method, params }),
    act: (method: string, sessionId: string, fields?: object) => call('orca.act', { method, sessionId, fields }),
    /** Hears of a conversation from now on. */
    follow: (sessionId: string) => call('orca.follow', { id: `talk/${sessionId}`, method: 'agentSession.subscribe', params: { sessionId } }),
    /** Begins a conversation in that workspace, or in the test's own, and hears of it. */
    async begin(agent: string, worktree?: string, options: object = {}): Promise<string> {
      worktree ??= (await call('project.open', { path: at('workspace') })).workspace
      const sessionId = randomUUID()
      await call('orca.act', { method: 'agentSession.create', sessionId, fields: { worktree: `id:${worktree}`, agent, options } })
      await call('orca.follow', { id: `talk/${sessionId}`, method: 'agentSession.subscribe', params: { sessionId } })
      return sessionId
    },
    say: (sessionId: string, text: string, more: object = {}) => call('orca.act', { method: 'agentSession.send', sessionId, fields: { body: { kind: 'message', role: 'user', blocks: [{ type: 'text', text }] }, ...more } }),
    /** Every state the accounts were said to be in, in order. */
    accounts,
    log: () => log,
    find: (kind: string, which: (item: Item) => boolean = () => true) =>
      [...items.values()].findLast((item) => item.body.kind === kind && which(item)),
    /** As ending it in the Task Manager does: nothing in it gets to run. */
    async kill() {
      child.kill('SIGKILL')
      await exited
      untouched()
    },
    /** As a window does that is there and no longer listens. Says what the host exits with. */
    async deafen() {
      child.stdout.destroy()
      return closed
    },
    /** As the window closing does. Nothing is wrong where all was kept and only a thread would not end: it answers with those that would not. */
    async close(): Promise<string[]> {
      child.stdin.end()
      const code = await closed
      if (code !== 0 && !heldUp) throw new Error(`the host closed with ${code}\n${log}`)
      untouched()
      return heldUp ?? []
    }
  }
}

export const textOf = (item: Item): string =>
  (item.body.blocks ?? []).map((block: { text?: string }) => block.text ?? '').join('')

export function alive(pid: number): boolean {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

/** What a stand-in or ./watch.mjs has written down so far: one value a line, the last perhaps half written. */
export const lines = (file: string): any[] =>
  (existsSync(file) ? readFileSync(file, 'utf8').split('\n') : []).flatMap((line) => {
    try {
      return [JSON.parse(line)]
    } catch {
      return []
    }
  })
