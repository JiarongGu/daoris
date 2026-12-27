// Conversations with any maker's agent, on Orca's session host running inside this process.
import {
  accessRank,
  AGENT_CHAT_PERMISSION_MODE_OPTION_ID,
  agentChatPermissionModes,
  agentHookRuntimeDeps,
  agentHookServer,
  computeAgentSessionPayloadFingerprint,
  createNodeServiceEnvironment,
  createStructuredAgentSessionOperationId,
  deleteOrcaChat,
  ensureStructuredAgentSessionHost,
  firstStartFellBackToAsk,
  followModelListings,
  getAgentSessionAttachmentStore,
  getDefaultNativeChatSettings,
  modelName,
  optionCatalogAgent,
  queuedPickApprovalRefusal,
  readModelList,
  readSavedUsageLimitCut,
  recordHandshakeAutoFallback,
  resolveStructuredAgentCommandAsync,
  savedEffectiveEffort,
  SessionMcpTools,
  setAppEnvironment,
  setHandoffText,
  stopStructuredAgentSessionRuntime,
  STRUCTURED_AGENT_RUNTIME_METADATA,
  structuredAgentRuntimeMetadata,
  structuredAgentSessionSendBody,
  structuredChatNamingDeps,
  tuiAgentDisplayName,
  usageLimitCutContinuable,
  type Answer,
  type ConversationEvent,
  type ConversationJournal,
  type ConversationStatus,
  type Envelope,
  type Model,
  type PermissionMode
} from '@daoris/refs/orca'
import type { RunsOn } from '@daoris/character'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { keepsAccounts, openAccounts } from './accounts.ts'
import { followQuestions, type Asking } from './questions.ts'
import { previewRewind } from './rewind.ts'
import { openUsage } from './usage.ts'

/** By then a maker has said how full its model is. */
const MEASURED = 1_500
const LOCAL = 'local'
const CALLER = { callerKey: 'daoris' }

/** What an agent has beside its own tools. Asked every time the conversation's agent is started. */
export type Tools = (conversation: { sessionId: string; provider: string }) => Promise<SessionMcpTools>
/** What a conversation of a room has, whichever maker's agent works in it. */
export type Equipment = {
  tools: Tools
  /** Whose agent the person wants there, on what, and what they let it do, as they have it at the moment this is asked. */
  runsOn?(): RunsOn
  /** Who its agent is and what holds for its work, as that is now. */
  instructions?: string
  /** What an agent is told that takes over from another maker's. */
  handOver?(journal: ConversationJournal): Promise<string>
  /** Called once that is another than it was. */
  changed?: (() => void) | undefined
}
export type OpenOptions = {
  data: string
  state: string
  /** The program of an agent that is not simply on PATH. */
  commands: Readonly<Record<string, string>>
  /** The makers of one account whose own sign-in on this computer may be used. */
  computer: readonly string[]
}

export function agentNamed(agent: string) {
  const metadata = structuredAgentRuntimeMetadata(agent)
  if (!metadata) throw new Error(`no agent is called ${agent}`)
  return metadata
}

/** Whether the sign-in this computer has can be used at all. */
export function onComputer(agent: string): void {
  agentNamed(agent)
  if (keepsAccounts(agent)) throw new Error(`${agent} cannot use the sign-in this computer has: Orca would keep Daoris's conversations in the person's own folder then. Sign in with accounts.add instead, to the same subscription if it is to be that one`)
}

/** What agents may do for as long as the person has not said: as in Orca, everything, and without asking. */
export const UNSAID = getDefaultNativeChatSettings().nativeChatPermissionMode

/** What Orca calls it where an account has no `auto`. */
export const NO_AUTO = 'autoPermissionUnavailable'
/** The makers whose agent turned out to have none under the account that is used here. It says so only once it is started. */
const withoutAuto = new Set<string>()
const modesOf = (maker: string): readonly PermissionMode[] | undefined => agentChatPermissionModes(maker)?.modes.filter((mode) => mode !== 'auto' || !withoutAuto.has(maker))

/** The mode there is of it with a maker: one that has it not asks. None with one that never asks. */
export function modeWith(maker: string, permissions: unknown = UNSAID): PermissionMode | undefined {
  const modes = modesOf(maker)
  return modes && (modes.find((mode) => mode === permissions) ?? 'ask')
}

export async function openConversations({ data, state, commands, computer }: OpenOptions) {
  Object.keys(commands).forEach(agentNamed)
  computer.forEach(onComputer)
  const { environment, runQuitHandlers } = createNodeServiceEnvironment({
    getPath: (name) => (name === 'userData' ? state : join(state, name)),
    getAppPath: () => fileURLToPath(new URL('.', import.meta.url)),
    getVersion: () => '0.0.0',
    // A packaged Orca fetches rules, policies and updates by itself. This is not one.
    isPackaged: () => false
  })
  setAppEnvironment(environment)
  const accounts = await openAccounts({ data, state, commands, computer })
  const programs = { agentCmdOverrides: commands }
  const usage = openUsage(state)
  followModelListings()
  const equipped = new Map<string, Equipment>()
  setHandoffText(async (journal) => equipped.get(journal.identity.sessionId)?.handOver?.(journal))
  /** What an agent has not been told yet, or not as it is now, goes ahead of the next words to it. Orca keeps what it has been told. */
  function toTell(sessionId: string, held?: string | null) {
    const { instructions } = equipped.get(sessionId) ?? {}
    if (instructions === undefined) return null
    const instructionsKey = createHash('sha256').update(instructions).digest('hex').slice(0, 16)
    return held === instructionsKey ? null : { text: held ? `This is new since you were last told. All of it holds from here on, in place of what you were told before:\n\n${instructions}` : instructions, instructionsKey, given() {} }
  }
  let hearMakers = () => {}
  /** Whoever works there turned out to have no `auto`, so nobody of that maker's is held to it any more. It is told in the conversation in
   *  Orca's words, unless it `isTold` there: by Orca itself, where it found that as the conversation began, or before Daoris was closed. */
  async function goesWithoutAuto(sessionId: string, isTold = false): Promise<void> {
    withoutAuto.add(makerOf(sessionId)!)
    hearMakers()
    if (isTold) return
    const context = { deps: host.deps, sessions: new Map([[sessionId, await host.conversation(sessionId)]]) }
    await recordHandshakeAutoFallback(context, sessionId, host.deps.store.getConversation(sessionId)!.currentFence, randomUUID())
  }
  /** Has whoever works there do what the person lets them, no more and no less. One who is to make way for another maker's agent is only
   *  kept from more. The person can think better of it meanwhile, so it is asked again after each change, for as long as `change` can
   *  make one. */
  async function holdTo(
    sessionId: string,
    change = async (permissionMode: PermissionMode): Promise<unknown> =>
      host.deps.store.replaceSessionOptions({ sessionId, fence: host.deps.store.getConversation(sessionId)!.currentFence, permissionMode, now: Date.now() })
  ): Promise<void> {
    for (let wanted; (wanted = equipped.get(sessionId)?.runsOn?.()); ) {
      const { provider, permissionMode: may = 'ask', providerSwitchedAtFence: switched } = host.deps.store.getRecord(sessionId)!, to = modeWith(provider, wanted.permissions)
      if (!to || to === may || (wanted.maker !== provider && accessRank(to) > accessRank(may))) return
      // Orca has the agent ask then. It keeps that of the conversation, whose first agent it was, and not one that took over since.
      if (to === 'auto' && may === 'ask' && switched === undefined && firstStartFellBackToAsk(await host.conversation(sessionId))) await goesWithoutAuto(sessionId, true)
      else if ((await change(to)) === false) return
    }
  }
  /** Orca asks for this each time an agent is about to get words that begin a turn, and only then looks what it may do. So nobody begins
   *  one with more or less than the person lets them at that moment, however long the agent took to start. */
  async function beforeWords(sessionId: string, _: unknown, held?: string | null) {
    await holdTo(sessionId)
    const { provider, options } = host.deps.store.getRecord(sessionId)!
    usage.begins(sessionId, provider, options?.effort ?? null)
    return toTell(sessionId, held)
  }
  const host = await ensureStructuredAgentSessionHost({
    stateDirectory: state,
    hostId: LOCAL,
    claimKeyId: 'daoris',
    teammateHomeBots: () => [],
    logger: console,
    // A workspace is a folder, named by its path.
    resolveWorkspacePath: async (workspace) => workspace,
    resolveLaunchArgs: () => [],
    resolveClaudeAuthPolicy: () => ({ account: 'system' }),
    resolveEnvironment: async () => {
      await accounts.programs
      return process.env
    },
    resolveAgentLaunchEnv: accounts.environmentOf,
    resolveAgentCommandSettings: () => programs,
    resolveCodexCommand: (options) => resolveStructuredAgentCommandAsync('codex', programs, options),
    resolveClaudeCommand: (options) => resolveStructuredAgentCommandAsync('claude', programs, options),
    bindClaudeRateLimits: accounts.bindLimits,
    launchAccountHome: (record, purpose) => accounts.homes.resolveForRecord(record, purpose),
    prepareLaunchAccountHome: (...about) => accounts.homes.prepareForRecord(...about),
    resolveAgentAccountHome: (agent) => accounts.homes.resolve(agent, 'read'),
    // Without it Claude passes over what a project allows in its own settings, and Cursor does not start at all.
    workspaceTrust: { workspaceTrustSettings: accounts.store.getSettings, workspaceTrustRepoDecision: () => undefined },
    resolveSwitchAccountHome: (agent, record) => accounts.homes.resolve(agent, agent === 'codex' ? 'read' : 'launch', { launchDirectory: record.launchDirectory ?? record.location.workspaceId }),
    // Orca lets nobody do more by a change of maker than they might before. What the person has said beyond that holds from here, so that
    // the next one need not be started twice.
    onProviderSwitched: ({ sessionId }) => holdTo(sessionId),
    turnContext: { plan: beforeWords, launchUpdate: beforeWords },
    usageLimitAutoContinue: accounts.waiting,
    // The rooms go on showing what came with somebody's words, long after no agent needs it.
    owedItemAttachmentUploads: async () => null,
    statusSink: agentHookRuntimeDeps(agentHookServer, { read: () => null }, accounts.store.getSettings).structuredAgentStatusSink,
    resolveSessionToolServers: async (record) => (await equipped.get(record.sessionId)?.tools(record)) ?? SessionMcpTools.none
  })

  host.subscribeStatus({
    id: 'daoris:accounts',
    emit(event) {
      if (event.type !== 'status') return
      const { sessionId, status } = event.session, { provider = '', options } = host.deps.store.getRecord(sessionId) ?? {}
      // Orca fills in what nobody chose, or what came to nothing, once the agent has said what it runs on.
      if (options?.effort && equipped.get(sessionId)?.runsOn?.().effort !== options.effort) usage.thinks(sessionId, provider, options.effort)
      if (status !== 'working') accounts.tell()
    }
  })

  const envelope = (sessionId: string, method: string, fields: Record<string, unknown>): Envelope => ({
    sessionId,
    clientOperationId: createStructuredAgentSessionOperationId(randomUUID),
    expectedRuntimeFence: host.deps.store.getConversation(sessionId)?.currentFence ?? null,
    payloadFingerprint: computeAgentSessionPayloadFingerprint({ method, sessionId, fields })
  })

  /** The models a maker offers in a folder, under the account its conversations use now, as far as they are known at once, and whether they
   *  are being read, or nothing came of it when they last were. `waitForListing` and `relist` are Orca's. How hard `model` can think is
   *  asked as well, where its maker says that of one at a time. */
  async function models({ agent, workspace, model, waitForListing = false, relist }: { agent: string; workspace?: string; model?: string; waitForListing?: boolean; relist?: true }) {
    agentNamed(agent)
    const { list: { listingInProgress, unavailable, ...list }, isLeftOver } = await readModelList(() => host.readModelCatalog({ agent: optionCatalogAgent(agent), waitForListing, ...(relist ? { relist } : {}), ...(model ? { selectedModel: model } : {}), ...(workspace ? { workspacePath: workspace } : {}) }))
    const known = list.origin === 'unknown' ? undefined : list, unread = !listingInProgress && (!known || isLeftOver)
    return { models: known?.models.map((model) => offer(agent, model)) ?? [], listingInProgress, unread: unread || undefined, unavailable: unavailable?.reason }
  }
  /** How hard an agent is to think. The person can choose that before it is known what the model can do. What they chose is kept as it is, and
   *  where the model turns out not to have that level it thinks as hard as it does by itself, as with Orca. */
  async function levelOf(agent: string, { model, effort }: { model?: string | undefined; effort?: string | undefined }) {
    if (!effort) return undefined
    const inventory = await host.readModelCatalog({ agent: optionCatalogAgent(agent), savedOnly: true })
    if (inventory.origin === 'unknown') return effort
    const one = inventory.models.find(({ id, isDefault }) => (model ? id === model : isDefault))
    return savedEffectiveEffort({ model: one?.id, effort }, agent, { inventory, listedModelIds: inventory.models.map(({ id }) => id) }) ?? one?.defaultEffort
  }
  const naming = structuredChatNamingDeps(() => accounts.store, {
    resolveWorkspace: async (path) => ({ path, executionHostId: LOCAL }),
    resolveNamingEnvironment: async (agent) => accounts.environmentOf(agent),
    getAgentEnvResolvers: () => undefined,
    workerTaskTitle: () => null,
    retitleOpenTab() {}
  }, console)
  /** How much a model held when it last said so, by maker, model and account: the same one can hold more on one plan than on another. */
  const measured = join(data, 'windows.json')
  const windows: Record<string, number> = existsSync(measured) ? JSON.parse(readFileSync(measured, 'utf8')) : {}
  const windowKey = (sessionId: string, model = '', agent?: string) => {
    const { provider, launchedAccount } = host.deps.store.getConversation(sessionId)!, isOther = agent !== undefined && agent !== provider
    return [isOther ? agent : provider, model, (isOther ? accounts.selected(agent) : launchedAccount?.accountId) ?? ''].join('/')
  }
  const makerOf = (sessionId: string): string | undefined => host.deps.store.getConversation(sessionId)?.provider
  /** What a conversation can run on where the person wants this. Orca gives none that asks, or is to from now on, to an agent that never
   *  does. Whoever is there goes on with it, until it need not ask any more. */
  function reachable(wanted: RunsOn, sessionId: string): RunsOn {
    const record = host.deps.store.getRecord(sessionId)
    if (!record || wanted.maker === record.provider) return wanted
    const { provider } = record, { permissions } = wanted
    return queuedPickApprovalRefusal(wanted.maker, record) ?? queuedPickApprovalRefusal(wanted.maker, { provider, permissionMode: modeWith(provider, permissions) }) ? { maker: provider, permissions } : wanted
  }
  const takesPictures = (agent: string) => host.deps.agents.capabilities(agent)?.imagePrompts ?? false

  /** Every maker whose agent can be used here. `permissions` is empty for one that never asks before it acts, and `pictures` says
   *  whether it can be shown any. */
  const makers = () =>
    STRUCTURED_AGENT_RUNTIME_METADATA.map(({ definition: { agent } }) => ({
      agent,
      name: tuiAgentDisplayName(agent) ?? agent,
      permissions: modesOf(agent) ?? [],
      accounts: keepsAccounts(agent),
      pictures: takesPictures(agent)
    }))

  return {
    makers,
    onMakers: (hear: (now: ReturnType<typeof makers>) => void) => void (hearMakers = () => hear(makers())),
    /** Has whoever works there ask, now that a start came to nothing because there is no `auto`. Orca does so by itself only as a
     *  conversation begins, and would refuse all that is said in this one. */
    async withoutAuto(sessionId: string): Promise<void> {
      await host.reads.startAttemptsEnded(sessionId)
      const { items } = await (await host.journalReads(sessionId)).continuationContext()
      await goesWithoutAuto(sessionId, items.some(({ itemId }) => itemId.includes('auto-permission-fallback')))
      await holdTo(sessionId)
    },
    models,
    reachable,
    /** Has it stand as the person lets it now, where that was said, or came to mean something else, while Daoris was closed. */
    allow: async (sessionId: string) => host.deps.store.getRecord(sessionId) && holdTo(sessionId),
    makerOf,
    /** Where another maker's agent took over and none has taken the first words yet: from whose. */
    handedFrom: (sessionId: string): string | undefined => host.deps.store.getRecord(sessionId)?.providerHandoff?.fromProvider,
    equip: (sessionId: string, what: Partial<Equipment>) => void equipped.set(sessionId, { ...equipped.get(sessionId)!, ...what }),
    async create(input: { agent: string; workspace: string; permission?: PermissionMode; model?: string; effort?: string; account?: string }, equipment?: Equipment) {
      const { agent, workspace, permission = modeWith(agent), model, account } = input
      const variable = agentNamed(agent).definition.accountHomeVariable
      // Orca would open it all the same, and ask, or never ask, without a word about what was given.
      const modes: readonly PermissionMode[] = modesOf(agent) ?? ['full-access']
      if (permission && !modes.includes(permission)) throw new Error(`${agent} has no permission "${permission}", only ${modes.join(', ')}`)
      if (account !== undefined) {
        if (keepsAccounts(agent)) throw new Error(`which account ${agent} uses is chosen for all its conversations, with accounts.select`)
        if (!variable) throw new Error(`${agent} has one account here, and it cannot be given another`)
        if (!isAbsolute(account)) throw new Error('an account is a folder, by its absolute path')
        mkdirSync(account, { recursive: true })
      }
      const accountHome = variable && account ? { variable, path: account } : await accounts.homes.resolve(agent, 'launch', { launchDirectory: workspace })
      const sessionId = randomUUID(), effort = await levelOf(agent, input)
      if (equipment) equipped.set(sessionId, equipment)
      const options = { ...(permission ? { [AGENT_CHAT_PERMISSION_MODE_OPTION_ID]: permission } : {}), ...(model ? { model } : {}), ...(effort ? { effort } : {}) }
      return value(
        await host.create(CALLER, {
          envelope: envelope(sessionId, 'agentSession.create', { worktree: workspace, agent, options }),
          location: { executionHostId: LOCAL, wslDistro: null, workspaceId: workspace, workspaceKind: 'folder' },
          provider: agent,
          agent,
          accountHome,
          runtimeKind: 'native',
          options
        })
      )
    },
    /** Settles once the conversation can take words. A start that a stop gave up holds it until its program is gone. What Orca is given
     *  before that it calls impossible, or leaves lying, and nothing wakes it again. */
    async ready(sessionId: string): Promise<void> {
      if (!host.reads.agentStarting(sessionId)) await host.reads.startAttemptsEnded(sessionId)
    },
    /** To be called once it is `ready`, with what holds then. Where `to` names another maker than the one at work, Orca has that one take
     *  over with these words, once the one before is at nothing and owes nothing. It may do there what it may do here and no more. */
    async send({ sessionId, text, pictures = [], to }: { sessionId: string; text: string; pictures?: readonly string[]; to?: RunsOn }) {
      const { maker: agent = '', model, permissions } = to ?? {}, mode = modeWith(agent, permissions), isAnother = !!to && agent !== makerOf(sessionId), effort = isAnother ? await levelOf(agent, to) : undefined
      const fields = {
        body: structuredAgentSessionSendBody(text, pictures.map((path) => ({ path }))),
        ...(isAnother ? { targetSelection: { agent, options: { ...(model ? { model } : {}), ...(effort ? { effort } : {}) }, ...(mode ? { permissionMode: mode } : {}) } } : {})
      }
      return value(await host.send(CALLER, { envelope: envelope(sessionId, 'agentSession.send', fields), ...fields, ...(to ? { personsMessage: true as const } : { userSend: true as const }) }))
    },
    async cancel({ sessionId }: { sessionId: string }) {
      return value(await host.cancel(CALLER, { envelope: envelope(sessionId, 'agentSession.cancel', {}) }))
    },
    /** Stops what an agent does outside every turn, called `turnId` here, and what it asks for in it. Orca's own stop does nothing where
     *  it knows of no turn. As with that, what the agent has going beside it ends too. */
    async cancelOutside(sessionId: string, turnId: string, asked: readonly { itemId: string; revision: number }[]) {
      const { currentFence: fence } = host.deps.store.getConversation(sessionId)!
      await host.deps.adapter.cancelTurn({ sessionId, fence, resolveLiveTurnId: async () => turnId })
      const beside = { turnId: 'background-tasks', scope: 'background-tasks' as const }
      for (const fields of [...asked.map(({ itemId, revision }) => ({ prompt: { itemId, expectedRevision: revision } })), beside]) {
        value(await host.cancel(CALLER, { envelope: envelope(sessionId, 'agentSession.cancel', fields), ...fields }))
      }
    },
    /** Ends the agent of a conversation with all it left running. The next words to it start one again. */
    end: (sessionId: string) => host.close(sessionId, 'evict', { evictedBy: 'agent-switch' }),
    /** Has the maker's agent begin anew in the conversation, told what came before as one that takes over is. What it was given had
     *  not fitted into its model, and everything after that would fail for the same reason. */
    async startOver(sessionId: string) {
      await this.end(sessionId)
      const { provider, accountHome, options, permissionMode } = host.deps.store.getRecord(sessionId)!, now = Date.now(), switchBoundaryOperationId = `switch:${now}:${provider}`
      const handoff = { fromProvider: provider, toProvider: provider, switchedAt: now, switchBoundaryOperationId, contextRequired: true as const }
      await host.deps.store.updateRecord(sessionId, { kind: 'commit-provider-switch', commit: { provider, accountHome, options, permissionMode, handoff, switchBoundaryOperationId, now } })
    },
    /** Keeps what the model that was asked for is said to hold. Its maker says so a moment after a turn is over. */
    measure(sessionId: string, model: string | undefined) {
      const key = windowKey(sessionId, model)
      setTimeout(async () => {
        const { contextUsage } = await host.readOptions(sessionId).catch(() => ({ contextUsage: undefined }))
        const { used, window } = contextUsage?.current ?? {}, holds = used?.kind === 'report' ? used.windowTokens : window?.tokens
        if (!holds || windows[key] === holds || windowKey(sessionId, model) !== key) return
        windows[key] = holds
        writeFileSync(measured, JSON.stringify(windows))
      }, MEASURED).unref()
    },
    holds: (sessionId: string, model: string | undefined, agent?: string): number | undefined => windows[windowKey(sessionId, model, agent)],
    /** All that is kept of a conversation. */
    keptOf: async (sessionId: string) => (await host.journalReads(sessionId)).continuationContext(),
    /** Ends one thing an agent has going beside its turn, and not the turn. */
    async stopTask({ sessionId, taskId }: { sessionId: string; taskId: string }) {
      const fields = { turnId: 'background-tasks', scope: 'background-tasks' as const, taskId }
      const { cancelled } = value(await host.cancel(CALLER, { envelope: envelope(sessionId, 'agentSession.cancel', fields), ...fields }))
      if (!cancelled) throw new Error('it could not be stopped, or was over already')
    },
    /** What a conversation runs on, and how full its model is. */
    async options({ sessionId }: { sessionId: string }) {
      const { current, contextUsage } = await host.readOptions(sessionId)
      return { model: current.fallbackModel ?? current.model, effort: current.effort, permission: current.permissionMode, filling: contextUsage?.current }
    },
    /** Has it go by what the person says now, from the next words that begin a turn. What its agent may do is never left over from before:
     *  where nobody says it is what a new conversation may. In the middle of a turn Orca writes into the conversation that it holds
     *  only from there. The model and the effort stay as they are where they are left out. All that is for another maker's agent goes with
     *  the words. */
    async follow(sessionId: string) {
      const { runsOn, changed } = equipped.get(sessionId) ?? {}
      if (!runsOn) return
      const set = async (key: string, wanted: string) => {
        const answer = await host.setOption(CALLER, { envelope: envelope(sessionId, 'agentSession.setOption', { key, value: wanted }), key, value: wanted })
        // While an agent is being started Orca takes nothing. It is asked again before that one gets any words.
        if (!answer.ok && answer.refusal.code === 'agent_session_ownership_unknown') return false
        if (!answer.ok && answer.refusal.details?.reason === NO_AUTO) return goesWithoutAuto(sessionId)
        return value(answer)
      }
      await holdTo(sessionId, (permission) => set(AGENT_CHAT_PERMISSION_MODE_OPTION_ID, permission))
      const { maker, model, effort } = runsOn(), had = host.deps.store.getRecord(sessionId)!, level = await levelOf(had.provider, { model: model ?? had.options?.model, effort })
      for (const [key, wanted] of Object.entries({ model, effort: level })) {
        const { provider, options } = host.deps.store.getRecord(sessionId)!
        if (maker === provider && wanted !== undefined && wanted !== options?.[key]) await set(key, wanted)
      }
      // Orca would go on telling the level that came to nothing as the one in use. It puts down the one that is once this one is gone. While an
      // agent is being started it takes nothing here either.
      const { provider, options: { effort: kept, ...options } = {} } = host.deps.store.getRecord(sessionId)!
      if (maker === provider && !level && kept && kept === effort) {
        await host.deps.store.replaceSessionOptions({ sessionId, fence: host.deps.store.getConversation(sessionId)!.currentFence, options, now: Date.now() }).catch(() => {})
      }
      changed?.()
    },
    /** A few words on what a conversation is about, from its first. None where its maker has no way to be asked beside it. */
    async titleOf(sessionId: string, words: string): Promise<string | undefined> {
      const record = host.deps.store.getRecord(sessionId)
      const made = record && (await naming.generate(record, words))
      return made && 'name' in made ? made.name : undefined
    },
    takesPictures,
    /** Keeps a file that is to come with somebody's words: what is in it, or what is in the one at `from` now. */
    async keepFile({ name, from, base64 = '' }: { name: string; from?: string; base64?: string }) {
      return { path: await getAgentSessionAttachmentStore()!.storeFile(name, from ? await readFile(from) : Buffer.from(base64, 'base64')) }
    },
    async respond(
      kind: 'approval' | 'question',
      { sessionId, ...fields }: { sessionId: string; itemId: string; expectedRevision: number } & Record<string, unknown>
    ) {
      return value(
        await host.respondToPrompt(CALLER, {
          ...fields,
          kind,
          envelope: envelope(sessionId, `agentSession.respondTo:${kind}`, fields)
        })
      )
    },
    async history({ sessionId, limit }: { sessionId: string; limit?: number }) {
      return (await host.history({ sessionId, direction: 'tail', ...(limit ? { limit } : {}) })).page
    },
    list: () =>
      host.deps.store.listConversations().map(({ sessionId, provider, location }) => ({
        sessionId,
        agent: provider,
        workspace: location.workspaceId
      })),
    /** `asking` is about every open question of the conversation, not only the ones in the event. Each subscription is one of
     *  its own: Orca drops an earlier one of the same id. */
    subscribe(sessionId: string, emit: (event: ConversationEvent, asking: Asking) => void) {
      const follow = followQuestions()
      return host.subscribe({ id: `daoris:${sessionId}:${randomUUID()}`, sessionId, commandsOnRequest: true, emit: (event) => emit(event, follow(event)) })
    },
    accounts,
    usage: usage.read,
    /** Whose agent and which model gave each reply in a conversation, how hard it thought and how many tokens that took. */
    spent: async ({ sessionId }: { sessionId: string }) => ({ replies: await usage.spent(sessionId, host.deps.store.getRecord(sessionId)) }),
    /** What every conversation is doing, and what one that a limit stopped waits for. */
    onStatus: (emit: (status: ConversationStatus & { accountId: string | null }) => void) =>
      host.subscribeStatus({
        id: `daoris:${randomUUID()}`,
        emit(event) {
          for (const session of event.type === 'snapshot' ? event.sessions : event.type === 'status' ? [event.session] : []) {
            emit({ ...session, accountId: host.deps.store.getConversation(session.sessionId)?.launchedAccount?.accountId ?? null })
          }
        }
      }),
    /** Whether a turn that a limit ended goes on by itself: now, on another account, or later, once one has room. */
    async goesOn(sessionId: string, turnItemId: string): Promise<'now' | 'later' | 'never'> {
      if ((await host.usageLimitContinue.awaitLimitSwitch(sessionId, turnItemId)) === 'moved') return 'now'
      if ((await host.usageLimitContinue.disposition(sessionId, turnItemId)) === 'pending') return 'later'
      // Where the maker did not say when, there is nothing to wait for but another account, and Orca goes on once there is one.
      const cut = await readSavedUsageLimitCut(host.deps.journalDatabase, sessionId)
      return cut?.turnItemId === turnItemId && cut.resetsAt === undefined && usageLimitCutContinuable(host.deps, sessionId, cut) ? 'later' : 'never'
    },
    /** The account it was last started under can be used after all. */
    hasRoom(sessionId: string): void {
      const { provider, launchedAccount } = host.deps.store.getConversation(sessionId) ?? {}
      if (provider && launchedAccount?.accountId) accounts.hasRoom(provider, launchedAccount.accountId)
    },
    /** Whose account the agent of a conversation was last started under, where its maker has several. */
    accountOf(sessionId: string): string | undefined {
      const { provider, launchedAccount } = host.deps.store.getConversation(sessionId) ?? {}
      return provider && launchedAccount?.accountId ? accounts.emailOf(provider, launchedAccount.accountId) : undefined
    },
    /** A person's choice not to go on by itself, and to after all. */
    keepWaiting: ({ on, ...cut }: { on: boolean; sessionId: string; turnItemId: string; resetsAt: number }) => host.usageLimitContinue[on ? 'resume' : 'cancel'](cut),
    previewRewind: ({ sessionId, itemId }: { sessionId: string; itemId: string }) => previewRewind(host, sessionId, itemId),
    async rewind({ sessionId, itemId, restoreFiles = false, seen }: { sessionId: string; itemId: string; restoreFiles?: boolean; seen?: string }) {
      if (restoreFiles) {
        const now = await previewRewind(host, sessionId, itemId)
        if (!now.canRestoreFiles) throw new Error(`the files cannot be put back: ${now.reason}`)
        if (now.seen !== seen) throw new Error('the files are not as they were when it was shown which of them would change')
      }
      const { epoch } = (await host.history({ sessionId, direction: 'tail', limit: 1 })).page
      const fields = { itemId, expectedEpoch: epoch, restoreFiles }
      return value(await host.rewind(CALLER, { envelope: envelope(sessionId, 'agentSession.rewind', fields), ...fields }))
    },
    async remove({ sessionId }: { sessionId: string }) {
      const done = await deleteOrcaChat(WITHOUT_TABS, sessionId)
      if (done.outcome === 'refused') throw new Error(`the conversation was not deleted: ${done.reason}`)
      usage.forget(sessionId)
    },
    async close() {
      await usage.close()
      await stopStructuredAgentSessionRuntime({ trigger: 'quit' })
      await accounts.close()
      runQuitHandlers()
    }
  }
}

/** A model as a window lists it. `efforts` is missing where its maker does not say. A name that a maker only spells otherwise, such as with a
 *  hyphen, is spelt as where nothing but its id is known. */
function offer(agent: string, { id, label, description, isDefault, efforts, effortsKnown, defaultEffort }: Model) {
  const name = modelName(agent, id), letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  return {
    id, label: letters(name) === letters(label) ? name : label, description, isDefault, defaultEffort,
    efforts: effortsKnown === false ? undefined : efforts?.map(({ value: id, label, description }) => ({ id, label, description }))
  }
}

export type Conversations = Awaited<ReturnType<typeof openConversations>>

/** An Orca with no tabs, no bots and no workers, as deleting a conversation needs to see it. */
const WITHOUT_TABS = {
  ensureStructuredAgentSessionHost: async () => {},
  chatTabPeople: () => [],
  closeChatTabs: async () => ({ hostList: true }),
  captureStructuredAgentSessionPresentation: () => ({ raw: null, saved: [] }),
  currentLocalStructuredSessionPresentation: () => null,
  removeCapturedStructuredSessionSavedTabs: () => {},
  reconcileStructuredQuestionAttention: () => {},
  getExistingOrchestrationDb: () => null,
  bots: { list: () => [] }
}

function value<T>(answer: Answer<T>): T {
  if (answer.ok) return answer.value
  throw new Error(`${answer.refusal.code}: ${answer.refusal.message}`)
}
