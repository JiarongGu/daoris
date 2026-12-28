/*!
 * Orca, https://github.com/stablyai/orca
 * Copyright (c) 2026 Lovecast Inc.
 * MIT License, in full in refs/orca/LICENSE, and in licenses/orca.txt of every build.
 * Used by reference at the commit pinned in refs/: nothing of it is copied or changed.
 */

// Only what runs in a page: it asks nothing of Node or Electron.

/** What kind of thing a tool call does, whichever maker names it. */
export { nativeChatToolCategory } from '../../../refs/orca/src/shared/native-chat/tools/native-chat-tool-icon'
/** Whether a tool of this name runs commands, whichever maker names it. */
export { isCommandToolName } from '../../../refs/orca/src/shared/native-chat/tools/native-chat-tool-activity'
/** Whether a call only puts a question to the person, which stands for itself in the conversation. */
export { isAskUserQuestionTool } from '../../../refs/orca/src/shared/agent-status/lifecycle/agent-question-answered-intent'
/** Whether a row only says that somebody asked for a stop. */
export { isStructuredAgentSessionStopNote } from '../../../refs/orca/src/shared/agent-session/view/structured-agent-session-stop-note-identity'
/** What a row says of a mode that was chosen in the middle of a turn, and holds only from the next words. */
export { readAgentPermissionNextMessageFrame } from '../../../refs/orca/src/shared/native-chat/transcript/notices/agent-permission-next-message-notice'
/** As large as a file may be that comes with somebody's words. */
export { AGENT_SESSION_ATTACHMENT_MAX_BYTES } from '../../../refs/orca/src/shared/agent-session/agent-session-attachments'
/** The files a finished call changed, line by line. */
export { editFilesFromToolPair } from '../../../refs/orca/src/shared/native-chat/tools/native-chat-edit-normalize'
export { nativeChatEditFilePatchText } from '../../../refs/orca/src/shared/native-chat/tools/native-chat-edit-cards'
/** A message in the form a conversation takes. */
export { structuredAgentSessionSendBody } from '../../../refs/orca/src/shared/agent-session/requests/structured-agent-session-send-mutation'
/** What the person answered to what a bot wants decided, in the words Orca reads the answers from. */
export { botItemAnswersText } from '../../../refs/orca/src/shared/bots/items/bot-item-answer-lines'
/** The words of a bot's answer, without the mark it ends with where it has nothing to say. */
export { quietBotAnswer } from '../../../refs/orca/src/shared/bot-quiet-result'
/** Whether a tool call may change something, read from its shell command where it has one. */
export { toolCallHasSideEffects } from '../../../refs/orca/src/shared/agent-session/requests/tool-call-side-effects'
/** The steps an agent keeps for itself, from a call that tells all of them. */
export { nativeChatTaskListTool, normalizeNativeChatTaskList } from '../../../refs/orca/src/shared/native-chat/input/task-lists/native-chat-task-list'
/** The file or the command a call is about, and what it was given out of the text some makers wrap it in. */
export { normalizeToolInput, toolFilePath, toolInputCommand } from '../../../refs/orca/src/shared/native-chat/tools/native-chat-tool-summary'
/** The line that a shell was given to run, out of the call of that shell. Codex tells its commands so. */
export { unwrapLoginShellCommand, unwrapPowerShellCommand } from '../../../refs/orca/src/shared/native-chat/tools/native-chat-tool-preview-prefix'
/** Waits for a list of models for as long as it is still being read, however many times it has to be asked for. One waits for all. */
export { joinHostModelListingWait } from '../../../refs/orca/src/shared/agent-session/options/model-catalog/host-model-listing-waits'
/** Whether a maker says how hard a model can think only when it is asked about that one. */
export { usesModelSpecificAcpEfforts } from '../../../refs/orca/src/shared/agent-session/options/model-catalog/agent-model-catalog-ownership'
/** How hard an agent can think, from the least to the most, whichever way round its maker says it, and which levels have such a place at all. */
export { KNOWN_EFFORT_LEVELS, orderEffortLevels } from '../../../refs/orca/src/shared/agent-session/options/view/effort-level-order'
/** Which of what was sent never reached the agent, by the row its words have, and which of those was sent again since. */
export { structuredAgentSessionRejectedShownInPlace as undelivered } from '../../../refs/orca/src/shared/agent-session/view/structured-agent-session-message-projection'
/** The last turn, where Orca was closed in the middle of it. That one alone can be gone on with: one that the person stopped cannot. */
export { latestNativeChatOrcaStopCut as cutShort } from '../../../refs/orca/src/shared/native-chat/transcript/continuation/native-chat-orca-stop-cut'
/** What the program of a maker that judges for itself refused its own agent, and whether the person can let it have that once. */
export { readCodexAutoReviewDenialFrame } from '../../../refs/orca/src/shared/agent-session/requests/approvals/codex-auto-review-denial'
/** What stands where others have when they come round, of something that is done once. */
export { EVENT_ONLY_SCHEDULE } from '../../../refs/orca/src/shared/automation-event-triggers'
/** When a time that is kept comes round, read from what it is kept as, and the next one after some moment. */
export { parseSchedule } from '../../../refs/orca/src/shared/automations/scheduling/automation-schedule-parsing'
export { nextAutomationOccurrenceAfter } from '../../../refs/orca/src/shared/automations/scheduling/automation-schedule-occurrences'
/** A proxy as everything Orca starts is given it, or what is wrong with it. */
export { normalizeProxyUrl } from '../../../refs/orca/src/shared/network/network-proxy'
/** A page that an agent drew into its answer: the line that stands for it, what the words are without such lines, and the document that keeps it apart. */
export { NATIVE_CHAT_VISUAL_MAX_PER_MESSAGE, parseNativeChatVisualDirectiveLine, withoutNativeChatVisualDirectiveLines, withoutPendingNativeChatVisualDirectiveTail } from '../../../refs/orca/src/shared/native-chat/visuals/native-chat-visual-directive'
export { buildNativeChatVisualDocument, NATIVE_CHAT_VISUAL_FRAME_NAME_PREFIX, NATIVE_CHAT_VISUAL_PONG_TIMEOUT_MS, nativeChatVisualPingMessage, nativeChatVisualThemeMessage, newNativeChatVisualChannel, readNativeChatVisualFrameMessage, readNativeChatVisualPong } from '../../../refs/orca/src/shared/native-chat/visuals/native-chat-visual-shell'
export { createNativeChatVisualHeightGovernor } from '../../../refs/orca/src/shared/native-chat/visuals/native-chat-visual-height-governor'
export { createNativeChatVisualShownPages } from '../../../refs/orca/src/shared/native-chat/visuals/native-chat-visual-shown-pages'
/** What was written on a phone, without what Orca puts around it for an agent. */
export { connectorMessageShownText } from '../../../refs/orca/src/shared/connector-asker-prompt'
/** Whether that can be a key of BotFather's. */
export { isValidTelegramBotToken } from '../../../refs/orca/src/shared/connector-bot-telegram-contract'
/** What an application of Feishu's that the person makes themselves has to be allowed, to be told of and to call back, and where that is set. */
export { LARK_CALLBACKS, LARK_TENANT_EVENTS, larkEndpoints, larkPermissionsImportJson } from '../../../refs/orca/src/shared/connector-bot-lark-contract'
/** Whom a companion was seen with there, as they are offered to be let in, and as Orca keeps one of them. */
export { foundAsMember, larkPeopleFound, telegramPeopleFound } from '../../../refs/orca/src/shared/bots/access/bot-people-found'
/** So many bots of Telegram's, or applications of Feishu's, one companion can have. */
export { BOT_MAX_CONNECTOR_WORKSPACES } from '../../../refs/orca/src/shared/bots/core/bot-record-schemas'
/** Whether a path can be that of a file which came with somebody's words. It says nothing of where that folder is. */
export { isCommittedAgentSessionAttachmentPath } from '../../../refs/orca/src/shared/agent-session/agent-session-attachments'
/** Whether somebody who was sent off is not back yet, or out of reach and maybe not. */
export { sessionWorkerIsRunning } from '../../../refs/orca/src/shared/orchestration-session-workers'
/** Whether a file is one that an agent keeps for itself while it is at work, in the folder that Orca gives each conversation for that. */
export { chatScratchFileAddress } from '../../../refs/orca/src/renderer/src/runtime/files/addressing/runtime-chat-scratch-file-address'
/** What a companion says before what it wants decided, and by whom something was answered that was not answered in the window. */
export { aroundAsked } from './asked'
export { answeredElsewhere } from './answered-by'
/** What of a companion's home is theirs to go by, and nothing they made. */
export { ownFile } from './own-files'
/** Which words of the person's a conversation can go back to before. */
export { agentSessionRewindContextFloor, agentSessionRewindTargetIds } from '../../../refs/orca/src/shared/agent-session/lifecycle/rewind/agent-session-rewind-targets'
/** The variables of a program as one line that a person writes, and back. */
export { parseAgentDefaultEnvDraft, stringifyAgentDefaultEnvDraft } from '../../../refs/orca/src/renderer/src/components/agent/launch-settings/agent-default-env-draft'
/** A model by the name people know it by, out of what its maker's program calls it. */
export { unlistedModelLabel as modelName } from '../../../refs/orca/src/shared/agent-session/options/model-catalog/model-id-label'
