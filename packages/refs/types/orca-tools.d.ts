// What Daoris relies on in ../src/orca-tools.ts, written by hand so a type check never reads refs/.
import type { Item, Submission } from './orca.js'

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
/** While it is `streaming`, what may yet become that mark is held back. */
/** What has no `=` in it is left out. */
export declare function parseAgentDefaultEnvDraft(line: string): { env: Record<string, string>; invalidReason: 'too-large' | 'unclosed-quote' | null }
export declare function stringifyAgentDefaultEnvDraft(env: Readonly<Record<string, string>>): string
export declare function quietBotAnswer(words: string, row: { botAnswer: boolean; streaming: boolean; inAutomationTurn: boolean; inActingTurn: boolean }): { words: string }
export declare function toolCallHasSideEffects(name: string, input: unknown): boolean

export declare function normalizeToolInput(input: unknown): unknown
export declare function toolFilePath(input: unknown): string | null
export declare function toolInputCommand(input: unknown): string | null

/** `onSettled` hears every answer, null where one failed, until one no longer has `listingInProgress`. Gives back how to leave: nothing is
 *  heard after that, also of what is on its way. Whoever joins under the same `key` meanwhile waits for that same one. */
export declare function joinHostModelListingWait<List extends { listingInProgress?: true | undefined }>(key: string, read: () => Promise<List>, onSettled: (list: List | null) => void): () => void
export declare function usesModelSpecificAcpEfforts(agent: string): boolean

/** From the least to the most. */
export declare const KNOWN_EFFORT_LEVELS: readonly string[]
/** One it does not know stays in its place among the others, and `default` goes last. */
export declare function orderEffortLevels<Level extends { value: string }>(levels: readonly Level[]): Level[]

export declare function cutShort(items: readonly Item[], submissions: readonly Submission[]): { turnItemId: string; cause: 'update' | 'quit' | 'crash' | 'reboot' } | null
export declare function undelivered(submissions: readonly Submission[], commands: ReadonlySet<string>, cleared: readonly number[]): { shown: Set<string>; resent: Set<string> }
/** Null for any other frame. Without `event` there is no letting it. */
export declare function readCodexAutoReviewDenialFrame(frame: object | undefined): { summary: string; rationale: string | null; event: object | null } | null

/** Throws for what is neither five fields of cron nor a rule it knows. */
export declare function parseSchedule(schedule: string):
  | { kind: 'rrule'; freq: 'HOURLY' | 'DAILY' | 'WEEKLY'; byDay: string[]; byHour: number; byMinute: number }
  | { kind: 'cron'; minutes: Set<number>; hours: Set<number>; daysOfMonth: Set<number>; months: Set<number>; daysOfWeek: Set<number>; dayOfMonthRestricted: boolean; dayOfWeekRestricted: boolean }
/** Hours and days are those of `timezone`. Throws where there is none within a few years. */
export declare function nextAutomationOccurrenceAfter(schedule: string, from: number, after: number, timezone?: string): number

export { normalizeProxyUrl } from './orca.js'
export declare function modelName(agent: string, model: string): string
