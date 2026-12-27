// What Daoris relies on in ../src/orca.ts, written by hand so a type check never reads refs/.
// Only the parts we touch are named; Orca's own declarations say the rest.
import type { Stats } from 'node:fs'
import type { FileHandle } from 'node:fs/promises'

/** What an agent may do without asking. An agent offers some of these. */
export type PermissionMode = 'ask' | 'accept-edits' | 'auto' | 'full-access'

export type Refusal = { code: string; message: string; details?: { reason?: string } }
export type Answer<T> = { ok: true; value: T } | { ok: false; refusal: Refusal }

/** Names one request once, so a repeat is answered and not done again. */
export type Envelope = {
  sessionId: string
  clientOperationId: string
  expectedRuntimeFence: number | null
  payloadFingerprint: string
}
export type AccountHome = { variable: string; path: string } | { kind: string }
export type Location = {
  executionHostId: string
  wslDistro: string | null
  workspaceId: string
  workspaceKind: 'git-worktree' | 'folder'
}
/** A picture is named by its path on this computer. */
export type SendBody = { kind: 'message'; role: 'user'; blocks: readonly { type: string; text?: string; path?: string }[] }

/** `intent` is missing from what neither allows nor refuses the one thing asked, such as stopping the turn. */
export type PromptOption = {
  id: string
  label: string
  intent?: 'allow_once' | 'allow_always' | 'reject_once' | 'reject_always'
}
type Prompt = { options: readonly PromptOption[]; resolution: { state: string; selectedOptionId?: string | null; answers?: readonly { questionId: string; optionIds: readonly string[]; other?: string }[]; feedback?: string; resolvedAt?: number | null } }
export type Approval = {
  kind: 'approval'
  title: string
  toolName?: string
  /** A few words on what it is about, such as the name of the file. */
  description?: string
  /** Why the agent may not do it without asking. */
  decisionReason?: string
  /** What it was given, as text, and cut when it is long. Some agents give nothing here. */
  detail: string | null
  /** No agent may answer it. */
  personOnly?: true
  /** A refusal can say why. */
  declineFeedback?: true
} & Prompt
export type Choice = { id: string; question: string; options: readonly PromptOption[]; freeTextQuestionId?: string }
/** Several come together in `questions`; one alone may come as the row itself. */
export type Question = { kind: 'question'; question: string; questions?: readonly Choice[]; freeTextQuestionId?: string } & Prompt
/** `steered` is one that was ended only to take the words that came next. `userItemId` is what opened it, and its own row where
 *  the agent went to work without having been told anything. */
export type TurnState = { state: 'running' | 'completed' | 'interrupted' | 'unverifiable'; outcome?: string; steered?: true; userItemId?: string; startedAt?: number; completedAt?: number; contextUsage?: Filling }
/** How much of what a model can hold at once is taken, as its maker last said. A maker says one of these, or nothing. */
export type Filling = {
  window?: { tokens: number }
  used?:
    | { kind: 'report'; model: string; usedTokens: number; windowTokens: number; autoCompactAtTokens?: number; categories: { id?: string; name: string; tokens: number; deferred?: true }[] }
    | { kind: 'estimate'; usage: { inputTokens: number; cacheCreationInputTokens: number; cacheReadInputTokens: number } }
    | { kind: 'percentage'; percentage: number }
    | { kind: 'unknown' }
}
/** What an agent has going beside its turn: a command left running, a helper it sent off. `providerId` is what stops it. */
export type ChildWork = {
  id: string
  providerId?: string
  kind: 'agent' | 'workflow' | 'command' | 'monitor' | 'unknown'
  name?: string
  description?: string
  agentType?: string
  model?: string
  state: 'working' | 'monitoring' | 'waiting' | 'blocked' | 'done' | 'idle' | 'unverifiable'
  outcome?: 'succeeded' | 'failed' | 'cancelled' | 'unknown'
  /** What it does right now, and the last it said. */
  operation?: { toolName: string; input?: string }
  lastMessage?: string
  firstObservedAt: number
  settledAt?: number
  stoppable: boolean
  /** The tool call it came of. */
  invocation: { invocationId: string }
}
/** `incomplete` where more is going than is listed. */
export type Beside = { children?: ChildWork[]; finishedRuns?: ChildWork[]; supportsTaskStop?: boolean; incomplete?: true }
/** `head` is where a text that is too long for a window was cut. Of what a tool gives back a conversation keeps 64 KiB: more than that is
 *  `truncated` for good, with its beginning and its end in `head`. */
type Payload = { head: string; byteLength: number; truncated: boolean }
/** One row of a conversation. Kinds we do not name still arrive. */
export type ItemBody =
  /** What came of a command that Claude left running stands in a block that names the call it was begun with. */
  | { kind: 'message'; role: string; blocks: readonly { type: string; text?: string; parentToolUseId?: string; state?: ChildWork['state']; settledAt?: number }[]; completedAt?: number }
  | { kind: 'tool-call'; name: string; callId?: string; input: unknown; state: 'running' | 'completed' | 'failed'; endedAs?: string; output?: Payload; editPatch?: unknown }
  | Approval
  | Question
  | ({ kind: 'turn' } & TurnState)
  | { kind: 'diff'; path: string; patch: Payload }
  | { kind: 'status'; text: string; failure?: { kind: string }; providerFrame?: { payload?: Payload }; /** The words are Orca's own of a change to another maker or model. */ harnessSwitch?: object }
/** Rows of one turn share its id. They stand in the order of `sequence`, and those of one write in that of `sequenceIndex`. A row
 *  with an `agentId` is that helper's own. */
export type Item = { itemId: string; revision: number; body: ItemBody; sequence: number; sequenceIndex?: number; observedAt: number; turnScope?: { kind?: string; turnItemId?: string }; agentId?: string; providerParentRef?: string }
/** What became of one thing sent. */
export type Submission = {
  clientMessageId: string
  payloadFingerprint: string
  dispatchState: string
  /** What it was sent as, where it had to wait in the queue first. */
  queuedMessageId?: string
  /** When Orca gave it to the agent, which may read it later. */
  handedOverAt?: number
  /** What the agent calls it, once it has taken it. The turn that it opened has this for its `userItemId`. */
  providerItemId?: string | null
}
export type Journal = { items: readonly Item[]; submissions: readonly Submission[] }
/** What is new, and what is gone since the last. */
type Rows = Journal & { removedItemIds: readonly string[] }
export type HistoryPage = Rows & { epoch: string; hasOlder: boolean }

/** Something sent that waits for the turn before it to end. A `returned` one waits for a person, and so does all that waits
 *  when an agent was stopped or its turn failed. */
type Queued = { messageId: string; body: SendBody; state: 'waiting' | 'returned'; paused?: true; queuePaused?: boolean }
/** Each whole, and missing where it is as it was. */
type Queue = { queuedMessages?: readonly Queued[] | null; backgroundTasks?: Beside | null }

export type ConversationEvent =
  | ({ type: 'snapshot' | 'reset'; sessionId: string; page: HistoryPage } & Queue)
  | ({ type: 'batch'; sessionId: string; batch: Rows; contextUsage?: Filling | null } & Queue)
  | { type: 'end' }

export type ConversationRecord = {
  sessionId: string
  /** The maker whose agent does the work now. */
  provider: string
  location: Location
  currentFence: number
  /** The account its agent was last started under. */
  launchedAccount?: { accountId?: string }
}

/** What a conversation stopped by a limit waits for. Times are in milliseconds since 1970. */
export type LimitWait = {
  turnItemId: string
  resetsAt: number
  /** When it goes on, where that is not `resetsAt`. */
  continueAt?: number
  /** When another account has room again, where that is sooner. */
  switchResetAt?: number
  state: 'scheduled' | 'cancelled' | 'failed' | 'off'
}
export type ConversationStatus = { sessionId: string; agent: string; status: 'working' | 'attention' | 'idle' | null; usageLimitContinue?: LimitWait }
export type StatusEvent =
  | { type: 'snapshot'; sessions: readonly ConversationStatus[] }
  | { type: 'status'; session: ConversationStatus }
  | { type: 'removed'; sessionIds: readonly string[] }
  | { type: 'end' }

/** `effortsKnown` is false where the maker does not say how hard this one can be made to think. */
export type Model = { id: string; label: string; description?: string; isDefault: boolean; efforts?: readonly { value: string; label: string; description?: string }[]; effortsKnown?: false; defaultEffort?: string }
/** What a conversation runs on from its next turn. */
export type SessionOptions = {
  contextUsage?: { current: Filling }
  current: { model?: string; fallbackModel?: string; effort?: string; permissionMode?: string }
}
/** `listingInProgress` is there as long as it is still being read, also beside what was read before. `unavailable` says why its agent cannot
 *  work here at all, where that is known. That its program was asked and gave nothing is not said, but by `readModelList`. */
export type ModelList = ({ origin: 'unknown' } | { origin: 'live-session' | 'probe'; models: readonly Model[]; fetchedAt: number }) & { listingInProgress?: true; unavailable?: { reason: 'notSignedIn' | 'cliMissing' | 'agentCommandNotRunnable' } }

/** What is said in the middle of a turn joins it, or the agent takes it only once Orca has cancelled the turn. */
type Steering = 'inject' | 'queue'
type Caller = { callerKey: string }
/** What a conversation is to run on from the words that name it. What it may do is never more than it may already. */
export type Target = { agent: string; options?: Readonly<Record<string, string>>; permissionMode?: PermissionMode }
/** A change of maker as Orca writes it down. The agent's own conversation begins anew, and with `handoff` it is told what came before. */
type Switched = { provider: string; accountHome: AccountHome; options?: Readonly<Record<string, string>> | undefined; permissionMode?: PermissionMode | undefined; switchBoundaryOperationId: string; now: number
  handoff: { fromProvider: string; toProvider: string; switchedAt: number; switchBoundaryOperationId: string; contextRequired: true } }
/** Where Orca keeps conversations and the points before their turns. */
export type JournalDatabase = { readonly journal: unique symbol }
/** A conversation that is open, as Orca has it. */
type OpenConversation = { readonly conversation: unique symbol }
export interface ConversationHost {
  readonly deps: {
    journalDatabase: JournalDatabase
    logger: Logger
    /** As the running agent has it, where only that tells. */
    adapter: {
      steeringMode?(sessionId: string): Steering | undefined
      /** Interrupts the agent, if the turn it is told of is one. The host's own `cancel` ends in this. */
      cancelTurn(input: { sessionId: string; fence: number; resolveLiveTurnId(): Promise<string | null> }): Promise<{ cancelled: boolean }>
    }
    agents: { capabilities(agent: string): { steering: Steering; imagePrompts: boolean } | undefined }
    store: {
      getConversation(sessionId: string): ConversationRecord | null
      getRecord(sessionId: string): SessionRecord | null
      listConversations(): ConversationRecord[]
      updateRecord(sessionId: string, command: { kind: 'commit-provider-switch'; commit: Switched }): Promise<unknown>
      /** As `setOption` does in the end. That one waits for what is under way in the conversation, and this does not. While an agent is
       *  being started neither does it. `options` are all there are from then on, so that one of them can be let go. */
      replaceSessionOptions(change: { sessionId: string; fence: number; now: number } & ({ permissionMode: PermissionMode } | { options: Readonly<Record<string, string>> })): Promise<unknown>
    }
  }
  subscribeStatus(input: { id: string; emit(event: StatusEvent): void }): () => void
  /** Has the maker's program asked where nothing is known or that is old, and answers at once with what is. `waitForListing` answers when
   *  more of it is known, or after half a minute. Where nothing could be read it holds back for a while, unless it is to
   *  `relist`, which goes with waiting: without that the answer is as it was before. With `selectedModel` it is also asked how hard that one
   *  can think, where its maker says so only then. With `savedOnly` it starts no program and says what is known. */
  readModelCatalog(request: { agent: string; workspacePath?: string; selectedModel?: string; waitForListing?: boolean; relist?: true; savedOnly?: true }): Promise<ModelList>
  readonly usageLimitContinue: {
    /** Whether another account takes over a turn that a limit ended. Answers once that is decided, and null where none could. */
    awaitLimitSwitch(sessionId: string, turnItemId: string): Promise<'moved' | 'stays' | null>
    /** Whether such a turn still goes on by itself, now or later. */
    disposition(sessionId: string, turnItemId: string): Promise<'pending' | 'ended' | 'ambiguous'>
    cancel(cut: { sessionId: string; turnItemId: string; resetsAt: number }): Promise<void>
    resume(cut: { sessionId: string; turnItemId: string; resetsAt: number }): Promise<void>
  }
  checkRewindCheckpoint(sessionId: string, itemId: string): Promise<{ canRestoreFiles: true } | { canRestoreFiles: false; reason: string }>
  rewind(
    caller: Caller,
    params: { envelope: Envelope; itemId: string; expectedEpoch: string; restoreFiles: boolean }
  ): Promise<Answer<{ itemId: string; epoch: string; filesRestored?: boolean; filesPartlyRestored?: { folder: string; backupDir: string } }>>
  create(
    caller: Caller,
    params: {
      envelope: Envelope
      location: Location
      provider: string
      agent: string
      accountHome: AccountHome
      runtimeKind: 'native'
      options: Readonly<Record<string, string>>
    }
  ): Promise<Answer<{ sessionId: string }>>
  /** In the middle of a turn it goes into that turn, however the agent takes it. After a stop nothing that waits goes out
   *  until something is sent as a person's: `userSend` by themselves, `personsMessage` for them by whoever keeps their words. What the
   *  first had not got through before a stop, Orca says again with the next. With another maker it waits until the agent there is at nothing and owes no answer. */
  send(caller: Caller, params: { envelope: Envelope; body: SendBody; targetSelection?: Target; userSend?: true; personsMessage?: true }): Promise<Answer<{ clientMessageId: string }>>
  /** Ends the turn, and what a limit keeps from going on does not go on by itself any more. With a scope it ends only what goes on
   *  beside the turn, one thing or all of it. */
  /** The turn, one thing beside it, or all of these where no `taskId` is given. Or a `prompt`, which is refused with that. */
  cancel(caller: Caller, params: { envelope: Envelope; turnId?: string; scope?: 'background-tasks'; taskId?: string; prompt?: { itemId: string; expectedRevision: number } }): Promise<Answer<{ cancelled: boolean }>>
  /** Ends the agent of a conversation and all it has going, and rejects where that cannot be proven. The conversation stays, and the
   *  next words to it start an agent again. `evictedBy` is only for the log. */
  close(sessionId: string, cause: 'evict', options: { evictedBy: 'agent-switch' }): Promise<void>
  /** Holds from the next turn. Answers with all that is chosen now, for one choice can end another. */
  setOption(caller: Caller, params: { envelope: Envelope; key: string; value: string }): Promise<Answer<{ options?: Readonly<Record<string, string>> }>>
  readOptions(sessionId: string): Promise<SessionOptions>
  respondToPrompt(
    caller: Caller,
    params: { envelope: Envelope; kind: 'approval' | 'question'; itemId: string; expectedRevision: number } & Record<string, unknown>
  ): Promise<Answer<unknown>>
  subscribe(input: {
    id: string
    sessionId: string
    /** Without it Orca starts the maker's program to list the commands it has, to be told with every event. */
    commandsOnRequest: true
    emit(event: ConversationEvent): void
  }): Promise<() => void>
  journalReads(sessionId: string): Promise<ConversationJournal['reads']>
  conversation(sessionId: string): Promise<OpenConversation>
  readonly reads: {
    /** An agent is being started, and nobody has given that up. */
    agentStarting(sessionId: string): boolean
    /** Resolves once every start is over and has given back what it held, those included that a stop gave up. */
    startAttemptsEnded(sessionId: string): Promise<void>
  }
  /** Not `ok` when the caller's place in the conversation is gone; the page is the newest either way. */
  history(request: { sessionId: string; direction: 'tail'; limit?: number }): Promise<{ ok: boolean; page: HistoryPage }>
}

/** The one that is open. */
export declare function getStructuredAgentSessionHost(): ConversationHost | null
/** Takes back, for good, what waits in a conversation's queue and matches, and says what that was. */
export declare function withdrawUnsettledQueuedMessages(
  host: ConversationHost,
  sessionId: string,
  options: { matches(waiting: Queued): boolean }
): Promise<Queued[]>

/** The program each agent is started with, where the person names one. */
export type CommandSettings = { agentCmdOverrides: Readonly<Record<string, string>> }
type SearchOptions = { pathEnv?: string | null; homePath?: string; signal?: AbortSignal }
type Command = { command: string; prefixArgs: string[] }
export declare function resolveStructuredAgentCommandAsync(
  agent: string,
  settings: CommandSettings,
  options?: SearchOptions
): Promise<Command>

type Logger = Record<'warn' | 'error', (message: string, details?: unknown) => void>
export declare function ensureStructuredAgentSessionHost(deps: {
  stateDirectory: string
  hostId: string
  claimKeyId: string
  teammateHomeBots: () => readonly never[]
  logger: Logger
  resolveWorkspacePath(workspaceId: string): Promise<string>
  resolveLaunchArgs(agent: string): string[]
  resolveClaudeAuthPolicy(): { account: 'system' }
  resolveEnvironment(): Promise<NodeJS.ProcessEnv>
  /** Laid over that environment for one maker's agents. */
  resolveAgentLaunchEnv(agent: string): Record<string, string>
  resolveAgentCommandSettings(): CommandSettings
  /** Whether the folder a conversation works in is trusted as its agent starts. Asked for Claude and Cursor. */
  workspaceTrust: { workspaceTrustSettings(): Settings; workspaceTrustRepoDecision(): undefined }
  /** Without these two, Codex and Claude ignore the settings above and start what is installed. */
  resolveCodexCommand(options?: SearchOptions): Promise<Command>
  resolveClaudeCommand(options?: SearchOptions): Promise<Command>
  bindClaudeRateLimits(folder: string, accountId: string | null): unknown
  /** The account a conversation would be taken up under now. */
  launchAccountHome(record: ConversationRecord, purpose?: 'read' | 'identity'): Promise<AccountHome | null>
  prepareLaunchAccountHome: StructuredAgentAccountHomes['prepareForRecord']
  /** The account a maker's models are listed under. Without it nothing is listed. */
  resolveAgentAccountHome(agent: string): Promise<AccountHome>
  /** The account a conversation goes on under once its words name another maker. Without it none can be named. */
  resolveSwitchAccountHome(agent: string, record: ConversationRecord & { launchDirectory?: string }): Promise<AccountHome>
  /** Called once a conversation is another maker's, before its agent is started. */
  onProviderSwitched(record: { sessionId: string }): Promise<void>
  /** What goes ahead of the words that open a turn. `held` is the key of what the agent was last told, kept with the conversation, and
   *  null where it knows none of it: it is new, or another maker's, or has made room for more by dropping what it was told. */
  turnContext: Record<'plan' | 'launchUpdate', (sessionId: string, message: SendBody, held?: string | null) => Promise<{ text: string; instructionsKey: string; given(): void } | null>>
  usageLimitAutoContinue: LimitWaiting
  /** Which files that came with messages are still wanted, beside those of its own conversations. Null keeps them all. */
  owedItemAttachmentUploads(): Promise<null>
  /** Without it nothing is known of what goes on beside a turn. */
  statusSink: StatusSink
  /** Asked every time an agent is started. */
  resolveSessionToolServers(record: ConversationRecord): Promise<SessionMcpTools>
}): Promise<ConversationHost>
export declare function stopStructuredAgentSessionRuntime(options?: { trigger?: 'quit' }): Promise<void>

type StatusSink = { readonly sink: unique symbol }
type HookServer = { readonly server: unique symbol }
export declare const agentHookServer: HookServer
export declare function agentHookRuntimeDeps(server: HookServer, panes: { read(): null }, settings: () => Settings): { structuredAgentStatusSink: StatusSink }

type AgentMetadata = {
  /** The variable is missing for OpenCode, whose account is not one folder. */
  definition: { agent: string; accountHomeVariable?: string }
}
export declare const STRUCTURED_AGENT_RUNTIME_METADATA: readonly AgentMetadata[]
export declare function structuredAgentRuntimeMetadata(agent: string): AgentMetadata | null
export declare function tuiAgentDisplayName(agent: string): string | null

export declare function computeAgentSessionPayloadFingerprint(input: {
  method: string
  sessionId: string
  fields: Record<string, unknown>
}): string
export declare function createStructuredAgentSessionOperationId(randomUuid: () => string): string
export declare function structuredAgentSessionSendBody(text: string, pictures: readonly { path: string }[]): SendBody

/** As large as a file may be that comes with somebody's words. */
export declare const AGENT_SESSION_ATTACHMENT_MAX_BYTES: number
/** Keeps the bytes under this name and says where. */
export declare function getAgentSessionAttachmentStore(): { storeFile(name: string, bytes: Buffer): Promise<string> } | null
/** What a conversation was told to run on. Orca fills in what nobody chose with what it ran on. */
export type SessionRecord = { readonly record: unique symbol; provider: string; accountHome: AccountHome; options?: Readonly<Record<string, string>>; permissionMode?: PermissionMode
  /** There from the moment another maker took over until its agent has taken the first words, with what came before. */
  providerHandoff?: { fromProvider: string }
  /** There from the first time another maker took over. */
  providerSwitchedAtFence?: number
  /** What its maker's program calls the conversation, the last one last, and what those of the makers before called it. */
  providerHandleChain: readonly { handle: { agent: string; nativeId: string } }[]
  pastConversations?: readonly { provider: string; nativeId: string }[] }
/** All of a conversation as Orca keeps it, and where. */
export type ConversationJournal = { readonly identity: { sessionId: string }; readonly stateDirectory: string; readonly reads: { continuationContext(): Promise<Kept> } }
/** Of a `continued` row there is only a part of the text here. All that is kept of it goes into the file. */
type Kept = Journal & { truncated: boolean; continued: readonly { itemId: string }[] }
export declare function setHandoffText(tell: (journal: ConversationJournal) => Promise<string | undefined>): void
/** One file for each conversation, written over the next time, with all that is kept of it. None where nothing was said. */
export declare function writeContinuationContext(input: { context: Kept; journal: ConversationJournal; sessionId: string; wslDistro: null }): Promise<{ transcriptPath?: string }>
export declare function firstStartFellBackToAsk(conversation: OpenConversation | null): boolean
export declare function recordHandshakeAutoFallback(context: { deps: ConversationHost['deps']; sessions: ReadonlyMap<string, OpenConversation> }, sessionId: string, fence: number, key: string): Promise<void>
export declare function queuedPickApprovalRefusal(agent: string, current: { provider: string; permissionMode?: PermissionMode }): string | undefined
export declare function structuredChatNamingDeps(
  store: () => SettingsStore,
  runtime: {
    resolveWorkspace(workspace: string): Promise<{ path: string; executionHostId: string }>
    resolveNamingEnvironment(agent: string): Promise<Record<string, string>>
    getAgentEnvResolvers(): undefined
    workerTaskTitle(): null
    retitleOpenTab(): void
  },
  logger: Logger
): { generate(record: SessionRecord, firstWords: string): Promise<{ name: string } | { error: string } | null> }

export declare function agentSessionSendBodyFingerprint(sessionId: string, body: SendBody): string

type TurnRow = { itemId: string; turn: TurnState }
export declare function structuredAgentSessionSendTurn(
  journal: Journal,
  send: { clientMessageId: string; fingerprint: string }
):
  | { kind: 'unsent' | 'edited' | 'pending' | 'none' }
  | ({ kind: 'turn' } & TurnRow)
  | { kind: 'shared'; turn?: TurnRow }
  | { kind: 'refused'; rejection?: unknown }
/** `botProse` is all it said after its last step, and empty where a step came after whatever it said. `prose` is the last it said, either way. */
export declare function structuredAgentSessionTurnReply(items: readonly Item[], turnItemId: string): { prose: string; botProse: string }
type LimitCut = { turnItemId: string; resetsAt?: number }
export declare function readSavedUsageLimitCut(database: JournalDatabase, sessionId: string): Promise<LimitCut | null>
export declare function usageLimitCutContinuable(host: ConversationHost['deps'], sessionId: string, cut: LimitCut): boolean
export declare const NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE: string
export declare function agentJournalSubmissionKey(clientMessageId: string): string
export declare function structuredAgentSessionTurnFailure(items: readonly Item[], turnItemId: string): { kind: string } | undefined
export declare function structuredAgentSessionTurnFailureLine(items: readonly Item[], turnItemId: string): string | undefined
export declare function providerContextFullFailure(error: { code?: unknown; message?: unknown; status?: unknown }): object | null
export declare function readAgentSessionFailureFact(rejection: unknown): { kind: string } | undefined
export declare function structuredAgentSessionRefusalLine(rejection: unknown, agent: string | undefined): string | undefined

/** `credential` keeps the server behind the address and token `grant` gives. */
type ToolServer = { name: string; url: string; transport: 'http'; credential: string }
export declare class SessionMcpTools {
  private readonly nominal: true
  static readonly none: SessionMcpTools
  static for(
    relay: { grant(): Promise<{ origin: string; token: string }> },
    launch: { bot: null; agent: string },
    sources: { host: { folder: string; servers: readonly ToolServer[] } }
  ): Promise<SessionMcpTools>
}

/** Begins to hear what comes of it whenever a maker's program is asked for its models. To be called before the host is there. */
export declare function followModelListings(): void
/** Whether the list that `ask` is answered with is only still there, since nothing came of it when that one was last to be read anew. */
export declare function readModelList<List>(ask: () => Promise<List>): Promise<{ list: List; isLeftOver: boolean }>
/** Undefined where the model is known not to have that level: it thinks as hard as it does by itself then. */
export declare function savedEffectiveEffort(choice: { model?: string | undefined; effort?: string | undefined }, agent: string, known: { inventory: ModelList; listedModelIds: readonly string[] }): string | undefined
export declare function optionCatalogAgent(agent: string): string
export declare function modelName(agent: string, model: string): string

export declare function toolCallHasSideEffects(name: string, input: unknown): boolean
/** The object in a text that is JSON; anything else as it is. */
export declare function normalizeToolInput(input: unknown): unknown
export declare function toolFilePath(input: unknown): string | null
/** Throws for a folder, or anything else that is no file. */
export declare function openLocalRegularFile(path: string): Promise<{ handle: FileHandle; stats: Stats }>
/** Throws once there is more than `limit` bytes. */
export declare function readLocalFileBounded(handle: FileHandle, limit: number, expectedSize?: number): Promise<Buffer>
/** No more than 512 KiB at once. */
export declare function readFileHandleRange(handle: FileHandle, size: number, offset: number, length: number): Promise<{ contentBase64: string; bytesRead: number }>
/** Null for an agent that never asks. */
/** From the one that asks most to the one that asks nothing. */
export declare function agentChatPermissionModes(agent: string): { modes: readonly PermissionMode[] } | null
/** How much a mode allows, against the others. */
export declare function accessRank(mode: PermissionMode): number
export declare function getDefaultNativeChatSettings(): { nativeChatPermissionMode: PermissionMode }
export declare const AGENT_CHAT_PERMISSION_MODE_OPTION_ID: string

/** The two makers Orca keeps several accounts for by itself. */
export type AccountMaker = 'claude' | 'codex'
type SavedAccount = {
  id: string; email: string; displayName?: string
  /** Claude's and Codex's word for on whose behalf, with what tells two of the same name apart. */
  organizationName?: string | null; organizationUuid?: string | null; workspaceLabel?: string | null; workspaceAccountId?: string | null
  /** Its folder has no sign-in. Codex's accounts never say it. */
  needsSignIn?: true
}
type AccountsOf = { accounts: readonly SavedAccount[]; activeAccountId: string | null }
/** `signedOutAt` is when an agent was last told that its sign-in is no longer taken. */
type KeptAccount = { id: string; email: string; lastAuthenticatedAt: number; signedOutAt?: number }
export type LimitWindow = { usedPercent: number; windowMinutes: number; resetsAt: number | null }
/** What was last read of an account's limits. */
export type Limits = {
  status: string
  updatedAt: number
  error: string | null
  planType?: string | null
  session: LimitWindow | null
  weekly: LimitWindow | null
  monthly?: LimitWindow | null
  fableWeekly?: LimitWindow | null
  /** What kept them from being read, in one of Orca's own words for it, such as `network` or `rate-limited`. */
  usageMetadata?: { failureKind?: string }
}
type ReadLimits = { readonly read: unique symbol }
export declare function getObservedAccountUsage(read: ReadLimits, account: { accountId: string; runtime: 'host'; wslDistro: null }): Limits | null
export declare function usageSignedOutAt(reading: Limits): number | undefined

/** How a sign-in reaches a person who is not where the maker's program runs. The page asks for `userCode`, or gives one with `needsCode`. */
type SignInChannel = { signal: AbortSignal; onPrompt(prompt: { url: string; userCode: string | null; needsCode: boolean }): void; nextCode(): Promise<string> }
/** Where the program keeps what it signs in to. Another system's folder has the last two, and Windows's has null for them. */
type SignInFolder = { windowsPath: string; linuxPath: string | null; wslDistro: string | null }
type RunProgram = (args: string[], folder: SignInFolder, timeoutMs: number, options?: { browser?: string }) => Promise<string>
export declare const runClaudeCommandProcess: RunProgram
/** Rejects where the program ends without having let anybody in, and once the channel is aborted. */
export declare function runClaudePastedCodeLogin(folder: SignInFolder, run: RunProgram, channel: SignInChannel, setCancel: () => void): Promise<void>
export declare function isClaudeLocalSignInLink(link: string): boolean
export declare function resolveClaudeCommandAsync(): Promise<string>
type CodexWay = 'page' | 'code'
export declare const CODEX_SIGN_IN_MS: Record<CodexWay, number>
/** The page asks for `code`, where it was asked for with one. Rejects where nobody has signed in, and once it is aborted. */
export declare function signInToCodex(home: string, asked: { way: CodexWay; signal: AbortSignal; onPage(page: { url: string; code?: string | undefined }): void }): Promise<void>
/** For as long as `take` runs, Orca finds that folder signed in to wherever it would have the person sign in to Codex. */
export declare function handOver<T>(home: string, into: (folder: string) => void, take: () => Promise<T>): Promise<T>
export declare function undoHandOver(folder: string, accountId: string, isKept: boolean): Promise<void>
export declare function removeClaudeReauthStagingFolder(folder: { configDir: string; readPath: string }, target: { runtime: 'host' }): Promise<void>
/** The queues are the caller's, and one that is empty is taken out. */
export declare function runKeyedSerializedOperation<Key, Done>(queues: Map<Key, Promise<void>>, key: Key, operation: () => Promise<Done>): Promise<Done>

export type UsageRange = '7d' | '30d' | '90d' | 'all'
type UsageHost = {
  signal: AbortSignal
  userDataPath: string
  readCatalog(): Promise<{ repoIds: string[]; worktreesByRepo: never[] }>
  claudeProfileDirs(): Promise<string[]>
  openCodeAccountDataDirs(): Promise<string[]>
  telemetry: { isEnabled(): Promise<boolean>; capture(): Promise<boolean> }
}
type ClaudeTokens = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number }
type CodexTokens = { inputTokens: number; cachedInputTokens: number; outputTokens: number }
declare class UsageStore<Row> {
  constructor(host: UsageHost)
  getScanState(): { enabled: boolean; lastScanCompletedAt: number | null; lastScanError: string | null }
  /** Nothing is counted before. */
  setEnabled(enabled: boolean): Promise<unknown>
  refresh(force?: boolean): Promise<unknown>
  /** Days without any use are left out. Models stand from the most used on. */
  getSnapshot(scope: 'all', range: UsageRange, recentSessions: number): {
    summary: { sessions: number; estimatedCostUsd: number | null; hasUnpricedModels: boolean }
    daily: ({ day: string } & Row)[]
    modelBreakdown: ({ label: string; estimatedCostUsd: number | null } & Row)[]
  }
  stopScanAdmission(): void
  settleScansForShutdown(): Promise<void>
  flush(): Promise<void>
}
export declare class ClaudeUsageStore extends UsageStore<ClaudeTokens> { private readonly maker: 'claude' }
export declare class CodexUsageStore extends UsageStore<CodexTokens> { private readonly maker: 'codex' }
export declare function stopUsageScanWorker(): Promise<void>
export declare function structuredSessionRecoveryOptions(record: SessionRecord | null, env: NodeJS.ProcessEnv, input: { cache: object; assertCurrent(): void }): Promise<{ transcriptPath?: string }>
export declare function readClaudeUsageScanFile(path: string): Promise<{ turns: ({ timestamp: string; model: string | null } & ClaudeTokens)[] }>
/** Goes through the lines of one file in order, and keeps in `context` what it needs of those before. */
export declare function parseCodexUsageRecord(line: string, context: object): ({ timestamp: string; model: string | null } & CodexTokens) | null

type Cooldowns = Readonly<Record<string, number>>
export type Settings = {
  agentCmdOverrides: Readonly<Record<string, string>>
  agentStatusHooksEnabled: boolean
  agentWorkspaceTrustEnabled: boolean
  automaticAccountSwitching: boolean
  /** `{basePrompt}` stands for what Orca asks by itself. */
  sourceControlAi?: { actions?: { conversationName?: { commandInputTemplate: string } } }
  /** Until when each account is used up, and what a limit stopped before these times is left alone. */
  accountCooldowns?: Partial<Record<AccountMaker, Cooldowns>>
  accountFallbackCooldowns?: object
  automaticAccountSwitchFloors?: object
  /** Those that nothing goes over to by itself. */
  pausedAccounts?: Partial<Record<AccountMaker, readonly string[]>>
  claudeManagedAccounts: readonly KeptAccount[]
  codexManagedAccounts: readonly KeptAccount[]
  providerAccountOrder?: Partial<Record<AccountMaker, readonly string[]>>
}
export interface SettingsStore {
  getSettings(): Settings
  updateSettings(change: Partial<Settings>, options?: { notifyListeners?: boolean }): unknown
  onSettingsChanged(listener: () => void): () => void
  /** A change is saved within a second otherwise. */
  flushPendingOrThrowAsync(): Promise<void>
  flushFinalOrThrowAsync(): Promise<void>
  freezeWritesAsync(): Promise<void>
}
export declare function createProfileStateStoreForStartup(options: {
  dataFile: string
  databaseFile: string
  profileId: string
  runtime: 'orcad'
  storageAuthority: 'runtime'
  leaveUsageSharingUnset: true
}): Promise<{ store: SettingsStore }>

export interface LimitsReader {
  /** Limits are read on a timer only while someone looks. Says how to stop looking. */
  addUsageViewer(): () => void
  setProviderUsagePolicyResolver(policy: (maker: string) => 'enabled' | 'disabled'): void
  onUsageRevision(listener: () => void): () => void
  cachedAccountUsage(maker: AccountMaker, forSwitch: true): ReadLimits
  bindClaudeRateLimits(folder: string, accountId: string | null): unknown
  refreshIfStale(): Promise<unknown>
  refresh(makers?: readonly AccountMaker[]): Promise<unknown>
  fetchInactiveClaudeAccountsOnOpen(preview?: boolean, force?: boolean): Promise<void>
  fetchInactiveCodexAccountsOnOpen(force?: boolean): Promise<void>
}
interface MakerAccounts {
  addAccount(target: { runtime: 'host' }): Promise<unknown>
  reauthenticateAccount(accountId: string): Promise<unknown>
  removeAccount(accountId: string): Promise<unknown>
  /** Null stands for the account Orca calls the system's. */
  selectAccount(accountId: string): Promise<unknown>
}
/** One begun in a folder of its own, which only becomes the account's once it is finished. */
type ClaudeSignIn = { accountId: string; configDir: string; runtime?: 'host' }
type AccountServices = { claudeAccounts: MakerAccounts; codexAccounts: MakerAccounts; rateLimits: LimitsReader }
type CodexLaunch = { readonly codex: unique symbol }
export declare function createOrcadAccountServices(options: {
  store: SettingsStore
  setClaudeStatusLineListener(listener: unknown): void
  registerCleanup(cleanup: () => void): void
  /** For an Orca elsewhere that lends this one its account. */
  clientCodexHomes: { selectLaunchHome(): null; readLaunchHome(): null }
  isWslHost(): false
}): {
  runtimeDeps: { prepareCodexStructuredLaunch: CodexLaunch; resolveCodexStructuredLaunchHome: CodexLaunch }
  attachToRuntime(runtime: {
    setAccountServices(services: AccountServices): void
    setCommitMessageAgentEnvironmentResolvers(): void
    getAutomaticSwitchRuntime(): { adapters: SwitchAdapters }
  }): void
}
export declare class RuntimeAccountController {
  setServices(services: AccountServices): void
  hostAccountSelection(maker: AccountMaker): MakerAccounts
  beginClaudeSignIn(to: { accountId: string } | { runtime: 'host' }): Promise<ClaudeSignIn>
  /** Rejects where it is an account that is there already, or somebody else than the one that was to sign in again. */
  finishClaudeSignIn(begun: ClaudeSignIn): Promise<unknown>
  /** Leaves an account alone that is there. */
  cancelClaudeSignIn(begun: ClaudeSignIn): Promise<void>
  usageRateLimits(): LimitsReader
  getSnapshot(): Promise<Record<AccountMaker, AccountsOf>>
  renameAccount(maker: AccountMaker, accountId: string, name: string | null): Promise<unknown>
}
export declare class StructuredAgentAccountHomes {
  constructor(host: {
    getAccounts(): RuntimeAccountController
    getCodexLaunchPreparer(): CodexLaunch
    getCodexLaunchHomeReader(): CodexLaunch
    requireStore(): SettingsStore
    launchEnv(agent: string): Record<string, string>
    resolveWorktreePath(workspace: string): Promise<string>
  })
  resolve(agent: string, purpose: 'read' | 'launch', scope?: { launchDirectory?: string }): Promise<AccountHome>
  resolveForRecord(record: ConversationRecord, purpose?: 'read' | 'identity'): Promise<AccountHome | null>
  prepareForRecord(record: ConversationRecord, folder: string, ...more: never[]): Promise<unknown>
}

type SwitchAdapters = ReadonlyMap<string, { targetHold?(accountId: string, model: undefined, now: number): number | null | undefined }>
type Recovery = {
  hasRecoveredAfter(maker: AccountMaker, key: string, since: number, now: number): boolean
  activeCooldownKeys(maker: string, now: number): string[]
  options: { readonly recovery: unique symbol }
}
export declare function createHostAccountRecovery(
  settings: () => Settings,
  launchEnv: (agent: string) => Record<string, string>,
  accounts: RuntimeAccountController
): Recovery
export declare function createHostAutomaticSwitchAdapters(deps: {
  settings(): Settings
  isAgyHost(): false
  stateKey(maker: string, now: number, extra?: string): string
  hostAccountSelection(maker: AccountMaker): MakerAccounts
  usageRateLimits(): LimitsReader
  hasRecoveredAfter: Recovery['hasRecoveredAfter']
  structuredAgentLaunchEnv(agent: string): Record<string, string>
  launchHome(record: ConversationRecord): Promise<AccountHome | null>
  hostLaunchHome(agent: string): Promise<AccountHome | null>
  resolveWorkspacePath(workspace: string): Promise<string>
  requireStore(): SettingsStore
  /** Orca moves agents in its terminals too. */
  terminalRuntime: Readonly<Record<string, unknown>>
}): SwitchAdapters
type LimitWaiting = {
  isEnabled(): boolean
  isAccountSwitchingEnabled(): boolean
  subscribe(changed: () => void): () => void
  isWorkspaceAsleep(): boolean
  automaticSwitchAdapters: SwitchAdapters
}
export declare function usageLimitAccountSources(deps: {
  rateLimits(): LimitsReader
  settings(): Settings
  shellEnvironment(): Promise<NodeJS.ProcessEnv>
  shellEnvironmentRevision(): number
  claudeLaunchEnv(): Record<string, string>
}): { accountWitness(maker: string): string }
export declare function usageLimitAutoContinueSwitchDeps(
  settings: () => Settings,
  limits: () => LimitsReader,
  save: (change: Partial<Settings>) => void,
  recovery: Recovery['options']
): Pick<LimitWaiting, 'isEnabled'>
/** `observations` and `cooldowns` are what was read of the accounts and who was found used up. Without any `affectedChats` it is asked
 *  for work with any model, and with `recordsRenewed` one that was used up and has been read since to have room counts as any other. */
export declare function resolveNextHostAccount(input: {
  provider: AccountMaker
  settings: Settings
  observations: ReadLimits
  cooldowns: Cooldowns | undefined
  launchEnv: NodeJS.ProcessEnv
  activeAccount: { id: string | null; home: string }
  affectedChats: never[]
  skipHistoryCheck: true
  recordsRenewed: true
  now: number
}): Promise<{ candidate: { id: string } } | { reason: string }>
export declare function accountsAfterInOrder<T extends { id: string }>(ordered: readonly T[], currentId: string | null): T[]
export declare function isCompleteProviderAccountOrder(accounts: readonly { id: string }[], ids: readonly string[]): boolean
export declare function normalizeProviderAccountOrder<T extends { id: string }>(accounts: readonly T[], ids: readonly string[] | undefined): readonly T[]
/** Null while none is chosen. */
export declare function hostSelectionId(maker: AccountMaker, settings: Settings): string | null
type CooldownPayer = { kind: string }
export declare function hostCooldownPayer(maker: AccountMaker, accountId: string): CooldownPayer | undefined
/** Undefined where there was nothing of theirs. */
export declare function prunePayerCooldowns(maker: AccountMaker, cooldowns: Cooldowns | undefined, of: readonly (CooldownPayer | undefined)[]): Cooldowns | undefined
export declare function privateClaudeEnv(env: NodeJS.ProcessEnv): Record<string, unknown>
export declare function codexEnvironmentOverridesLogin(env: NodeJS.ProcessEnv): boolean
/** It starts none for `cmd.exe`, which has no profile. */
export declare function configureWindowsShellPathHydration(shell: string): void
/** Runs a shell with its profile and reads what PATH is then, for ten seconds at most. */
export declare function hydrateShellPath(options: { shellOverride?: string }): Promise<{ ok: boolean; segments: string[]; failureReason: string }>
/** Puts those first in this process's own PATH. */
export declare function mergePathSegments(segments: string[]): string[]
export declare function selectWindowsShell(wanted: { shell: string; implementation: 'auto' }): { shell: string; fallback: string | null }

type GitTarget = { cwd: string; wslDistro: string | null }
export declare function rewindCheckpointStorage(database: JournalDatabase): {
  read(operation: { kind: 'lookup'; sessionId: string; itemId: string }): Promise<(GitTarget & { checkpointRef: string }) | null>
}
export declare function checkpointScopeRefPrefix(sessionId: string): string
export declare function captureGitCheckpoint(target: GitTarget, ref: string): Promise<{ commitOid: string }>
export declare function listPopulatedSubmodules(target: GitTarget): Promise<string[]>
export declare function runCheckpointGit(target: GitTarget, args: readonly string[]): Promise<{ stdout: string }>
/** What deleting asks of Orca's runtime. */
export declare function deleteOrcaChat(runtime: Readonly<Record<string, unknown>>, sessionId: string): Promise<{ outcome: 'deleted' } | { outcome: 'refused'; reason: string }>

/** Throws an error whose `code` is `orcad_instance_lock_held` while another process holds the folder. */
export declare function acquireOrcadInstanceLock(
  folder: string,
  hooks: { version(): string; enforcePrivateDataRoot: boolean; onExclusivityLost(): void }
): { release(): void }
/** Does nothing off Windows, and says so with false. */
export declare function assignHostProcessToKillOnCloseJobWithNative(loadNative: () => null): boolean
type ProgramsOfAProcess = { readonly members: readonly { pid: number; born: number }[] }
/** Null off Windows, and where it cannot be told. */
export declare function snapshotWindowsProcessTree(pid: number): Promise<ProgramsOfAProcess | null>
/** Ends each that is still the same one. */
export declare function terminateWindowsProcessTreeMembers(programs: ProgramsOfAProcess): boolean

type AppEnvironment = {
  getPath(name: string): string
  getAppPath(): string
  getVersion(): string
  isPackaged(): boolean
}
export declare function createNodeServiceEnvironment(host: AppEnvironment): {
  environment: AppEnvironment
  runQuitHandlers(): void
}
export declare function setAppEnvironment(environment: AppEnvironment): void
