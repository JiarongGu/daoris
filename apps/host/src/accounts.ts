// The person's accounts with the makers that Orca keeps several for: signing in, their order, what is left of each, and
// moving on when one is used up. Orca does all of it. This says where the accounts are, and in which order.
import {
  accountsAfterInOrder,
  buildCodexResetCreditExpectedScope,
  codexEnvironmentOverridesLogin,
  configureWindowsShellPathHydration,
  getClaudeResetOffers,
  getObservedAccountUsage,
  hostSelectionId,
  isCompleteProviderAccountOrder,
  normalizeProviderAccountOrder,
  privateClaudeEnv,
  resolveNextHostAccount,
  runKeyedSerializedOperation,
  STRUCTURED_AGENT_RUNTIME_METADATA,
  structuredAgentRuntimeMetadata,
  usageSignedOutAt,
  type AccountMaker,
  type Limits,
  type Settings
} from '@daoris/refs/orca'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Orca } from './orca.ts'
import { takeShellPath } from './shell-path.ts'
import { openSignIns, type SignIn } from './sign-in.ts'

const MAKERS = ['claude', 'codex'] as const
export const keepsAccounts = (agent: string): agent is AccountMaker => (MAKERS as readonly string[]).includes(agent)

/** What signs an agent in, or has it pay another way, would win over the account that was chosen. Orca knows which variables do
 *  that to Claude and to Codex, but for the first three. */
const KEYS = ['OPENAI_API_KEY', 'CODEX_API_KEY', 'OPENAI_BASE_URL', 'XAI_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY',
  'CURSOR_API_KEY', 'COPILOT_GITHUB_TOKEN', 'DEEPSEEK_API_KEY', 'MOONSHOT_API_KEY', 'KIMI_API_KEY', 'DASHSCOPE_API_KEY', 'MISTRAL_API_KEY',
  'GROQ_API_KEY', 'OPENROUTER_API_KEY']
/** Those of them that sign in the maker's own agent. The rest it gets, as Orca's agents do: the work can need them. */
const OWN_KEYS: Record<string, RegExp> = {
  claude: /^(ANTHROPIC_|CLAUDE_|AWS_BEARER_TOKEN_BEDROCK$)/i, codex: /^(OPENAI_|CODEX_)/i,
  grok: /^XAI_/i, cursor: /^CURSOR_/i, copilot: /^COPILOT_/i, gemini: /^(GEMINI_|GOOGLE_.*API_KEY$)/i, antigravity: /^(GEMINI_|GOOGLE_)/i
}
/** An agent that is not named there may work with any maker's key, as OpenCode does. */
const ANY_KEYS = new RegExp(`^(ANTHROPIC_|CLAUDE_|OPENAI_|CODEX_|AWS_BEARER_TOKEN_BEDROCK$|(${KEYS.join('|')})$)`, 'i')
/** Where the person keeps their own Claude is told to nobody. */
const FOLDER = /^CLAUDE_CONFIG_DIR$/i
const signsIn = (name: string) => KEYS.includes(name) || name in privateClaudeEnv({ [name]: '' }) || codexEnvironmentOverridesLogin({ [name]: 'set' })

/** Node waits no longer than this, and a month is longer. */
const LONGEST = 2 ** 31 - 1

/** One program under two names, whose account is not a folder that one variable names. */
const isOpenCode = (agent: string) => agent === 'opencode' || agent === 'opencode2'

/** Says where the accounts are, before Orca is there to look. `computer` gives the makers of one account whose own sign-in on this computer the person
 *  lets Daoris use now, and `own` the variables they want a maker's agent to have, which win over any other. */
export function placeAccounts({ data, computer, own }: { data: string; computer(): readonly string[]; own(): Readonly<Record<string, Readonly<Record<string, string>>>> }) {
  const folder = (name: string) => {
    const path = join(data, 'accounts', name)
    mkdirSync(path, { recursive: true })
    return path
  }
  // Left in the host's environment, every agent and every sign-in would get them.
  const keys = Object.fromEntries(Object.entries(process.env).filter(([name]) => signsIn(name.toUpperCase()))) as Record<string, string>
  for (const name of [...Object.keys(keys), 'CLAUDE_SECURESTORAGE_CONFIG_DIR', 'CODEX_SQLITE_HOME']) delete process.env[name]
  // Orca would take over all that the person's PowerShell profile sets, which may name another folder again.
  configureWindowsShellPathHydration('cmd.exe')
  // Orca has one account of each maker that it calls the system's, and all others share their conversations with its folder. Here
  // that is a folder of the host's own, which nobody signs in to, and never the person's.
  Object.assign(process.env, { CLAUDE_CONFIG_DIR: folder('.claude'), CODEX_HOME: folder('.codex'), DAORIS_CODEX_PARENT: folder('.') })

  /** Where a maker of one account keeps it, as its agent is told of that. */
  const foldersOf = (agent: string): Record<string, string> => {
    if (keepsAccounts(agent)) return {}
    if (isOpenCode(agent)) {
      // The variables Orca sets for an OpenCode account it keeps itself.
      return { XDG_DATA_HOME: join(folder('opencode'), 'data'), XDG_STATE_HOME: join(folder('opencode'), 'state'), OPENCODE_DB: 'opencode.db', OPENCODE_AUTH_CONTENT: '' }
    }
    const variable = structuredAgentRuntimeMetadata(agent)?.definition.accountHomeVariable
    return variable ? { [variable]: folder(agent) } : {}
  }
  /** What an agent gets on top of the host's environment. */
  const environmentOf = (agent: string): Record<string, string> => {
    if (computer().includes(agent)) return keys
    const others = Object.fromEntries(Object.entries(keys).filter(([name]) => !FOLDER.test(name) && !(OWN_KEYS[agent] ?? ANY_KEYS).test(name)))
    return { ...others, ...foldersOf(agent) }
  }
  /** That a folder is trusted Orca writes into the Codex settings of the home folder too, whichever account is used. This is the one it goes
   *  by, and no agent gets it. */
  const orcasHome = { HOME: folder('.'), USERPROFILE: folder('.') }
  /** Settles once programs are looked for where the person's shell finds them. Nothing that starts one goes ahead of it. */
  const programs = takeShellPath().catch((error) => console.error('PATH stays as Daoris was given it', error))

  return {
    programs,
    /** Where the program of a maker of one account finds its sign-in, and nothing where that is this computer's. */
    signInPlace: (agent: string): Record<string, string> => ({ ...(computer().includes(agent) ? {} : foldersOf(agent)), ...own()[agent] }),
    /** Whether that is apart from the one its program has on this computer. */
    isApart: (agent: string): boolean => Object.keys(foldersOf(agent)).length > 0,
    /** The folders, and what the person has written down for it, as Orca keeps them with its settings. A key of the computer's is given to an agent as it is
     *  started, and never kept. */
    folders: (): Settings['agentDefaultEnv'] => Object.fromEntries(STRUCTURED_AGENT_RUNTIME_METADATA.map(({ definition: { agent } }) => [agent, { ...(computer().includes(agent) ? {} : foldersOf(agent)), ...(agent === 'codex' ? orcasHome : {}), ...own()[agent] }])),
    /** What an agent is started with, where Orca would give it `theirs`. */
    startedWith(agent: string, theirs: Readonly<Record<string, string>>): Record<string, string> {
      const kept = agent === 'codex' ? Object.fromEntries(Object.entries(theirs).filter(([name]) => !Object.hasOwn(orcasHome, name))) : theirs
      return { ...kept, ...environmentOf(agent), ...own()[agent] }
    }
  }
}

/** What its maker gives to have back at once what is used up: how often still, and until when. `id` is what to ask for. */
type Reset = { id: string; left: number; until: number | null; kind: 'session' | 'weekly' | 'fable' | 'full' }
function resetsOf(agent: AccountMaker, isUsed: boolean, known: Limits | null | undefined): Reset[] {
  // Codex gives it only to the account in use, and Claude says itself for whom it is.
  if (agent === 'claude') return known ? getClaudeResetOffers(known).map(({ grantId: id, resetsLeft: left, endsAt: until, kind }) => ({ id, left, until, kind })) : []
  const { availableCount: left = 0, nextExpiresAt: until = null } = known?.rateLimitResetCredits ?? {}
  return isUsed && left > 0 ? [{ id: 'codex', left, until, kind: 'full' }] : []
}

export async function openAccounts({ orca, programs }: { orca: Orca; programs: Promise<void> }) {
  const { runtime, store } = orca
  const settings = () => store.getSettings()
  const { host: { accounts: controller }, chatHost: { structuredAccountHomes: homes } } = runtime.parts
  const limits = controller.usageRateLimits()
  // It would read the person's sign-ins with every other maker too.
  limits.setProviderUsagePolicyResolver((maker) => (keepsAccounts(maker) ? 'enabled' : 'disabled'))

  const { adapters } = runtime.getAutomaticSwitchRuntime()

  const maker = (agent: string) => {
    if (!keepsAccounts(agent)) throw new Error(`${agent} has one account here`)
    return { agent, own: controller.hostAccountSelection(agent), saved: () => settings()[`${agent}ManagedAccounts`] }
  }
  const selected = (agent: AccountMaker) => hostSelectionId(agent, settings())
  /** Those the person keeps out: none of them is gone over to, and only the person uses one. */
  const off = (agent: AccountMaker) => settings().pausedAccounts?.[agent] ?? []
  const inOrder = (agent: AccountMaker) => normalizeProviderAccountOrder(maker(agent).saved(), settings().providerAccountOrder?.[agent])
  /** Whose turn it is once the one in use has nothing left. Orca is asked, which goes over to that one by itself then. */
  async function nextOf(agent: AccountMaker): Promise<string | undefined> {
    const now = settings()
    if (maker(agent).saved().length < 2) return undefined
    const home = await homes.resolve(agent, 'read')
    const next = await resolveNextHostAccount({
      provider: agent, settings: now, observations: limits.cachedAccountUsage(agent, true), cooldowns: now.accountCooldowns?.[agent], launchEnv: process.env,
      activeAccount: { id: selected(agent), home: 'path' in home ? home.path : '' }, affectedChats: [], skipHistoryCheck: true, recordsRenewed: true, now: Date.now()
    })
    return 'candidate' in next ? next.candidate.id : undefined
  }
  /** The accounts are there all the same. */
  const unasked = (error: unknown) => void console.error('Orca did not say whose turn it is', error)
  /** Has that one take over now. Where none has room, work waits on the first after it that can be used at all. Says whether there was any. */
  async function makeWay(agent: AccountMaker): Promise<boolean> {
    const next = await nextOf(agent).catch(unasked), others = accountsAfterInOrder(inOrder(agent), selected(agent)).flatMap(({ id }) => (off(agent).includes(id) ? [] : id))
    for (const id of new Set(next ? [next, ...others] : others)) if (await over(agent, id)) return true
    return false
  }
  /** There is one in use whenever any is signed in and not kept out. */
  async function choose(agent: AccountMaker): Promise<void> {
    if (selected(agent) === null) await makeWay(agent)
  }
  /** Orca refuses one that is signed out. One that is chosen it takes to have room again, which nobody has said of this one. */
  async function over(agent: AccountMaker, id: string): Promise<boolean> {
    const { accountCooldowns = {}, accountFallbackCooldowns = {} } = settings()
    try {
      await maker(agent).own.selectAccount(id)
    } catch (error) {
      console.error(`an account of ${agent} was passed over`, error)
      return false
    }
    store.updateSettings({ accountCooldowns, accountFallbackCooldowns })
    return true
  }
  /**
   * Orca takes a person's change of account as a wish that what a limit stopped before it stays stopped. Here it is to go
   * on, on whichever account there is now.
   */
  async function goingOn<Done>(change: () => Promise<Done>): Promise<Done> {
    const { automaticAccountSwitchFloors = {} } = settings()
    const done = await change()
    store.updateSettings({ automaticAccountSwitchFloors })
    return done
  }
  function keepOut(agent: AccountMaker, accountId: string, isOut: boolean): void {
    const others = off(agent).filter((id) => id !== accountId)
    store.updateSettings({ pausedAccounts: { ...settings().pausedAccounts, [agent]: isOut ? [...others, accountId] : others } }, { notifyListeners: true })
  }
  const changes = new Map<string, Promise<void>>()
  /** A person's change is saved before it is answered, and before the next of that maker's begins: whose turn it is goes by all before it. */
  const saving = <Given extends { agent: string }, Done>(change: (given: Given) => Promise<Done>) => (given: Given) =>
    runKeyedSerializedOperation(changes, given.agent, async () => {
      const done = await change(given)
      await store.flushPendingOrThrowAsync()
      return done
    })

  /** Who shows a change of what Orca keeps no word of. */
  const viewers = new Set<() => void>()
  const signIns = await openSignIns(controller, programs, () => viewers.forEach((changed) => changed()))
  /** Whom an account was for, where somebody else has signed in to it since. Said until the host is closed. */
  const was = new Map<string, string>()

  /** What is known of each account's limits. Orca lets go of it for the one that is gone over to, and reads it anew only minutes later. */
  const lastRead = new Map<string, Limits>()

  async function list() {
    // In this order: a sign-in that is over by the time the accounts are read has its account among them.
    const under = MAKERS.map((agent): [AccountMaker, SignIn | undefined] => [agent, signIns.of(agent)])
    const turns = await Promise.all(MAKERS.map((agent) => nextOf(agent).catch(unasked)))
    const snapshot = await controller.getSnapshot()
    return under.map(([agent, signIn], at) => {
      const { accounts, activeAccountId } = snapshot[agent], next = turns[at]
      const read = limits.cachedAccountUsage(agent, true)
      const ordered = normalizeProviderAccountOrder(accounts, settings().providerAccountOrder?.[agent])
      return {
        agent,
        /** The one under way, to an account that is there or to a new one. */
        signIn,
        accounts: ordered.map((account, at) => {
          const { id, email, displayName, organizationName, organizationUuid, workspaceLabel, workspaceAccountId, needsSignIn } = account
          const { lastAuthenticatedAt = 0, signedOutAt = -1 } = maker(agent).saved().find((one) => one.id === id) ?? {}
          const seen = getObservedAccountUsage(read, { accountId: id, runtime: 'host', wslDistro: null })
          if (seen?.session || seen?.weekly || seen?.monthly) lastRead.set(id, seen)
          const known = lastRead.get(id) ?? seen
          const { status, error, usageMetadata } = seen ?? known ?? {}
          const { updatedAt, planType, session, weekly, monthly, fableWeekly } = known ?? {}
          /** By what was read or said of it; undefined when it is not used up. */
          const until = adapters.get(agent)?.targetHold?.(id, undefined, Date.now())
          // The same person can have one of their own and one of a firm's, each with limits of its own.
          const same = ordered.slice(0, at).find((one) => one.email === email && one.organizationUuid === organizationUuid && one.workspaceAccountId === workspaceAccountId)
          return {
            accountId: id,
            email,
            name: displayName ?? null,
            workspace: organizationName ?? workspaceLabel ?? null,
            // Orca says it of an account that has no sign-in. That one is no longer taken shows when it is used, or its limits are read.
            needsSignIn: needsSignIn || Math.max(signedOutAt, (seen && usageSignedOutAt(seen)) ?? -1) >= lastAuthenticatedAt,
            selected: id === activeAccountId,
            off: off(agent).includes(id),
            ...(id === next && { next: true as const }),
            ...(same && { sameAs: same.id }),
            ...(was.has(id) && { was: was.get(id) }),
            ...(until === undefined ? {} : { usedUp: { until } }),
            resets: resetsOf(agent, id === activeAccountId, known),
            limits: known && { status, updatedAt, error, why: usageMetadata?.failureKind, planType, session, weekly, monthly, fableWeekly }
          }
        })
      }
    })
  }

  /** Reads what is left of those that are not in use, right away. */
  const readOthers = (agent: AccountMaker) => (agent === 'claude' ? limits.fetchInactiveClaudeAccountsOnOpen(false, true) : limits.fetchInactiveCodexAccountsOnOpen(true))

  /** Orca reads by itself only those that are in use, and the others no more than once a minute. */
  async function readNew(agent: AccountMaker, again = true): Promise<void> {
    await readOthers(agent).catch((error) => console.error(`the limits of ${agent} could not be read`, error))
    const read = limits.cachedAccountUsage(agent, true)
    const isKnown = ({ id }: { id: string }) => id === selected(agent) || getObservedAccountUsage(read, { accountId: id, runtime: 'host', wslDistro: null })
    if (again && !maker(agent).saved().every(isKnown)) setTimeout(readNew, 61_000, agent, false).unref()
  }

  /** Begins it and answers at once: how it goes is told with the accounts. */
  function enter(agent: string, accountId?: string) {
    const { agent: name, saved } = maker(agent)
    const who = saved().find(({ id }) => id === accountId)?.email
    if (accountId !== undefined && !who) throw new Error(`no account of ${agent} has the id ${accountId}`)
    const finish = saving(({ step }: { agent: string; step: () => Promise<unknown> }) => goingOn(async () => {
      const before = selected(name)
      await step()
      const now = saved().find(({ id }) => id === accountId)?.email
      if (accountId !== undefined && now) {
        if (now === who) was.delete(accountId)
        else was.set(accountId, who!)
        lastRead.delete(accountId)
      }
      // Orca goes over to a new account of Codex's at once, and never to one of Claude's. Here it waits its turn, and is found when
      // that comes, as any other.
      if (accountId === undefined && before !== null && selected(name) !== before) await over(name, before)
      else await choose(name)
    }))
    return signIns.begin(name, accountId, async (step) => {
      await finish({ agent, step })
      void readNew(name)
    })
  }
  const takeOut = saving(({ agent, accountId }: { agent: string; accountId: string }) => {
    const { agent: name, own } = maker(agent)
    return goingOn(async () => {
      if (selected(name) === accountId) await makeWay(name)
      await own.removeAccount(accountId)
    })
  })

  return {
    /** The makers whose agents can work: those of one account always, and the others once somebody is signed in. */
    signedIn: () => MAKERS.filter((agent) => maker(agent).saved().length > 0),

    list,
    add: ({ agent }: { agent: string }) => enter(agent),
    signIn: ({ agent, accountId }: { agent: string; accountId: string }) => enter(agent, accountId),
    signInBy: ({ agent, way }: { agent: string; way: SignIn['way'] }) => signIns.by(maker(agent).agent, way),
    pasteCode: ({ agent, code }: { agent: string; code: string }) => ({ taken: signIns.paste(maker(agent).agent, code) }),
    cancelSignIn: ({ agent }: { agent: string }) => signIns.cancel(maker(agent).agent),
    rename: saving(async ({ agent, accountId, name }: { agent: string; accountId: string; name: string | null }) => {
      await controller.renameAccount(maker(agent).agent, accountId, name)
    }),
    order: saving(async ({ agent, accountIds }: { agent: string; accountIds: string[] }) => {
      const { agent: name, saved } = maker(agent)
      if (!isCompleteProviderAccountOrder(saved(), accountIds)) throw new Error(`an order names every account of ${agent} once`)
      store.updateSettings({ providerAccountOrder: { ...settings().providerAccountOrder, [name]: accountIds } }, { notifyListeners: true })
    }),
    select: saving(async ({ agent, accountId }: { agent: string; accountId: string }) => {
      const { agent: name, own, saved } = maker(agent)
      // Given none, Orca would go over to the folder that nobody signs in to.
      if (!saved().some(({ id }) => id === accountId)) throw new Error(`no account of ${agent} has the id ${accountId}`)
      await goingOn(() => own.selectAccount(accountId))
      keepOut(name, accountId, false)
    }),
    /** Whether an account takes its turn. One that is kept out while it is in use makes way for the next that can take over. */
    enable: saving(async ({ agent, accountId, on }: { agent: string; accountId: string; on: boolean }) => {
      const { agent: name, saved } = maker(agent)
      if (!saved().some(({ id }) => id === accountId)) throw new Error(`no account of ${agent} has the id ${accountId}`)
      keepOut(name, accountId, !on)
      if (on) return choose(name)
      if (selected(name) !== accountId || (await goingOn(() => makeWay(name)))) return
      keepOut(name, accountId, false)
      throw new Error(`no other account of ${agent} can take over`)
    }),
    async remove({ agent, accountId }: { agent: string; accountId: string }) {
      const { agent: name } = maker(agent)
      // Its last step waits for its turn as well, so it is over before this takes one.
      if (signIns.of(name)?.accountId === accountId) await signIns.cancel(name)
      await takeOut({ agent, accountId })
    },
    /** Has what is used up back at once, which can be had only so often. Gives back what its maker said to that. */
    reset: saving(async ({ agent, accountId, id }: { agent: string; accountId: string; id: string }): Promise<{ outcome: string }> => {
      const { agent: name } = maker(agent)
      if (name === 'claude') return { outcome: (await orca.call('accounts.useClaudeResetGrant', { accountId, grantId: id, requestId: randomUUID() })).outcome }
      const account = (await controller.getSnapshot()).codex.accounts.find((one) => one.id === accountId) ?? null
      const expectedScope = buildCodexResetCreditExpectedScope({ target: { runtime: 'host', wslDistro: null }, account, limits: getObservedAccountUsage(limits.cachedAccountUsage('codex', true), { accountId, runtime: 'host', wslDistro: null }) })
      if (!expectedScope) return { outcome: 'noCredit' }
      return { outcome: (await orca.call('accounts.consumeCodexResetCredit', { idempotencyKey: randomUUID(), expectedScope })).outcome }
    }),
    /** Limits are read while someone looks, as often as Orca does. */
    subscribe(tell: (makers: Awaited<ReturnType<typeof list>>) => void) {
      // One after the other, so that what is told last is the newest.
      let telling = Promise.resolve(), again: NodeJS.Timeout | undefined
      const changed = () => {
        telling = telling.then(list).then((makers) => {
          tell(makers)
          // It holds until the next of them has room again. Nothing but the clock says when that is.
          const times = makers.flatMap(({ accounts }) => accounts.flatMap(({ usedUp, limits: known }) => [usedUp?.until, ...[known?.session, known?.weekly, known?.monthly, known?.fableWeekly].map((window) => window?.resetsAt)]))
          const now = Date.now(), next = Math.min(...times.flatMap((at) => (at && at > now ? at : [])))
          clearTimeout(again)
          again = setTimeout(changed, Math.min(next - now, LONGEST)).unref()
        }).catch((error) => console.error('the accounts could not be read', error))
      }
      viewers.add(changed)
      const stops = [() => clearTimeout(again), () => viewers.delete(changed), limits.onUsageRevision(changed), store.onSettingsChanged(changed)]
      let isOver = false
      void programs.then(() => {
        if (isOver) return
        stops.push(limits.addUsageViewer())
        return Promise.allSettled([limits.refreshIfStale(), limits.fetchInactiveClaudeAccountsOnOpen(), limits.fetchInactiveCodexAccountsOnOpen()])
      })
      return () => {
        isOver = true
        stops.forEach((stop) => stop())
      }
    },
    async refresh() {
      await programs
      await Promise.allSettled([limits.refresh(MAKERS), ...MAKERS.map(readOthers)])
      return list()
    },
    close: () => signIns.close()
  }
}

export type Accounts = Awaited<ReturnType<typeof openAccounts>>
