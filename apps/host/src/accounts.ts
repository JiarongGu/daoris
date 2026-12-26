// The person's accounts with the makers that Orca keeps several for: signing in, their order, what is left of each, and
// moving on when one is used up. Orca does all of it. This puts its parts together the way its own server does, without
// its terminals, and says where the accounts are.
import {
  accountsAfterInOrder,
  codexEnvironmentOverridesLogin,
  configureWindowsShellPathHydration,
  createHostAccountRecovery,
  createHostAutomaticSwitchAdapters,
  createOrcadAccountServices,
  createProfileStateStoreForStartup,
  getObservedAccountUsage,
  hostCooldownPayer,
  hostSelectionId,
  isCompleteProviderAccountOrder,
  normalizeProviderAccountOrder,
  privateClaudeEnv,
  prunePayerCooldowns,
  resolveNextHostAccount,
  RuntimeAccountController,
  runKeyedSerializedOperation,
  structuredAgentRuntimeMetadata,
  StructuredAgentAccountHomes,
  usageLimitAccountSources,
  usageLimitAutoContinueSwitchDeps,
  usageSignedOutAt,
  type AccountMaker,
  type Limits
} from '@daoris/refs/orca'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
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

type Options = {
  data: string
  state: string
  commands: Readonly<Record<string, string>>
  /** The makers of one account whose own sign-in on this computer the person lets Daoris use. */
  computer: readonly string[]
}

export async function openAccounts({ data, state, commands, computer }: Options) {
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

  /** What an agent gets on top of the host's environment. */
  const environmentOf = (agent: string): Record<string, string> => {
    if (computer.includes(agent)) return keys
    const others = Object.fromEntries(Object.entries(keys).filter(([name]) => !FOLDER.test(name) && !(OWN_KEYS[agent] ?? ANY_KEYS).test(name)))
    if (keepsAccounts(agent)) return others
    if (isOpenCode(agent)) {
      // The variables Orca sets for an OpenCode account it keeps itself.
      return { ...others, XDG_DATA_HOME: join(folder('opencode'), 'data'), XDG_STATE_HOME: join(folder('opencode'), 'state'), OPENCODE_DB: 'opencode.db', OPENCODE_AUTH_CONTENT: '' }
    }
    const variable = structuredAgentRuntimeMetadata(agent)?.definition.accountHomeVariable
    return variable ? { ...others, [variable]: folder(agent) } : others
  }
  /** Settles once programs are looked for where the person's shell finds them. Nothing that starts one goes ahead of it. */
  const programs = takeShellPath().catch((error) => console.error('PATH stays as Daoris was given it', error))

  const { store } = await createProfileStateStoreForStartup({
    dataFile: join(state, 'settings.json'),
    databaseFile: join(state, 'settings.db'),
    profileId: 'daoris',
    runtime: 'orcad',
    storageAuthority: 'runtime',
    leaveUsageSharingUnset: true
  })
  // Orca's hooks report what agents in its terminals do. There are none here, and they would be written into the folders.
  const settings = () => store.getSettings()
  const { sourceControlAi } = settings()
  store.updateSettings({
    agentCmdOverrides: commands, agentStatusHooksEnabled: false, agentWorkspaceTrustEnabled: true, automaticAccountSwitching: true,
    // Orca asks for a title in English and does not say in which language it is to be.
    sourceControlAi: { ...sourceControlAi, actions: { ...sourceControlAi?.actions, conversationName: { commandInputTemplate: '{basePrompt}\n\nWrite the title in the language of the first request.' } } }
  })

  const controller = new RuntimeAccountController()
  const cleanups: (() => void)[] = []
  const services = createOrcadAccountServices({
    store,
    setClaudeStatusLineListener: () => {},
    registerCleanup: (cleanup) => cleanups.push(cleanup),
    clientCodexHomes: { selectLaunchHome: () => null, readLaunchHome: () => null },
    isWslHost: () => false
  })
  services.attachToRuntime({
    setAccountServices: (made) => controller.setServices(made),
    setCommitMessageAgentEnvironmentResolvers: () => {},
    getAutomaticSwitchRuntime: () => ({ adapters })
  })
  const limits = controller.usageRateLimits()
  // It would read the person's sign-ins with every other maker too.
  limits.setProviderUsagePolicyResolver((maker) => (keepsAccounts(maker) ? 'enabled' : 'disabled'))

  const homes = new StructuredAgentAccountHomes({
    getAccounts: () => controller,
    getCodexLaunchPreparer: () => services.runtimeDeps.prepareCodexStructuredLaunch,
    getCodexLaunchHomeReader: () => services.runtimeDeps.resolveCodexStructuredLaunchHome,
    requireStore: () => store,
    // That a folder is trusted Orca writes into the Codex settings of this home folder too, whichever account is used. No agent gets this.
    launchEnv: (agent) => (agent === 'codex' ? { ...environmentOf(agent), HOME: folder('.'), USERPROFILE: folder('.') } : environmentOf(agent)),
    resolveWorktreePath: async (workspace) => workspace
  })

  const recovery = createHostAccountRecovery(settings, environmentOf, controller)
  const sources = usageLimitAccountSources({
    rateLimits: () => limits,
    settings,
    shellEnvironment: async () => process.env,
    shellEnvironmentRevision: () => 0,
    claudeLaunchEnv: () => environmentOf('claude')
  })
  const adapters = createHostAutomaticSwitchAdapters({
    settings,
    isAgyHost: () => false,
    stateKey: (maker, now, extra = '') => `${sources.accountWitness(maker)}:${recovery.activeCooldownKeys(maker, now).join()}${extra}`,
    hostAccountSelection: (maker) => controller.hostAccountSelection(maker),
    usageRateLimits: () => limits,
    hasRecoveredAfter: recovery.hasRecoveredAfter,
    structuredAgentLaunchEnv: environmentOf,
    launchHome: (record) => homes.resolveForRecord(record, 'identity'),
    hostLaunchHome: (agent) => homes.resolve(agent, 'read'),
    resolveWorkspacePath: async (workspace) => workspace,
    requireStore: () => store,
    terminalRuntime: {
      ptysById: new Map(), handleByPtyId: new Map(), restartedClaudePanes: new Map(), agyTerminalNotes: new Map(),
      accounts: controller, store: () => store, getClaudeSelectionEpoch: () => 0, claudeAgentTeams: { holdsHandle: () => false },
      listClaudePanes: () => [], snapshotAgyHostPtys: () => []
    }
  })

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
    environmentOf,
    programs,
    homes,
    /** Orca's settings. */
    store,
    waiting: {
      ...usageLimitAutoContinueSwitchDeps(settings, () => limits, (change) => store.updateSettings(change), recovery.options),
      ...sources,
      isAccountSwitchingEnabled: () => true,
      subscribe: (changed: () => void) => store.onSettingsChanged(changed),
      isWorkspaceAsleep: () => false,
      automaticSwitchAdapters: adapters
    },
    bindLimits: (home: string, accountId: string | null) => limits.bindClaudeRateLimits(home, accountId),
    /** The one its agents are started under now, where a maker has several. */
    selected: (agent: string) => (keepsAccounts(agent) ? (selected(agent) ?? undefined) : undefined),
    /** Whose account it is. */
    emailOf: (agent: string, accountId: string) => (keepsAccounts(agent) ? maker(agent).saved().find(({ id }) => id === accountId)?.email : undefined),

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
    /** An agent got through a turn on that one, so it has room, whenever its maker said that it would. Orca goes by that time until it reads of
     *  a later one, and there is none where the person got themselves more in the meantime. */
    hasRoom(agent: string, accountId: string): void {
      if (!keepsAccounts(agent)) return
      const { accountCooldowns } = settings(), rest = prunePayerCooldowns(agent, accountCooldowns?.[agent], [hostCooldownPayer(agent, accountId)])
      if (rest) store.updateSettings({ accountCooldowns: { ...accountCooldowns, [agent]: rest } }, { notifyListeners: true })
    },
    /** Tells those who show them again. That one was used up Orca notes without a word. */
    tell: () => viewers.forEach((changed) => changed()),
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
    async close() {
      await signIns.close()
      for (const cleanup of cleanups) cleanup()
      await store.flushFinalOrThrowAsync()
      await store.freezeWritesAsync()
    }
  }
}

export type Accounts = Awaited<ReturnType<typeof openAccounts>>
