// Signing in to a maker of several accounts, from the page to open until its program has let the person in. Orca keeps the accounts and
// says which sign-in it takes. On Windows it has the maker's program do it in a console window, where the page and the code are only for
// whoever looks there. Here the window of Daoris shows them, so the program is started without one and what it says is passed on.
import {
  CODEX_SIGN_IN_MS, handOver, isClaudeLocalSignInLink, readNetworkProxySettings, removeClaudeReauthStagingFolder, resolveClaudeCommandAsync, runClaudeCommandProcess, runClaudePastedCodeLogin, runKeyedSerializedOperation, signInToCodex, undoHandOver,
  type AccountMaker, type RuntimeAccountController
} from '@daoris/refs/orca'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

/** One sign-in as a window shows it. */
export type SignIn = {
  id: string
  /** The account that is signed in to again. None for a new one. */
  accountId?: string | undefined
  /** A page that comes back by itself, or one that the person takes a code to, or brings one back from. */
  way: 'page' | 'code'
  phase: 'starting' | 'waiting' | 'checking' | 'failed'
  url?: string | undefined
  /** What the page asks for. */
  code?: string | undefined
  /** The page gives a code that has to come back here. */
  pastes?: boolean | undefined
  /** How long the maker's program waits. */
  until?: number | undefined
  problem?: Problem | undefined
}
/** `who` is whom the person signed in as, where that was somebody else. */
type Problem = { kind: 'code' | 'here' | 'other' | 'refused' | 'late' | 'silent' | 'program' | 'held' | 'failed'; who?: string | undefined; detail: string }

/** Where to sign in. `code` is the page of the other way, and `asks` the code it wants, where it does not give one. */
type Pages = { page?: string; code?: string; asks?: string }
/** The step after which Orca has the account. Whoever keeps the accounts does what belongs with it. */
type Enter = (step: () => Promise<unknown>) => Promise<void>
type Flow = { shown: SignIn; readonly pages: Pages; readonly stop: AbortController; readonly pasted: PromiseWithResolvers<string>; readonly enter: Enter; done: Promise<void>; say(what: Partial<SignIn>): void; give(pages: Pages): void }

/** What another program is still at by then in the folder of a sign-in, it goes on being at. */
const HELD = 2_000
/** A program that has given no page by then gives none. */
const SILENT = 60_000
/** Claude prints the page that gives a code and hands its browser the one that comes back by itself, which has this long to turn up. */
const HANDED = 3_000

/** Node, started as Claude's browser: it writes the page down and is gone before it would look for a program of that name. Claude gives
 *  its browser nothing but the page, so the rest comes in the environment. Node has made a path of the page by then. */
const BROWSER = `data:text/javascript,${encodeURIComponent('import{writeFileSync}from"node:fs";const page=process.argv[1]??"",at=page.search(/https:/i);if(at>=0){writeFileSync(process.env.DAORIS_PAGE,page.slice(at)+"\\n");process.exit(0)}')}`
async function handedOver(file: string, signal: AbortSignal): Promise<string | undefined> {
  while (!signal.aborted) {
    const text = await readFile(file, 'utf8').catch(() => '')
    if (text.endsWith('\n')) return text.trim().replaceAll('"', '').replaceAll('\\', '/').replace(/^https:\/+/i, 'https://')
    await delay(200, undefined, { signal }).catch(() => {})
  }
  return undefined
}
/** Orca gives the program the host's own environment as it is at the moment of starting it. */
function lending<T>(more: Record<string, string>, start: () => T): T {
  const before = Object.keys(more).map((name) => [name, process.env[name]] as const)
  Object.assign(process.env, more)
  try {
    return start()
  } finally {
    for (const [name, was] of before) {
      if (was === undefined) delete process.env[name]
      else process.env[name] = was
    }
  }
}

const KINDS = [[/did not accept that code/, 'code'], [/already added/, 'here'], [/denied/i, 'refused'], [/too long|timed out|exceeded \d+ms/, 'late'], [/no page/, 'silent'], [/not installed|spawn .*ENOENT/, 'program'], [/still in use/, 'held']] as const
function problemOf(error: unknown): Problem {
  const detail = error instanceof Error ? error.message : String(error), who = /You signed in as (.+?), (?:not|which)/.exec(detail)?.[1]
  return { kind: who ? 'other' : (KINDS.find(([says]) => says.test(detail))?.[1] ?? 'failed'), who, detail }
}

/** What a sign-in needs meanwhile. It is there until Orca has the account and that is saved, and `into` in it names the folder that Orca made
 *  for that. So a host that ends in the middle leaves word of what nobody has for an account, and nothing else is ever taken away. */
const placeOf = (agent: AccountMaker) => join(tmpdir(), `${agent}-sign-in`)
const goesInto = (agent: AccountMaker) => (folder: string) => writeFileSync(join(placeOf(agent), 'into'), folder)
/** Such a folder: of a new account, or for signing in again to one of Claude's or of Codex's. A name that was cut off as it was written is
 *  that of a folder further up, with everything in it, so nothing else is taken for one. */
const INTO = /[\\/]([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})[\\/](?:home|\.reauth-[0-9a-f-]{36}|home[\\/]\.orca-reauth-login)$/

/** `programs` settles once the makers' programs can be looked for. */
export async function openSignIns(controller: RuntimeAccountController, programs: Promise<void>, changed: () => void) {
  /** One for each maker: Orca has another take the place of the one before. */
  const going = new Map<AccountMaker, Flow>()
  const codex = controller.hostAccountSelection('codex')

  const undo: Record<AccountMaker, (folder: string, accountId: string) => Promise<void>> = {
    async claude(folder, accountId) {
      await controller.cancelClaudeSignIn({ accountId, configDir: folder, runtime: 'host' })
      // Of one that was signed in to again before this host was there, Orca does not know any more.
      await removeClaudeReauthStagingFolder({ configDir: folder, readPath: folder }, { runtime: 'host' })
    },
    async codex(folder, accountId) {
      const { accounts } = (await controller.getSnapshot()).codex
      await undoHandOver(folder, accountId, accounts.some(({ id }) => id === accountId))
    }
  }
  const clearing = new Map<AccountMaker, Promise<void>>()
  /** Of what could not be taken away word is left for the next time. One waits for the other, or it would take away what is needed again. */
  const clear = (agent: AccountMaker): Promise<void> =>
    runKeyedSerializedOperation(clearing, agent, async () => {
      const folder = await readFile(join(placeOf(agent), 'into'), 'utf8').catch(() => ''), accountId = INTO.exec(folder)?.[1]
      if (accountId) await undo[agent](folder, accountId)
      for (const end = Date.now() + HELD; ; await delay(100)) {
        try {
          return await rm(placeOf(agent), { recursive: true, force: true })
        } catch (error) {
          if (Date.now() > end) throw error
        }
      }
    })
  const clearAll = (...agents: AccountMaker[]) => Promise.all(agents.map((agent) => clear(agent).catch((error) => console.error(`a sign-in to ${agent} left something behind`, error))))
  await clearAll('claude', 'codex')

  async function toClaude({ shown, stop: { signal }, pasted, say, give, enter }: Flow): Promise<void> {
    // The shell that would start it says so in the language of the system.
    if (!isAbsolute(await resolveClaudeCommandAsync())) throw new Error('Claude Code is not installed')
    const begun = await controller.beginClaudeSignIn(shown.accountId ? { accountId: shown.accountId } : { runtime: 'host' })
    goesInto('claude')(begun.configDir)
    const file = join(placeOf('claude'), 'page'), over = new AbortController()
    try {
      // Named as neither Windows's nor another system's, the folder has Orca start the program as it does everywhere but on Windows:
      // with no window, and with what it prints and reads passed on.
      await runClaudePastedCodeLogin({ windowsPath: begun.configDir, linuxPath: '', wslDistro: '' }, (args, folder, ms, options) => {
        say({ until: Date.now() + ms })
        void handedOver(file, AbortSignal.any([signal, over.signal])).then((page) => page && isClaudeLocalSignInLink(page) && give({ page }))
        return lending({ DAORIS_PAGE: file, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import=${BROWSER}` }, () => runClaudeCommandProcess(args, folder, ms, { ...options, browser: process.execPath, networkProxySettings: readNetworkProxySettings() ?? {} }))
      }, { signal, onPrompt: ({ url }) => void setTimeout(give, HANDED, { code: url }), nextCode: () => pasted.promise }, () => {})
      say({ phase: 'checking' })
      await enter(() => controller.finishClaudeSignIn(begun))
    } finally {
      over.abort()
    }
  }

  async function toCodex({ shown: { accountId, way }, stop: { signal }, say, give, enter }: Flow): Promise<void> {
    const home = join(placeOf('codex'), 'home')
    await mkdir(home)
    say({ until: Date.now() + CODEX_SIGN_IN_MS[way] })
    await signInToCodex(home, { way, signal, onPage: ({ url, code }) => give(code ? { code: url, asks: code } : { page: url }) })
    signal.throwIfAborted()
    say({ phase: 'checking' })
    await enter(() => handOver(home, goesInto('codex'), () => (accountId ? codex.reauthenticateAccount(accountId) : codex.addAccount({ runtime: 'host' }))))
  }

  function begin(agent: AccountMaker, shown: SignIn, enter: Enter): void {
    const before = going.get(agent)
    const flow: Flow = {
      shown, pages: {}, stop: new AbortController(), pasted: Promise.withResolvers(), enter, done: Promise.resolve(),
      say(what) {
        if (going.get(agent) !== flow || flow.shown.phase === 'failed') return
        flow.shown = { ...flow.shown, ...what }
        changed()
      },
      give(pages) {
        const { page, code, asks } = Object.assign(flow.pages, pages), byCode = flow.shown.way === 'code' || !page, url = byCode ? code : page
        if (url && flow.shown.phase !== 'checking') flow.say({ phase: 'waiting', url, code: byCode ? asks : undefined, pastes: byCode && !asks })
      }
    }
    // It may be over before anybody asks for one.
    flow.pasted.promise.catch(() => {})
    going.set(agent, flow)
    changed()
    flow.done = run(agent, flow, before)
  }

  async function run(agent: AccountMaker, flow: Flow, before: Flow | undefined): Promise<void> {
    const { signal } = flow.stop
    const silent = setTimeout(() => flow.shown.phase === 'starting' && flow.stop.abort(new Error(`${agent} gave no page to sign in on`)), SILENT)
    try {
      await Promise.all([end(before), programs])
      signal.throwIfAborted()
      await clear(agent).catch((cause) => { throw new Error(`what the last sign-in to ${agent} left is still in use`, { cause }) })
      await mkdir(placeOf(agent))
      await { claude: toClaude, codex: toCodex }[agent](flow).catch(async (error) => {
        await clearAll(agent)
        throw error
      })
      // The account is there. What is cleared away after it keeps nobody waiting.
      if (going.get(agent) === flow) going.delete(agent)
      void clearAll(agent)
    } catch (error) {
      const isLeft = signal.aborted && signal.reason instanceof DOMException
      if (isLeft && going.get(agent) === flow) going.delete(agent)
      else flow.say({ phase: 'failed', url: undefined, code: undefined, until: undefined, problem: problemOf(signal.aborted ? signal.reason : error) })
    } finally {
      clearTimeout(silent)
      flow.pasted.reject(new Error('the sign-in is over'))
      changed()
    }
  }
  /** Its program is gone by then, and so is the folder of an account that did not come to be. */
  async function end(flow: Flow | undefined): Promise<void> {
    flow?.stop.abort()
    await flow?.done
  }

  return {
    of: (agent: AccountMaker): SignIn | undefined => going.get(agent)?.shown,
    begin(agent: AccountMaker, accountId: string | undefined, enter: Enter) {
      const id = randomUUID()
      begin(agent, { id, accountId, way: 'page', phase: 'starting' }, enter)
      return { id }
    },
    /** The other way, in the same sign-in. Claude's program offers both at once, Codex's has to be asked anew. */
    by(agent: AccountMaker, way: SignIn['way']) {
      const flow = going.get(agent)
      if (!flow || flow.shown.way === way || flow.shown.phase === 'checking') return
      const { id, accountId } = flow.shown
      if (agent === 'codex') return begin(agent, { id, accountId, way, phase: 'starting' }, flow.enter)
      flow.shown = { ...flow.shown, way }
      flow.give({})
    },
    /** Says whether it is a whole code of this sign-in. With another, Claude's program would end, or wait on without a word. */
    paste(agent: AccountMaker, given: string): boolean {
      const flow = going.get(agent), code = given.trim(), [, state] = /^[^\s#]+#([^\s#]+)$/.exec(code) ?? []
      if (!flow?.shown.pastes || flow.shown.phase !== 'waiting' || !state) return false
      const wanted = new URL(flow.pages.code!).searchParams.get('state')
      if (wanted && wanted !== state) return false
      flow.say({ phase: 'checking' })
      flow.pasted.resolve(code)
      return true
    },
    async cancel(agent: AccountMaker) {
      const flow = going.get(agent)
      await end(flow)
      if (flow && going.get(agent) === flow) going.delete(agent)
      changed()
    },
    async close() {
      await Promise.all([...going.values()].map(end))
      await Promise.all(clearing.values())
    }
  }
}
