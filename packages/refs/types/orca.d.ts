// What Daoris relies on in ../src/orca.ts, written by hand so a type check never reads refs/.
// Only the parts we touch are named; Orca's own declarations say the rest.
import type { Stats } from 'node:fs'
import type { FileHandle } from 'node:fs/promises'

/** What an agent may do without asking. An agent offers some of these. */
export type PermissionMode = 'ask' | 'accept-edits' | 'auto' | 'full-access'

export type Refusal = { code: string; message: string; details?: { reason?: string } }
export type Answer<T> = { ok: true; value: T } | { ok: false; refusal: Refusal }

export type AccountHome = { variable: string; path: string } | { kind: string }
export type Location = {
  executionHostId: string
  wslDistro: string | null
  workspaceId: string
  workspaceKind: 'git-worktree' | 'folder'
}
/** A picture is named by its path on this computer. Words from a phone say who wrote them there. */
export type SendBody = { kind: 'message'; role: 'user'; blocks: readonly { type: string; text?: string; path?: string }[]; origin?: string; asker?: PhoneAsker; /** Another agent's words. */ from?: object }

/** `intent` is missing from what neither allows nor refuses the one thing asked, such as stopping the turn. */
export type PromptOption = {
  id: string
  label: string
  description?: string
  /** Something to look at before choosing it, such as a sketch or a few lines of code, as it is. */
  preview?: string
  intent?: 'allow_once' | 'allow_always' | 'reject_once' | 'reject_always'
}
type Prompt = { options: readonly PromptOption[]; resolution: { state: string; selectedOptionId?: string | null; answers?: readonly { questionId: string; optionIds: readonly string[]; other?: string }[]; feedback?: string; resolvedAt?: number | null; /** The `callerKey` it was answered with. */ resolvedBy?: string } }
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
  /** A plan that is to be read before it is begun with, or a page that the person is to open themselves. */
  subject?: { kind: 'plan'; text: string } | { kind: 'url'; url: string }
} & Prompt
export type Choice = { id: string; question: string; /** What it is about, in a word or two. */ header?: string; multiSelect?: boolean; options: readonly PromptOption[]; freeTextQuestionId?: string }
/** Several come together in `questions`; one alone may come as the row itself. */
export type Question = { kind: 'question'; question: string; questions?: readonly Choice[]; freeTextQuestionId?: string } & Prompt
/** `steered` is one that was ended only to take the words that came next. `userItemId` is what opened it, and its own row where
 *  the agent went to work without having been told anything. */
export type TurnState = { /** By which it is stopped, and no other. */ turnId?: string; state: 'running' | 'completed' | 'interrupted' | 'unverifiable'; outcome?: string; steered?: true; userItemId?: string; startedAt?: number; completedAt?: number; contextUsage?: Filling }
/** How much of what a model can hold at once is taken, as its maker last said. A maker says one of these, or nothing. */
export type Filling = {
  window?: { tokens: number }
  used?:
    | { kind: 'report'; model: string; usedTokens: number; windowTokens: number; autoCompactAtTokens?: number; categories: { id?: string; name: string; tokens: number; deferred?: true }[] }
    | { kind: 'estimate'; usage: { inputTokens: number; cacheCreationInputTokens: number; cacheReadInputTokens: number } }
    | { kind: 'percentage'; percentage: number }
    | { kind: 'unknown' }
}
/** Has something in Orca run that sleeps otherwise, such as `telegram`, or stop. */
export declare function wake(name: string, on: boolean, why?: string): void
/** Takes away what that kept, its keys too. It has to sleep. */
export declare function forgetKept(name: string): Promise<void>
/** Told of what somebody is at with something that was woken: `on` is what the person calls it, and `session` the conversation it comes out of. */
export type Use = { name: string; on: string; session: string | undefined }
export declare function onUse(hear: (use: Use) => void): void
/** What an agent wants done with a page of the web, by Orca's name for it, and what came of that. */
export type PageAsked = { method: string; given: unknown[]; session?: string; signal?: { at: number; nested: boolean }; id?: string }
export type PageAnswer = { got: unknown } | { wrong: { code: string; message: string; data?: unknown } }
/** Has all that go to whoever shows the pages. Before `startBackendCore`. */
export declare function handPagesOn(pages: { enable(): void; run(asked: PageAsked, signal: AbortSignal): Promise<PageAnswer>; forget(): Promise<void> }): void
/** `chats` are the applications in one of which a companion has to be spoken to for that. Without them it is told to everybody. */
export declare function setTelling(tells: () => readonly { text: string; chats?: readonly string[] | undefined }[]): void
/** Who wrote to a bot from a phone, and where: `owner` is the person themself. `app` and `via` are there where an application or a bot of theirs did. */
export type PhoneAsker = { source: string; userId: string; name?: string; role: 'owner' | 'member'; place: { kind: string; id: string }; app?: true; via?: object }
/** The words alone, as the one who wrote them reads them. */
export declare function wordsByPhone(body: { role: string; blocks: readonly { type: string; text?: string }[]; origin?: string; asker?: PhoneAsker }): string
/** With their own hands: neither an application nor another bot of theirs. */
export declare function isThePersons(body: { asker: PhoneAsker }): boolean
/** Whose word it is where somebody else wrote it there, as a line on a bot's page is marked with it. Nothing for all other words. */
export declare function whoElse(message: object): string | undefined
/** By what words from there are marked with, such as `telegram`. */
export declare function botConnectedChatApps(bot: Bot): string[]
export declare function aroundAsked(question: Pick<NonNullable<BotItem['question']>, 'text' | 'decisions'>): string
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
/** A time that is kept, as a row of a conversation has it. */
type Kept = { id: string; name: string; enabled?: boolean; nextRunAt?: number | null; once?: { by?: number } }
/** Whom a bot proposes, and `offerId` for whoever is made from that. */
export type Offer = { botId: string; offerId: string; proposal: { name: string; purpose: string; watches?: string; does?: string; reports?: string; automations?: readonly string[]; templateId?: string; agent?: string; launch?: Bot['launch'] } }
/** How something stands that a bot has under way. */
export type ItemStatus = 'planned' | 'working' | 'waiting' | 'needs_you' | 'done' | 'canceled'
/** One row of a conversation. Kinds we do not name still arrive. */
export type ItemBody =
  /** What came of a command that Claude left running stands in a block that names the call it was begun with. */
  | { kind: 'message'; role: string; blocks: readonly { type: string; text?: string; path?: string; parentToolUseId?: string; state?: ChildWork['state']; settledAt?: number }[]; completedAt?: number
      /** The words are a command to the conversation itself, such as `compact`. With `idle` Orca gave it, while nobody was there. */
      command?: { name: string; instructions?: string; idle?: true }
      /** Each of these is there where the words were not written in a window: Orca's, those of a time that was kept, or another agent's. With `connector` they
       *  came from a phone, with who wrote them, and stand among more that is only for the agent. */
      origin?: string; asker?: PhoneAsker; automationRun?: { runId?: string; automation: { name: string } }; from?: { senders?: readonly { name: string | null }[] }; memorySource?: string }
  | { kind: 'tool-call'; name: string; callId?: string; input: unknown; state: 'running' | 'completed' | 'failed'; endedAs?: string; output?: Payload; editPatch?: unknown }
  | Approval
  | Question
  | ({ kind: 'turn' } & TurnState)
  /** With several files `path` only says how many, and they are in `paths`. Codex names each by the whole of its path, in the patch too. */
  | { kind: 'diff'; path: string; paths?: readonly string[]; patch: Payload }
  | { kind: 'status'; text: string; failure?: { kind: string; /** Its maker could not be reached and is asked again, for the so-manieth time. */ retry?: { attempt?: number; maxRetries?: number } }; providerFrame?: { provider: string; kind: string; payload: Payload }; /** The words are Orca's own of a change to another maker or model. */ harnessSwitch?: { fromAgent?: string; toAgent?: string }
      /** What the words are about, where they are Orca's own of a bot. */
      presentation?: string; /** One bot asked another, or handed something on to them. Without `messageId` it was not sent. */ botRequest?: { toBotId: string; toBotName: string; subject: string; purpose: 'question' | 'handoff'; messageId?: string }
      /** Somebody new that a bot proposes. The second is there in place of the first where it says whose agent that is to be. */
      botCreateOffer?: Offer; botCreateOfferWithAgent?: Offer
      /** What came of a time that was kept, in the conversation a bot and the person always have. `sessionId` is where it was done. */
      automationResult?: { automationId: string; automationName: string; outcome: 'finished' | 'couldNotFinish'; result: string; sessionId?: string }
      /** The turn ended there because Orca was closed, or went down. */
      orcaStop?: { cause: string }
      tidyUp?: { changes: number }
      /** What a bot has put on its own page meanwhile, and taken from it, line by line. */
      botMemoryUpdated?: { added: string[]; removed: string[]; topics: unknown[]; otherChanges: number }
      botContext?: { changed: readonly ('soul' | 'memory')[] }
      /** The conversation was put in short, and with `idle` by Orca itself while nobody was there. */
      compaction?: { tokensBefore?: number; tokensAfter?: number; idle?: true } }
  /** A bot was given a time to come back at, or it was changed or taken away. */
  | { kind: 'automation-saved'; change: 'created' | 'updated'; automation: Kept }
  /** Something it waited for came about or did not, and that is over. */
  | { kind: 'wait-ended'; automation: Kept; ending: { kind: 'event' | 'deadline' | 'expired'; at: number } }
  | { kind: 'automation-run-not-started'; run: { automation: Kept }; error: string; at: number }
  /** A bot gave itself a tool. */
  | { kind: 'tool-added'; botId: string; tool: { name: string; detail: string }; addedAt: number }
  /** What a bot did with something it has under way. */
  | { kind: 'bot-item-note'; by: 'bot' | 'owner' | 'other-chat' | 'other-agent' | { chatId: string }; entries: readonly { uid: string; title: string; event: 'made' | 'status' | 'edited' | 'commented' | 'linked'; status: ItemStatus; to?: ItemStatus; note?: string; text?: string; question?: { text: string } }[] }
  /** Somebody was sent off to work. */
  | { kind: 'agent-start'; dispatchId: string; worker: { name: string | null }; task: string; followUp?: { of: string; reopened: boolean } }
  | { kind: 'agent-handoff'; launchId: string; agent: { name: string | null }; task: string }
/** Rows of one turn share its id. They stand in the order of `sequence`, and those of one write in that of `sequenceIndex`. A row
 *  with an `agentId` is that helper's own. */
export type Item = { itemId: string; revision: number; body: ItemBody; sequence: number; sequenceIndex?: number; observedAt: number; turnScope?: { kind?: string; turnItemId?: string }; agentId?: string; providerParentRef?: string }
/** What became of one thing sent. */
export type Submission = { clientMessageId: string; /** What its maker's program calls it, once it has it. */ providerItemId?: string; dispatchState: string; reason: string | null; rejection?: { kind: string }; submittedAt: number; resolvedAt: number | null }
/** What an agent can be told by its name: a command of its own, or a skill. */
export type SlashCommand = { name: string; kind: 'command' | 'skill'; description?: string; displayName?: string; argumentHint?: string; builtin?: true; /** Its maker tells two of one name apart by it. */ path?: string; unavailableReason?: string }
export type Journal = { items: readonly Item[]; submissions: readonly Submission[] }
/** What is new, and what is gone since the last. */
type Rows = Journal & { removedItemIds: readonly string[] }
export type HistoryPage = Rows & { epoch: string; hasOlder: boolean }
/** Something sent that waits for the turn before it to end. A `returned` one waits for a person, and so does all that waits when an agent was
 *  stopped or its turn failed. */
export type Queued = { messageId: string; body: SendBody; state: 'waiting' | 'returned'; paused?: true; queuePaused?: boolean }
/** Each whole, and missing where it is as it was. */
type Queue = { queuedMessages?: readonly Queued[] | null; backgroundTasks?: Beside | null; /** What the person may well say next, from an agent that offers it. */ promptSuggestion?: { id: string; text: string } | null }
export type ConversationEvent =
  | ({ type: 'snapshot' | 'reset'; sessionId: string; page: HistoryPage } & Queue)
  | ({ type: 'batch'; sessionId: string; batch: Rows; contextUsage?: Filling | null } & Queue)
  | { type: 'end' }
  /** Ours: Orca could not tell it. */
  | { type: 'failed'; message: string }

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
/** How a conversation stands, for a list of them. */
export type ConversationStatus = {
  sessionId: string
  agent: string
  /** `folder:` with the id of a bot's or a room's own folder, or the id of the workspace of a project. */
  workspaceId: string
  /** Null until anything was said. `attention` waits for the person. */
  status: 'working' | 'attention' | 'idle' | null
  usageLimitContinue?: LimitWait
  latestPrompt: string
  lastAssistantMessage?: string
  toolName?: string
  toolInput?: string
  turnOutcome?: string
  model?: string
  effort?: string
  permissionMode?: string
  conversationName?: string
  /** `user` once the person gave it that name. */
  conversationNameSource?: 'user'
  /** What the person is waited for, while `status` is `attention`. */
  awaitsApproval?: { itemId?: string; title?: string }
  awaitsBlockingQuestion?: { text: string }
  children?: readonly ChildWork[]
  updatedAt: number
  statusStartedAt?: number
}
export type StatusEvent =
  | { type: 'snapshot'; sessions: readonly ConversationStatus[]; conversationNames?: readonly { sessionId: string; conversationName: string | null }[] }
  | { type: 'status'; session: ConversationStatus }
  | { type: 'removed'; sessionIds: readonly string[] }
  | { type: 'end' }
  | { type: 'failed'; message: string }

/** `effortsKnown` is false where the maker does not say how hard this one can be made to think. */
export type Model = { id: string; label: string; description?: string; isDefault: boolean; /** Answers sooner and takes more of the limits, where the person wants that. */ supportsFastMode?: boolean; /** Paces of its maker's own, beside the usual one. */ serviceTiers?: readonly { value: string; label: string; description?: string }[]; efforts?: readonly { value: string; label: string; description?: string }[]; effortsKnown?: false; defaultEffort?: string }
/** What a conversation runs on from its next turn. */
export type SessionOptions = {
  contextUsage?: { current: Filling }
  /** What can be done to the conversation itself. */
  conversationCommands?: readonly ('clear' | 'compact')[]
  forkSupport?: 'unknown' | 'supported' | 'unsupported'
  /** Whether it can go back to before something that was said, and with `portable` also to before its maker's agent took over from another one. */
  rewind?: { supported: true; portable?: true } | { supported: false; reason: string }
  /** `interactionMode` is there where its agent can be had to plan first and do nothing yet. */
  current: { model?: string; fallbackModel?: string; effort?: string; permissionMode?: string; fastMode?: boolean; serviceTier?: string; interactionMode?: 'default' | 'plan' }
}

/** Where Orca keeps conversations and the points before their turns. */
export type JournalDatabase = { readonly journal: unique symbol }
/** What a conversation was told to run on. Orca fills in what nobody chose with what it ran on. */
export type SessionRecord = {
  sessionId: string
  provider: string
  location: Location
  accountHome: AccountHome
  options?: Readonly<Record<string, string>>
  /** What its maker's program calls the conversation, the last one last, and what those of the makers before called it. */
  providerHandleChain: readonly { handle: { agent: string; nativeId: string } }[]
  pastConversations?: readonly { provider: string; nativeId: string }[]
  /** In milliseconds since 1970. */
  createdAt: number
  updatedAt: number
  /** What changes it has to name this one. */
  lease: { runtimeFence: number }
  /** The last time it went back. */
  rewind?: Rewind
}
/** How far going back came. The files go back after the conversation, and `filesRestored` is false where that did not come about. The point they were to go back
 *  to stays then. With `filesPartlyRestored` some of them may have, and what was there before is in that folder. */
export type Rewind = {
  operationId: string
  itemId: string
  providerItemId?: string
  phase: 'prepared' | 'provider-succeeded' | 'completed' | 'refused'
  restoreFiles?: boolean
  filesRestored?: boolean
  filesRollbackIncomplete?: boolean
  filesPartlyRestored?: { folder: string; backupDir: string }
}
export declare function agentSessionInstructionsContext(record: SessionRecord): string
export interface ConversationHost {
  readonly deps: {
    journalDatabase: JournalDatabase
    agents: { capabilities(agent: string): { imagePrompts: boolean } | undefined }
    store: {
      getConversation(sessionId: string): (SavedConversation & { provider: string; location: Location; currentFence: number }) | null
      getRecord(sessionId: string): SessionRecord | null
      updateRecord(sessionId: string, change: { kind: 'rewind'; fence: number; rewind: Rewind }): Promise<unknown>
      listConversations(): SavedConversation[]
      isSessionTabVisible(sessionId: string): boolean
      /** The words of a set time that wait in a conversation for the turn before them. Without `runId` it is one of `reuseSendIds`. */
      cardsQueuedByAutomation(of: { automationId: string; reuseSendIds: readonly string[] }): Promise<{ sessionId: string; messageId: string; runId?: string }[]>
    }
    /** The points before the turns, once the host is there. */
    rewindCheckpoints: {
      /** Puts the files back alone. What it replaces is kept until all of it is done, and is put back where it is not. */
      restoreForRewind(sessionId: string, itemId: string, operationId: string): Promise<{ ok: true } | { ok: false; reason: string; partlyRestored?: { folder: string; backupDir: string } }>
      /** Takes away the points of what is gone from the conversation. */
      pruneAfterRewind(sessionId: string, itemIds: readonly string[]): Promise<void>
    }
  }
  readonly clientDelivery: {
    /** Tells whoever follows how conversations stood when they were last open. One that is open is passed over. */
    publishSavedStatusGroup(visit: (publish: (one: SavedConversation) => void) => void): void
    /** `removed` is said of one that was deleted, and of one whose tab was closed. */
    subscribeStatus(whoever: { id: string; emit(event: StatusEvent): void }): () => void
  }
  /** It is open: its agent is there, or is on its way out. */
  hasSession(sessionId: string): boolean
  /** Opens it, and no agent for it. What was cut off in it is settled with that. */
  conversation(sessionId: string): Promise<unknown>
  /** How it stands, as whoever follows was last told. */
  readStatusSummary(sessionId: string): ConversationStatus | null | undefined
  checkRewindCheckpoint(sessionId: string, itemId: string): Promise<{ canRestoreFiles: true } | { canRestoreFiles: false; reason: string }>
  /** Not `ok` when the caller's place in the conversation is gone; the page is the newest either way. */
  history(request: { sessionId: string; direction: 'tail'; limit?: number }): Promise<{ ok: boolean; page: HistoryPage }>
}
type SavedConversation = { sessionId: string }
/** The one that is open. */
export declare function getStructuredAgentSessionHost(): ConversationHost | null
export declare function automationRunOperationId(run: Pick<AutomationRun, 'id' | 'createdAt'>, purpose: 'reuse-send'): string
/** Gives back those that were still waiting, and are not any more. */
export declare function withdrawUnsettledQueuedMessages(host: ConversationHost, sessionId: string, which: { matches(card: { messageId: string }): boolean }): Promise<{ messageId: string }[]>

/** `given` is called once the agent has it, with whether Orca wrote down that it has what `instructionsKey` stands for. */
type Ahead = { text: string; instructionsKey?: string; given(receipt: { instructionsRecorded: boolean }): void }
/** What the session host is given by Orca's runtime, as far as Daoris adds to it. */
export type HostNeeds = {
  /** Read once. Without it Orca starts a shell of the person's to learn what that sets. */
  resolveEnvironment?(): Promise<NodeJS.ProcessEnv>
  /** Laid over that environment for one maker's agents. */
  resolveAgentLaunchEnv(agent: string): Record<string, string>
  /** What tools of somebody else's an agent has, asked as it is started. */
  resolveSessionToolServers?(record: SessionRecord, ...about: readonly never[]): Promise<ToolServers>
  /** Whether those have changed since, by conversation. */
  launchTools?: Record<'changed' | 'outdated' | 'hostChanges', (sessionId: string) => unknown>
  turnContext: Record<'plan' | 'launchUpdate', (sessionId: string, message: SendBody, held?: string | null, ...about: readonly never[]) => Promise<Ahead | null>> & {
    /** What goes with one message of the person's, whatever the turn. */
    mentions?(sessionId: string, message: SendBody): Promise<string | null>
    /** How often its maker has made a summary of the conversation: what was told before that may be in it no more. */
    compactionGeneration?(sessionId: string): number
  }
}
export type ToolServers = { readonly tools: unique symbol }
/** By which project the companion in a conversation has the tools there are for everybody. Where that is none it goes by their home. */
export declare function setProjectOf(how: (sessionId: string) => string | undefined): void
/** Which folder an agent may look in as in its own, beside that one. */
export declare function setFolderAtHand(how: (sessionId: string) => string | undefined): void
/** Whatever is asked of those tools meanwhile is for this conversation. */
export declare function inTalk<T>(sessionId: string | undefined, act: () => T): T
/** With `server` beside them, for an agent of that maker. */
export declare function withToolServer(theirs: ToolServers | undefined, server?: { name: string; url: string; token: string }, agent?: string): ToolServers
export declare function setHostNeeds(more: (theirs: HostNeeds) => HostNeeds): void

/** Orca's runtime, as far as Daoris takes it by name. The rest is asked through its dispatcher. */
export interface OrcaRuntime {
  readonly parts: {
    readonly host: { readonly accounts: RuntimeAccountController }
    readonly chatHost: { readonly structuredAccountHomes: AccountHomes }
    readonly bots: { readonly bots: { list(): Bot[]; /** Every change of the page goes through it, or the end of a turn would put back what went. */ readonly memory: { change(botId: string, folder: string, by: MemoryAuthor, make: (page: string) => MemoryChange): Promise<MemoryChange> } } }
    readonly usageLimits: { getAutomaticSwitchRuntime(): { adapters: SwitchAdapters } }
  }
  /** Installs the session host, or joins the one there is. */
  ensureStructuredAgentSessionHost(): Promise<void>
}
type SecretKeeping = (userDataPath: string) => Promise<void>
/** Starts all of it, and settles once it can be asked. */
export declare function startBackendCore(host: {
  userDataPath: string
  supervised: boolean
  initializeHomeWorkspace: boolean
  desktopProfile: boolean
  options: { bind: string; port: number; noPairing: boolean }
  prepareCliLauncher(): Promise<void>
  prepareSecrets: SecretKeeping
  /** Called once the settings are read, before anything goes by them. */
  prepareFirstRunEducation(store: SettingsStore): Promise<void> | void
  runQuitHandlers(): void
  exposeRuntime(runtime: OrcaRuntime, store: SettingsStore): void
}): Promise<{ stop(): Promise<void> }>
export declare function installOrcadHostAdapters(): void
export declare const prepareOrcadSecretStoreAndMigrate: SecretKeeping

type RpcConfig = { readonly config: unique symbol }
type AskedAs = { readonly as: unique symbol }
type Asked = { id: string; authToken: string; orchestrationContractVersion: number; method: string; params: unknown }
type Told = { ok: true; result: any } | { ok: false; error: { message: string } }
export declare const DEFAULT_RPC_DISPATCH_CONFIG: RpcConfig
export declare const ORCHESTRATION_CONTRACT_VERSION: number
export declare function desktopRuntimeDispatchOptions(connectionId: string, signal: AbortSignal, method: string): AskedAs
export declare class RpcDispatcher {
  constructor(options: { runtime: OrcaRuntime } & RpcConfig)
  dispatch(request: Asked, as: AskedAs & { windowKey: string }): Promise<Told>
  dispatchStreamingObjects(request: Asked, tell: (answer: Told) => void, as: AskedAs & { windowKey: string }): Promise<void>
}
/** Puts the `orca` command into the data folder, from beside the running script. Every agent finds it there first. */
export declare function prepareOrcadCliLauncher(): Promise<void>
export declare function getOrcadCliLauncherPath(): string | null

/** The kernel, as Orca asks it. See ../src/arranging.ts. */
type Passing = { kind: 'post' | 'answer' | 'mail' | 'work' | 'words'; place: string; from: string; text: string; named: boolean; among: readonly string[]; there?: readonly string[] }
export declare function setArranging(how: {
  choose(said: Passing, usual: readonly string[]): readonly string[]
  tell(said: Passing, to: readonly string[]): void
  begin(turn: { session: string; from: string }): Promise<void>
}): void
/** Whatever is sent to a room meanwhile is for these, whoever its words name. */
export declare function sendTo<T>(whom: { to: readonly string[]; picked?: readonly string[] | undefined }, send: () => T): T
/** The makers whose agents a helper can be. */
export declare function setHelpers(makers: () => readonly string[]): void

/** What Orca calls a bot, as it keeps one. */
export type Bot = {
  id: string
  name: string
  /** The maker whose agent it runs on. */
  agent: string
  launch?: { model?: string; options?: { effort?: string } }
  permissionMode?: string
  paused?: boolean
  /** A picture as `data:`, a path, or the name of one of Orca's own. */
  avatar?: string
  /** Its home, under where all of them have theirs, and the workspace that is. */
  folder: string
  folderWorkspaceId: string
  /** The conversation the person and it have, once there is one. */
  chatSessionId?: string | null
  tidyUp?: Partial<TidyUp>
  lookAround?: LookAround
  /** Whether it has the tools there are for everybody. */
  hostMcpServers?: boolean
  /** The projects, by id, whose skills it has. */
  skillProjects?: string[]
  /** Which of what it does is told of outside the window. */
  notifications?: { needsPermission: boolean; taskComplete: boolean; couldNotFinish: boolean }
  /** The others that were made from what it proposed, by the card. */
  acceptedOffers?: { offerId: string; botId: string }[]
  /** Where it can be spoken to from a phone. Each has the person once they have shown there that it is them. */
  telegramBots?: { telegramBotId: string; botUsername: string; ownerTelegramUserId?: string; ownerName?: string; ownerUsername?: string }[]
  larkApps?: { appId: string; region: LarkRegion; botName?: string; tenantName?: string; ownerOpenId?: string; ownerName?: string }[]
  /** Who else can speak to it there. `workspaceId` is the one of those it is in, and a `group` is everybody in it. */
  members?: PhoneGuest[]
}
/** Feishu, or Lark outside of China. */
export type LarkRegion = 'feishu' | 'lark'
export type PhoneGuest = { id: string; name: string; source?: string; workspaceId?: string; kind?: 'app' | 'role' | 'group' }
/** How one of them stands. Until the person has shown who they are nobody is answered there. */
export type TelegramStands = { telegramBotId: string; botId: string; botUsername: string; botName?: string; ownerTelegramUserId?: string; ownerName?: string; ownerUsername?: string; canReadAllGroupMessages?: boolean; canJoinGroups?: boolean; hasTopicsEnabled?: boolean; pollState: 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'conflict' | 'auth_error' | 'failed' }
export type LarkStands = { appId: string; botId: string; region: LarkRegion; botName?: string; botOpenId?: string; tenantName?: string; ownerOpenId?: string; ownerName?: string; groupMsgStatus?: 'active' | 'pending_admin' | 'missing' | 'unknown'; appEnabled?: boolean; canSendReplies?: boolean; overQuota?: boolean; wsState: 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'failed'; wsFailureReason?: 'auth_error' | 'config_error' | 'other'; wsFailureDetail?: string; pairingCode?: string; lastInboundMessageAt?: number }
/** What the two answer with. */
export type PhoneAnswer<T> = { ok: true; value: T } | { ok: false; error: string; detail?: string }
/** Whether a bot looks around by itself a few times a day for what waits for the person, and for what. */
export type LookAround = { on: boolean; every: 'every-4h' | 'every-2h' | 'twice-daily' | 'mornings'; weekdaysOnly: boolean; focus: string }
/** Whether a bot goes over its day at night, each night or each week, and from what hour on, such as `03:00`. */
export type TidyUp = { on: boolean; every: 'night' | 'week'; at: string }
export declare function botHomeFolder(bot: Pick<Bot, 'folder'>): string
/** Which of what is theirs to go by a file is, by its path from their home. Nothing for what they made. */
export declare function ownFile(path: string): 'nature' | 'memory' | 'skills' | 'rules' | undefined
export declare function isStarterSoul(soul: string): boolean
/** `source` is whose word it was, where Orca saw that it was not the person's. */
export declare function parseBotMemoryFacts(text: string): { line: number; text: string; date: string | null; source: string | null }[]
/** Which facts come and which go from one page to the other. */
export declare function botMemoryChange(before: string, after: string): MemoryChange
/** Who changed what is remembered, and in which conversation where that was the bot itself. That is empty where Orca cannot tell which one it was. `source` is who had
 *  a part in it beside the person, in any conversation that was at work just then. */
export type MemoryAuthor = { kind: 'chat' | 'kept' | 'owner' | 'bot' | 'undo'; sessionId?: string; source?: string | null }
export declare function setMemoryHears(hears: (botId: string, by: MemoryAuthor, change: MemoryChange) => void): void
/** Lines of the page that came, and those that went, each with the one it stood after. */
export type MemoryChange = { added: PageLine[]; removed: PageLine[] }
export type PageLine = { line: string; after: string | null }
/** Whose agent goes over a night, or over what was made of one, and with which model. */
export type Doer = { agent: string; model?: string | undefined; effort?: string | undefined }
/** How a night begins of whoever has their home in that folder. What is asked goes out by `next` with the answer to the one before, until there is none left, and then `keep` has
 *  what came of it hold, and says how much that is and whether another night is to follow for what is left. */
export declare function setNight(begins: (folder: string) => Promise<{ next(reply?: string): Promise<{ question: string; by?: Doer | undefined } | undefined>; keep(): Promise<{ made: number; hasMore: boolean }> }>): void
/** Those with somebody, the nights left out, also where nothing is said any more. */
export declare function talksOf(runtime: OrcaRuntime, bot: Pick<Bot, 'folderWorkspaceId'>): { sessionId: string; title: string | null }[]
/** How the last turn of each of these stands: another one after any that began, ended or was taken back, and none where there is no turn. */
export declare function edgeOf(...sessionIds: readonly string[]): string
/** In which of them they are at work, or were until then. */
export declare function atWork(runtime: OrcaRuntime, bot: Pick<Bot, 'folderWorkspaceId'>, since: number): string[]
/** What stands where others have when they come round, of something that is done once. */
export declare const EVENT_ONLY_SCHEDULE: { readonly rrule: string; readonly dtstart: number }
export type SaidLine = { id: string; at: number; by: 'person' | 'self' | { name: string }; text: string; to?: string; told?: string }
/** What the person and others said there since then, and what the bot answered once each turn came to its end by itself. `to` is what that was in answer to, and `told`
 *  whom it was said to where that was not the person. `there` are the rows of all that is there, counted or not, and `open` is since when the bot has been at it, where it still is. */
export type SaidSince = { lines: SaidLine[]; there: string[]; open?: number }
export declare function linesOf(runtime: OrcaRuntime, sessionId: string, since: number): Promise<SaidSince>
/** All of an answer in a room, out of the rows of its turn. */
export declare function wholeReply(rows: readonly Item[]): string | undefined
/** Whether the person said these words here themselves, and they are neither another agent's nor those of a time that was kept. */
export declare function isSaidHere(message: object): boolean
/** What became of something that was to be done once, in the conversation it was to be done in, and nothing where its words have not come there. */
export declare function cameOf(runtime: OrcaRuntime, sessionId: string, automationId: string, since: number): Promise<'done' | 'going' | 'failed' | undefined>
/** Whom these conversations sent off to work, each with the one it was: all who are still at it, all who began since then, and those of `also`. */
export declare function sentOff(runtime: OrcaRuntime, sessionIds: readonly string[], since: number, also: readonly string[]): Promise<{ worker: BotWorker; from: string | undefined }[]>
/** Whether that is a night, or a look around, and no conversation of theirs. */
export declare function isTheirRun(runtime: OrcaRuntime, sessionId: string): boolean
/** Null also for a member's of a room that is gone, or that they have left. */
export declare function botGroupRoomOfSession(runtime: OrcaRuntime, sessionId: string): { group: { id: string } } | null
export declare const WITH_FILES: string
export declare const IN_THEIR_WORDS: string
export declare const WITH_OTHERS: string
export declare const BY_ORCA: string

/** Something a bot has under way. While it needs the person `text` is all it asks, with each decision and its answers in words. */
export type BotItem = {
  uid: string
  /** By which the bot calls it. */
  number: number
  owner: { botId: string }
  title: string
  status: ItemStatus
  description?: string | null
  /** By what one can tell that it is done. */
  doneMeans?: string | null
  /** What it is waited for, or how it came to its end. */
  wait?: { text: string } | null
  closeNote?: string | null
  /** Until then it does not ask for the person. */
  snoozedUntil?: number | null
  /** The last that anybody but the person did about it. */
  othersLastEventId: string
  chat: { id: string }
  question: { eventId: string; text: string; decisions?: { question: string; replies: { label: string; detail?: string; recommended: boolean }[]; multi?: true }[] } | null
  /** Another one with every change. */
  version: number
  lastActivityAt: number
  closedAt?: number | null
}
/** Something that came about with it. `data` is what each kind has: `text` of a comment, `to` and `note` of how it stands since. */
export type BotItemEvent = { id: string; kind: string; actor: { kind: 'owner' | 'bot' | 'agent'; botId?: string }; data: { text?: string; to?: string; note?: string; title?: string; comment?: string }; at: number }
/** Somebody that a bot sent off to work, in a conversation of their own once that has begun. */
export type BotWorker = { dispatchId: string; title: string; agent: string; state: string; chatSessionId?: string | null; worktreeId?: string | null; pendingQuestion?: boolean; summary?: string | null; startedAt: number; settledAt: number | null }
/** Something that is done when its time comes: by a bot, or by an agent alone in a workspace. */
export type Automation = {
  id: string
  name: string
  prompt: string
  agentId: string
  /** `runsIn` is where: each time in a conversation of its own, or in the one named by `chat`, or else in the one a bot and the person always have. */
  bot?: { botId: string; runsIn: 'new' | 'chat'; chat?: { sessionId: string; title?: string }; /** `owner` is the person's phone. */ resultsTo: 'chat' | 'owner' | 'none' }
  workspaceId?: string | null
  /** Each time in a copy of its own, or in `workspaceId`, and there in the conversation from the time before where `reuseSession` is. */
  workspaceMode?: 'existing' | 'new_per_run'
  reuseSession?: boolean
  /** Cron, or a recurrence rule. It says nothing where `once` is there, or `on`. */
  rrule: string
  dtstart: number
  timezone?: string
  enabled: boolean
  nextRunAt?: number | null
  /** Done once and then gone: by that time, or when something comes about before. */
  once?: { by?: number }
  on?: readonly { source: string; event: string }[]
  missedRunGraceMinutes?: number
  createdAt: number
}
export type AutomationRun = {
  id: string
  automationId: string
  runNumber?: number
  title: string
  scheduledFor: number
  status: 'pending' | 'dispatching' | 'dispatched' | 'completed' | 'skipped_precheck' | 'skipped_missed' | 'skipped_unavailable' | 'skipped_needs_interactive_auth' | 'dispatch_failed'
  trigger: 'scheduled' | 'manual' | 'event'
  /** The conversation it was done in, once there is one. */
  chatSessionId: string | null
  outputSnapshot: { content: string } | null
  error: string | null
  startedAt: number | null
  dispatchedAt: number | null
  createdAt: number
}

/** A next step that a bot thought of as it looked around. `ask` is what the person would say to have it done. */
export type Suggestion = { id: string; title: string; why: string; ask: string; link?: string; createdAt: number }
/** What a night changed of what is remembered. `rowId` is what takes it back, and null where there is nothing to. */
export type Tidied = { at: number; rowId: string | null; learned: string[]; replaced: string[]; filed: { topic: string; count: number }[]; moved: number; merged: number; undone: boolean }
export type Skill = { name: string; description: string | null; folder: string }
/** Something from elsewhere that an agent can use: by its address, or by the command that starts it. */
export type OwnTool = { name: string; detail: string }
type SignInProblem = 'unsupported' | 'unreachable'
/** One that every agent can. It is on for all makers but those of `agentsOff`. A project that is neither `on` nor `off` goes by `later`. */
export type SharedTool = OwnTool & { id: string; signIn?: { state: 'signed-in' | 'signed-out' | 'lost'; problem?: SignInProblem }; keyMissing?: true; agentsOff: string[]; workspaces: { later: boolean; on: string[]; off: string[] } }
/** How signing in to one goes on. It is waited for with the `revision` that was told last. */
export type SignInAttempt = { flowId: string; revision: number } & ({ state: 'waiting'; authorizationUrl: string } | { state: 'finishing' | 'done' } | { state: 'failed'; code: string })


/** What is not committed in a folder under git, and where its branch stands with the one it was last sent to. */
export type GitStands = { entries: { path: string; status: string; area: 'staged' | 'unstaged' | 'untracked'; oldPath?: string }[]; branch?: string; head?: string; readError?: string; upstreamStatus?: { hasUpstream: boolean; ahead: number; behind: number } }
/** What is in a copy and nowhere else, and no part of the repository, such as a `.env`. `complete` is false where there was too much to look through. */
export type AtRisk = { count: number; samplePaths: string[]; complete: boolean }
/** What a branch has that the one at `baseRef` has not. */
export type Branched = { summary: { status: string; baseRef: string; baseOid?: string; headOid: string; mergeBase: string; commitsAhead: number; commitsBehind?: number }; entries: { path: string; status: string; oldPath?: string }[] }
/** A branch as it was put before others to be taken in, and what was checked of it. */
export type Review = { provider: string; number: number; title: string; url: string; state: 'open' | 'closed' | 'merged' | 'draft'; status: 'pending' | 'success' | 'failure' | 'neutral'; checksSummary?: { total: number; passed: number; failed: number; pending: number } }
/** What was taken away by itself of the copies that nobody needs any more. */
export type Cleanup = { runs: { startedAt: number; rows: { outcome: string; displayName?: string; repoId?: string }[] }[] }

/** One turn that somebody took in a room. Without `reply` it is still at it, and with null it ended without a word. */
export type RoomTurn = { operationId: string; botId: string; botName: string; agent: string; sessionId: string; error?: string; reply?: string | null; outcome?: string; durationMs?: number; endedAt?: number; answer?: string; continuedBy?: string; openerKeepsTurn?: true; mailbox?: true; placed?: true; workerDispatchIds?: string[] }
/** One line in a room: the person's, or a member's that woke others. */
export type RoomMessage = { id: string; groupId: string; sequence: number; author: { kind: 'owner' } | { kind: 'bot'; id: string; name: string }; text: string; images?: { path: string; name: string }[]; createdAt: number; /** Each of these is there where the words are not the person's own, or are none to anybody. */ automationRun?: object; memorySource?: string; command?: object; mentioned?: true; requester?: { id: string; name: string; told?: true }; answeredBy?: { id: string; name: string }; turns: RoomTurn[]
  /** A late answer can stand on its own line, with a reference to the request. */
  serves?: { id: string; text?: string; from?: { id: string; name: string; operationId: string } }
  answersPerson?: true
}
/** A room of bots and the person. */
export type Room = { id: string; name: string; revision: number; folderWorkspaceId: string; members: { botId: string; sessionId: string }[]; formerSessionIds?: string[]; createdAt: number; /** The same bots begun anew, without what was said in the room before. Each has a conversation of their own in it. */ threads?: { id: string; title?: string; createdAt: number; members: { botId: string; sessionId: string }[]; formerSessionIds?: string[] }[]; /** Who answers what names nobody there. */ replyMode?: { kind: 'all' | 'mentions' } | { kind: 'bot'; botId: string }; latest?: { text?: string; at?: number } }

type AgentMetadata = {
  /** The variable is missing for OpenCode, whose account is not one folder. */
  definition: { agent: string; accountHomeVariable?: string }
}
export declare const STRUCTURED_AGENT_RUNTIME_METADATA: readonly AgentMetadata[]
export declare function structuredAgentRuntimeMetadata(agent: string): AgentMetadata | null
export declare function tuiAgentDisplayName(agent: string): string | null
/** The agents, the one first that is taken where nobody has chosen any. */
export declare const TUI_AGENT_AUTO_PICK_ORDER: readonly string[]

export declare function computeAgentSessionPayloadFingerprint(input: {
  method: string
  sessionId: string
  fields: Record<string, unknown>
}): string
export declare function createStructuredAgentSessionOperationId(randomUuid: () => string): string

/** As large as a file may be that comes with somebody's words. */
export declare const AGENT_SESSION_ATTACHMENT_MAX_BYTES: number
/** The file in which every conversation stands, from the folder of the one who uses Orca. */
export declare function journalDomainDatabasePath(folder: string): string
/** Without the lines that stand for a page an agent drew. */
export declare function withoutNativeChatVisualDirectiveLines(text: string): string
/** Throws where a quote is not closed. */
export declare function structuredAgentConfiguredArgs(agent: string, settings: Pick<Settings, 'agentDefaultArgs'>): string[]
export declare function buildLaunchProxyEnv(settings: Settings, explicit: undefined): Record<string, string>
/** What a bot said, without the mark Orca gave it for having nothing to say. */
export declare function quietBotAnswer(words: string, row: { botAnswer: boolean; streaming: boolean; inAutomationTurn: boolean; inActingTurn: boolean }): { words: string }
export declare function getProfileUserDataPath(): string
/** Keeps the bytes under this name and says where. */
export declare function getAgentSessionAttachmentStore(): { storeFile(name: string, bytes: Buffer): Promise<string> } | null
/** Each file there is in a folder of its own. */
export declare function agentSessionAttachmentStoreRoot(state: string): string
export declare function modelName(agent: string, model: string): string
/** One line. Null where its maker gives none for that system. */
export declare function agentSessionInstallCommand(agent: string, platform: string): string | null
/** `slashCommand` is what it wants to be told once it runs. */
export declare function agentSessionSetupFor(agent: string): { slashCommand?: string } | undefined
/** One line, for the program that `commandOverride` names or its own. `system` is the sign-in that its program has on this computer. */
export declare function agentSessionSignInCommand(agent: string, how: { remote: boolean; account?: 'system'; shell?: 'cmd' | 'posix'; commandOverride?: string; platform?: NodeJS.Platform }): string | null
export declare function agentSessionSignInEnv(agent: string): Record<string, string> | undefined
export declare function normalizeProxyUrl(value: string): { ok: true; value: string } | { ok: false; message: string; code: ProxyTrouble }
type ProxySettings = Pick<Settings, 'httpProxyUrl'>
export declare function setNetworkProxySettingsSource(read: () => ProxySettings): void
export declare function readNetworkProxySettings(): ProxySettings | null
type HttpClient = { fetch(url: string, init?: RequestInit): Promise<Response>; fetchThroughProxy?(proxy: ProxySettings, url: string, init?: RequestInit): Promise<Response>; appliesConfiguredProxy?: boolean }
export declare function getMainHttpClient(): HttpClient
export declare function setMainHttpClient(client: HttpClient): void
export type ProxyTrouble ='tooLong' | 'invalid' | 'unsupportedProtocol' | 'missingHost'
/** Throws for a folder, or anything else that is no file. */
export declare function openLocalRegularFile(path: string): Promise<{ handle: FileHandle; stats: Stats }>
/** Throws once there is more than `limit` bytes. */
export declare function readLocalFileBounded(handle: FileHandle, limit: number, expectedSize?: number): Promise<Buffer>
/** No more than 512 KiB at once. */
export declare function readFileHandleRange(handle: FileHandle, size: number, offset: number, length: number): Promise<{ contentBase64: string; bytesRead: number }>
/** From the one that asks most to the one that asks nothing. Null for an agent that never asks. */
export declare function agentChatPermissionModes(agent: string): { modes: readonly PermissionMode[] } | null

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
type KeptAccount = { id: string; email: string; updatedAt: number; lastAuthenticatedAt: number; signedOutAt?: number }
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
  /** How often Codex gives back at once what is used up. */
  rateLimitResetCredits?: { availableCount: number; nextExpiresAt?: number | null } | null
}
/** Null where there is nothing to be had. */
export declare function buildCodexResetCreditExpectedScope(of: { target: { runtime: 'host'; wslDistro: null }; account: SavedAccount | null; limits: Limits | null }): object | null
type ReadLimits = { readonly read: unique symbol }
export declare function getObservedAccountUsage(read: ReadLimits, account: { accountId: string; runtime: 'host'; wslDistro: null }): Limits | null
export declare function usageSignedOutAt(reading: Limits): number | undefined

/** How a sign-in reaches a person who is not where the maker's program runs. The page asks for `userCode`, or gives one with `needsCode`. */
type SignInChannel = { signal: AbortSignal; onPrompt(prompt: { url: string; userCode: string | null; needsCode: boolean }): void; nextCode(): Promise<string> }
/** Where the program keeps what it signs in to. Another system's folder has the last two, and Windows's has null for them. */
type SignInFolder = { windowsPath: string; linuxPath: string | null; wslDistro: string | null }
type RunProgram = (args: string[], folder: SignInFolder, timeoutMs: number, options?: { browser?: string; networkProxySettings?: ProxySettings }) => Promise<string>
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
type ClaudeTokens = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number }
type CodexTokens = { inputTokens: number; cachedInputTokens: number; outputTokens: number }
export declare function invokeHostUsageAnalytics(call: { method: string; params?: object | undefined }): Promise<unknown>
export declare function structuredSessionRecoveryOptions(record: SessionRecord | null, env: NodeJS.ProcessEnv, input: { cache: object; assertCurrent(): void }): Promise<{ transcriptPath?: string }>
export declare function readClaudeUsageScanFile(path: string): Promise<{ turns: ({ timestamp: string; model: string | null } & ClaudeTokens)[] }>
/** Goes through the lines of one file in order, and keeps in `context` what it needs of those before. */
export declare function parseCodexUsageRecord(line: string, context: object): ({ timestamp: string; model: string | null } & CodexTokens) | null

type Cooldowns = Readonly<Record<string, number>>
export type Settings = {
  /** What an agent's program gets in its environment, by maker. */
  agentDefaultEnv?: Readonly<Record<string, Readonly<Record<string, string>>>>
  agentCmdOverrides: Readonly<Record<string, string>>
  /** What it is started with besides, as in a command line. */
  agentDefaultArgs?: Readonly<Record<string, string>>
  agentStatusHooksEnabled: boolean
  agentWorkspaceTrustEnabled: boolean
  automaticAccountSwitching: boolean
  /** What every agent may do where nothing else is said of it. */
  agentPermissionDefault?: string
  /** Where copies of repositories go. */
  workspaceDir: string
  agentDefaultSurface?: 'chat' | 'terminal'
  nativeChatInlineVisuals?: boolean
  /** Whether an agent may publish a page for anybody who has its address. */
  artifactSharingEnabled?: boolean
  /** Whether what was said in a copy of a repository goes with that copy: Orca's record of it, and the one the maker's program keeps. */
  deleteOrcaChatsWithWorkspace?: boolean
  deleteAgentTranscriptsWithWorkspace?: boolean

  nativeChatPermissionMode?: PermissionMode
  telemetry?: { optedIn?: boolean }
  /** What everything that Orca starts, and what it asks of the web itself, goes through. Empty for the system's. */
  httpProxyUrl?: string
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
/** `worktreeBaseRef` is the branch that copies begin from and go back to, where it is not the usual one. */
type Repo = { id: string; path: string; displayName: string; kind?: 'git' | 'folder'; worktreeBaseRef?: string | undefined }
export interface SettingsStore {
  getSettings(): Settings
  /** A project: a repository, or a folder that is none. */
  getRepo(id: string): Repo | undefined
  getRepos(): Repo[]
  updateRepo(repo: Repo, change: Pick<Repo, 'worktreeBaseRef'>): unknown
  updateSettings(change: Partial<Settings>, options?: { notifyListeners?: boolean }): unknown
  onSettingsChanged(listener: () => void): () => void
  /** A change is saved within a second otherwise. */
  flushPendingOrThrowAsync(): Promise<void>
  flushFinalOrThrowAsync(): Promise<void>
  freezeWritesAsync(): Promise<void>
}

export interface LimitsReader {
  /** Limits are read on a timer only while someone looks. Says how to stop looking. */
  addUsageViewer(): () => void
  setProviderUsagePolicyResolver(policy: (maker: string) => 'enabled' | 'disabled'): void
  onUsageRevision(listener: () => void): () => void
  cachedAccountUsage(maker: AccountMaker, forSwitch: true): ReadLimits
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
interface RuntimeAccountController {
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
interface AccountHomes {
  resolve(agent: string, purpose: 'read' | 'launch', scope?: { launchDirectory?: string }): Promise<AccountHome>
}

type SwitchAdapters = ReadonlyMap<string, { targetHold?(accountId: string, model: undefined, now: number): number | null | undefined }>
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
}): Promise<{ candidate: { id: string; label: string }; renewed?: string[] } | { reason: string; unread?: ReadonlySet<string> }>
export declare function accountsAfterInOrder<T extends { id: string }>(ordered: readonly T[], currentId: string | null): T[]
export declare function isCompleteProviderAccountOrder(accounts: readonly { id: string }[], ids: readonly string[]): boolean
export declare function defaultProviderAccountOrder<T extends { updatedAt: number }>(accounts: readonly T[]): T[]
export declare function normalizeProviderAccountOrder<T extends { id: string }>(accounts: readonly T[], ids: readonly string[] | undefined): readonly T[]
/** Null while none is chosen. */
export declare function hostSelectionId(maker: AccountMaker, settings: Settings): string | null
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
export declare function buildCheckpointEnv(more?: NodeJS.ProcessEnv): NodeJS.ProcessEnv
export declare function runCheckpointGit(target: Partial<GitTarget> & Pick<GitTarget, 'cwd'>, args: readonly string[], options?: { env?: NodeJS.ProcessEnv }): Promise<{ stdout: string }>
/** What git calls all that is in a folder now, committed or not. Nothing is staged for it. */
export declare function treeNow(target: Partial<GitTarget> & Pick<GitTarget, 'cwd'>): Promise<string>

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
  /** Where the `orca` command for agents is, once it is put there. */
  getCliLauncherPath?(): string | null
}
export declare function createNodeServiceEnvironment(host: AppEnvironment): {
  environment: AppEnvironment
  runQuitHandlers(): void
}
export declare function setAppEnvironment(environment: AppEnvironment): void
