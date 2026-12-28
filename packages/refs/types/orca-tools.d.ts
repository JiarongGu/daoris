// What Daoris relies on in ../src/orca-tools.ts, written by hand so a type check never reads refs/.
import type { BotItem, Item, PhoneGuest, Submission } from './orca.js'

/** Null for a tool nobody has sorted yet. */
export declare function nativeChatToolCategory(name: string, server?: undefined, input?: unknown):
  | 'read' | 'search' | 'listFiles' | 'unknown' | 'fileChange' | 'webSearch' | 'browser' | 'mcpToolCall' | 'subAgentActivity' | 'todoList' | 'other' | null

export declare function isCommandToolName(name: string): boolean
export declare function isAskUserQuestionTool(name: string | undefined): boolean
export declare function isStructuredAgentSessionStopNote(itemId: string): boolean
/** Null for any other row. */
export declare function readAgentPermissionNextMessageFrame(frame: object | undefined): { mode: string; agent: string } | null

export declare const AGENT_SESSION_ATTACHMENT_MAX_BYTES: number

export type EditLine = { kind: 'context' | 'add' | 'del' | 'gap'; text: string; oldLineNumber: number | null; newLineNumber: number | null }
export type EditFile = { path: string; changeKind: 'added' | 'deleted' | 'edited' | 'renamed'; lines: EditLine[]; added: number; removed: number; truncated: boolean }
/** Null for a call that changed no file, or has not yet. */
export declare function editFilesFromToolPair(call: {
  name: string
  input: unknown
  state?: 'running' | 'completed' | 'failed'
  result?: { output?: string; isError?: boolean; editPatch?: unknown }
}): EditFile[] | null
export declare function nativeChatEditFilePatchText(lines: readonly EditLine[]): string

/** Null for a tool that keeps no steps. */
export declare function nativeChatTaskListTool(name: string): string | null
export declare function normalizeNativeChatTaskList(name: string, input: unknown): { tasks: { content: string; activeForm?: string; status: 'pending' | 'in_progress' | 'completed' | 'skipped' | 'failed' }[] } | null

/** A picture is named by its path on this computer. */
/** Of `skills` those go along that the words name, each by the file its maker tells it by. */
export declare function structuredAgentSessionSendBody(text: string, pictures: readonly { path: string }[], skills?: readonly { name: string; path: string }[]): { kind: 'message'; role: 'user'; blocks: readonly { type: string; text?: string; path?: string }[] }
/** One answer for each decision, and null for one that was left. */
export declare function botItemAnswersText(shape: { body: string; decisions: readonly { question: string; replies: readonly { label: string; recommended: boolean }[]; multi?: true }[] }, answers: readonly (string | null)[]): string
/** What has no `=` in it is left out. */
export declare function parseAgentDefaultEnvDraft(line: string): { env: Record<string, string>; invalidReason: 'too-large' | 'unclosed-quote' | null }
export declare function stringifyAgentDefaultEnvDraft(env: Readonly<Record<string, string>>): string

export declare const NATIVE_CHAT_VISUAL_MAX_PER_MESSAGE: number
/** Null for any other line. */
export declare function parseNativeChatVisualDirectiveLine(line: string): { file: string; title: string | null } | null
/** What stands in a block of code stays. */
export declare function withoutNativeChatVisualDirectiveLines(text: string): string
/** Without a last line that may yet become one. */
export declare function withoutPendingNativeChatVisualDirectiveTail(text: string): string
export declare const NATIVE_CHAT_VISUAL_FRAME_NAME_PREFIX: string
export declare const NATIVE_CHAT_VISUAL_PONG_TIMEOUT_MS: number
export type VisualTheme = { colorScheme: 'light' | 'dark'; tokens: Readonly<Record<string, string>> }
/** `hasLocalImages` is that pictures of this computer were put into it, and `staticLinks` the addresses that it was written with. */
export type VisualPage = { html: string; revision: string; path: string; hasLocalImages: boolean; staticLinks: ReadonlySet<string> }
export declare function newNativeChatVisualChannel(): string
/** Without `allowExternalOrigins` it reaches nobody, and only what keeps it runs. */
export declare function buildNativeChatVisualDocument(page: { html: string; channel: string; theme: VisualTheme; allowExternalOrigins?: boolean }): string
export declare function nativeChatVisualThemeMessage(theme: VisualTheme, channel: string): object
/** A page is asked whether it is there still, and answers with the same id. */
export declare function nativeChatVisualPingMessage(id: number, channel: string): object
export declare function readNativeChatVisualPong(data: unknown, channel: string): number | null
export declare function readNativeChatVisualFrameMessage(data: unknown, channel: string): { kind: 'size'; height: number } | { kind: 'open-link'; url: string } | { kind: 'reader-scroll' } | null
/** Whether to follow what a page says of its height, for one can grow by being given more room. */
export declare function createNativeChatVisualHeightGovernor(): { decide(height: number, now: number): { kind: 'apply'; height: number } | { kind: 'defer'; retryInMs: number } | { kind: 'ignore' } }
type VisualLabels = Record<'not_found' | 'not_an_image' | 'too_large' | 'unavailable', string>
/** Pages as they were last shown, with the pictures they name put into them. `call` reads a part of one. */
export declare function createNativeChatVisualShownPages<Page extends { html: string; revision: string }>(maxChars: number, labels: () => VisualLabels): {
  forget(key: string): void
  peek(key: string): (Page & VisualPage) | null
  join<T>(key: string, signal: AbortSignal | undefined, read: () => Promise<T>): Promise<T>
  inline(key: string, chat: string, page: Page, call: (params: object) => Promise<never>): Promise<(Page & VisualPage) | 'abandoned'>
}

/** While it is `streaming`, what may yet become that mark is held back. */
export declare function quietBotAnswer(words: string, row: { botAnswer: boolean; streaming: boolean; inAutomationTurn: boolean; inActingTurn: boolean }): { words: string }
export declare function toolCallHasSideEffects(name: string, input: unknown): boolean

export declare function normalizeToolInput(input: unknown): unknown
export declare function toolFilePath(input: unknown): string | null
export declare function toolInputCommand(input: unknown): string | null
/** Each gives back the command as it was where it is no such call, or runs more than that line. */
export declare function unwrapLoginShellCommand(command: string): string
export declare function unwrapPowerShellCommand(command: string): string

/** `onSettled` hears every answer, null where one failed, until one no longer has `listingInProgress`. Gives back how to leave: nothing is
 *  heard after that, also of what is on its way. Whoever joins under the same `key` meanwhile waits for that same one. */
export declare function joinHostModelListingWait<List extends { listingInProgress?: true | undefined }>(key: string, read: () => Promise<List>, onSettled: (list: List | null) => void): () => void
export declare function usesModelSpecificAcpEfforts(agent: string): boolean

/** Those behind `floor`. `portable` is said by the agent that is there now: it goes on in a conversation of its own, from any of the words. */
export declare function agentSessionRewindTargetIds(kept: { items: readonly Item[]; submissions: readonly Submission[] }, floor: number, portable?: boolean): ReadonlySet<string>
export declare function agentSessionRewindContextFloor(kept: { items: readonly Item[]; epoch: string | null }, contextFloor: undefined): number

export declare function sessionWorkerIsRunning(worker: { state: string }): boolean
/** Null for any other file. */
export declare function chatScratchFileAddress(path: string): object | null

/** From the least to the most. */
export declare const KNOWN_EFFORT_LEVELS: readonly string[]
/** One it does not know stays in its place among the others, and `default` goes last. */
export declare function orderEffortLevels<Level extends { value: string }>(levels: readonly Level[]): Level[]

export declare function cutShort(items: readonly Item[], submissions: readonly Submission[]): { turnItemId: string; cause: 'update' | 'quit' | 'crash' | 'reboot' } | null
export declare function undelivered(submissions: readonly Submission[], commands: ReadonlySet<string>, cleared: readonly number[]): { shown: Set<string>; resent: Set<string> }
/** Null for any other frame. Without `event` there is no letting it. */
export declare function readCodexAutoReviewDenialFrame(frame: object | undefined): { summary: string; rationale: string | null; event: object | null } | null

/** What stands where others have when they come round, of something that is done once. */
export declare const EVENT_ONLY_SCHEDULE: { readonly rrule: string; readonly dtstart: number }
/** Throws for what is neither five fields of cron nor a rule it knows. */
export declare function parseSchedule(schedule: string):
  | { kind: 'rrule'; freq: 'HOURLY' | 'DAILY' | 'WEEKLY'; byDay: string[]; byHour: number; byMinute: number }
  | { kind: 'cron'; minutes: Set<number>; hours: Set<number>; daysOfMonth: Set<number>; months: Set<number>; daysOfWeek: Set<number>; dayOfMonthRestricted: boolean; dayOfWeekRestricted: boolean }
/** Hours and days are those of `timezone`. Throws where there is none within a few years. */
export declare function nextAutomationOccurrenceAfter(schedule: string, from: number, after: number, timezone?: string): number

export { normalizeProxyUrl } from './orca.js'
/** Null for any other text. */
export declare function connectorMessageShownText(text: string): string | null
export declare function isValidTelegramBotToken(token: string): boolean
export declare const LARK_CALLBACKS: readonly string[]
export declare const LARK_TENANT_EVENTS: readonly string[]
export declare function larkEndpoints(region: 'feishu' | 'lark'): { consoleUrl: string }
export declare function larkPermissionsImportJson(): string
export declare function modelName(agent: string, model: string): string

/** `handle` is a name of their own that nobody else has there. */
export type PersonFound = { id: string; name: string; handle?: string; app?: true; role?: true; group?: true }
export declare function telegramPeopleFound(found: { people: readonly { userId: string; name: string; username?: string; app?: true }[] }): { members: PersonFound[] }
/** Of two groups with one name each has a part of its id behind it. */
export declare function larkPeopleFound(found: { people: readonly { openId: string; name: string; app?: true }[]; groups?: readonly { chatId: string; name: string; nameShared?: true }[] }): { members: PersonFound[] }
export declare function foundAsMember(found: PersonFound, where: Pick<PhoneGuest, 'source' | 'workspaceId'>): PhoneGuest
export declare const BOT_MAX_CONNECTOR_WORKSPACES: number
export declare function isCommittedAgentSessionAttachmentPath(path: string): boolean
export declare function aroundAsked(question: Pick<NonNullable<BotItem['question']>, 'text' | 'decisions'>): string
/** `phone` is the person there. Nothing where it was answered in the window. */
export declare function answeredElsewhere(resolvedBy: string | undefined): 'phone' | { name: string } | undefined
/** Which of what is a companion's own to go by a file is, by its path from their home. Nothing for what they made. */
export declare function ownFile(path: string): 'nature' | 'memory' | 'skills' | 'rules' | undefined
