// Signing in to a maker of several accounts, from the page to open until its program has let the person in. Orca keeps the accounts and
// says which sign-in it takes. On Windows it has the maker's program do it in a console window, where the page and the code are only for
// whoever looks there. Here the window of Daoris shows them, so the program is started without one and what it says is passed on.
import {
  CODEX_SIGN_IN_MS, handOver, isClaudeLocalSignInLink, resolveClaudeCommandAsync, runClaudeCommandProcess, runClaudePastedCodeLogin, signInToCodex, type AccountMaker, type RuntimeAccountController
} from '@daoris/refs/orca'
import { randomUUID } from 'node:crypto'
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
type Problem = { kind: 'code' | 'here' | 'other' | 'refused' | 'late' | 'silent' | 'program' | 'failed'; who?: string | undefined; detail: string }

/** Where to sign in. `code` is the page of the other way, and `asks` the code it wants, where it does not give one. */
type Pages = { page?: string; code?: string; asks?: string }
/** The step after which Orca has the account. Whoever keeps the accounts does what belongs with it. */
type Enter = (step: () => Promise<unknown>) => Promise<void>
type Flow = { shown: SignIn; readonly pages: Pages; readonly stop: AbortController; readonly pasted: PromiseWithResolvers<string>; readonly enter: Enter; done: Promise<void>; say(what: Partial<SignIn>): void; give(pages: Pages): void }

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

const KINDS = [[/did not accept that code/, 'code'], [/already added/, 'here'], [/denied/i, 'refused'], [/too long|timed out|exceeded \d+ms/, 'late'], [/no page/, 'silent'], [/not installed|spawn .*ENOENT/, 'program']] as const
function problemOf(error: unknown): Problem {
  const detail = error instanceof Error ? error.message : String(error), who = /You signed in as (.+?), (?:not|which)/.exec(detail)?.[1]
  return { kind: who ? 'other' : (KINDS.find(([says]) => says.test(detail))?.[1] ?? 'failed'), who, detail }
}

/** `programs` settles once the makers' programs can be looked for. */
export function openSignIns(controller: RuntimeAccountController, programs: Promise<void>, changed: () => void) {
  /** One for each maker: Orca has another take the place of the one before. */
  const going = new Map<AccountMaker, Flow>()
  const codex = controller.hostAccountSelection('codex')

  async function toClaude({ shown, stop: { signal }, pasted, say, give, enter }: Flow): Promise<void> {
    // The shell that would start it says so in the language of the system.
    if (!isAbsolute(await resolveClaudeCommandAsync())) throw new Error('Claude Code is not installed')
    const begun = await controller.beginClaudeSignIn(shown.accountId ? { accountId: shown.accountId } : { runtime: 'host' })
    const file = join(tmpdir(), `page-${randomUUID()}`), over = new AbortController()
    try {
      // Named as neither Windows's nor another system's, the folder has Orca start the program as it does everywhere but on Windows:
      // with no window, and with what it prints and reads passed on.
      await runClaudePastedCodeLogin({ windowsPath: begun.configDir, linuxPath: '', wslDistro: '' }, (args, folder, ms, options) => {
        say({ until: Date.now() + ms })
        void handedOver(file, AbortSignal.any([signal, over.signal])).then((page) => page && isClaudeLocalSignInLink(page) && give({ page }))
        return lending({ DAORIS_PAGE: file, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import=${BROWSER}` }, () => runClaudeCommandProcess(args, folder, ms, { ...options, browser: process.execPath }))
      }, { signal, onPrompt: ({ url }) => void setTimeout(give, HANDED, { code: url }), nextCode: () => pasted.promise }, () => {})
      say({ phase: 'checking' })
      await enter(() => controller.finishClaudeSignIn(begun))
    } catch (error) {
      await controller.cancelClaudeSignIn(begun).catch((left) => console.error('a sign-in that came to nothing left its folder behind', left))
      throw error
    } finally {
      over.abort()
      await rm(file, { force: true })
    }
  }

  async function toCodex({ shown: { accountId, way }, stop: { signal }, say, give, enter }: Flow): Promise<void> {
    const home = join(tmpdir(), 'codex-sign-in'), clear = () => rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    await clear()
    await mkdir(home)
    try {
      say({ until: Date.now() + CODEX_SIGN_IN_MS[way] })
      await signInToCodex(home, { way, signal, onPage: ({ url, code }) => give(code ? { code: url, asks: code } : { page: url }) })
      signal.throwIfAborted()
      say({ phase: 'checking' })
      await enter(() => handOver(home, () => (accountId ? codex.reauthenticateAccount(accountId) : codex.addAccount({ runtime: 'host' }))))
    } finally {
      await clear().catch((left) => console.error('a sign-in to Codex left its folder behind', left))
    }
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
      await { claude: toClaude, codex: toCodex }[agent](flow)
      if (going.get(agent) === flow) going.delete(agent)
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
    close: () => Promise.all([...going.values()].map(end))
  }
}
