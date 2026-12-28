/*!
 * Orca, https://github.com/stablyai/orca
 * Copyright (c) 2026 Lovecast Inc.
 * MIT License, in full in refs/orca/LICENSE, and in licenses/orca.txt of every build.
 * Used by reference at the commit pinned in refs/: nothing of it is copied or changed.
 */

/** All of Orca but its windows, put together as for its own window: conversations, rooms, bots, the work they hand out, accounts, folders, git. */
export { startBackendCore } from '../../../refs/orca/src/main/backend/core-runtime'
/** What such an Orca has for a computer, and the store its keys are sealed in. */
export { installOrcadHostAdapters } from '../../../refs/orca/src/main/orcad/host-runtime/orcad-host-adapters'
export { prepareOrcadSecretStoreAndMigrate } from '../../../refs/orca/src/main/orcad/credentials/orcad-secret-store-startup'
/** What its window asks of it, asked in this process, and as whom. */
export { DEFAULT_RPC_DISPATCH_CONFIG } from '../../../refs/orca/src/main/runtime/rpc/methods/eager-rpc-method-registry'
export { ORCHESTRATION_CONTRACT_VERSION } from '../../../refs/orca/src/shared/orchestration/orchestration-runtime-capabilities'
/** The kernel's way in: who does something, and when. Ours stand in for Orca's where it says so: see ../instead/list.ts. */
export { sendTo, setArranging } from './arranging'
export { setHelpers } from '../instead/who-does-the-work'
/** What a bot remembers, told of every change, and what a night makes of it. Ours stand in for Orca's: see ../instead/list.ts. */
export { setMemoryHears } from '../instead/memory-record'
export { setNight } from '../instead/tidy-up'
/** What stands where others have when they come round, of something that is done once. */
export { EVENT_ONLY_SCHEDULE } from '../../../refs/orca/src/shared/automation-event-triggers'
/** What was said in a bot's conversations, by both sides. */
export { atWork, cameOf, edgeOf, isSaidHere, isTheirRun, linesOf, sentOff, talksOf, wholeReply } from './what-was-said'
/** The room that a conversation is a member's of, and nothing for any other. */
export { botGroupRoomOfSession } from '../../../refs/orca/src/main/bots/groups/bot-group-runtime'
/** What every agent is told of the person's files where there is no git. */
export { IN_THEIR_WORDS, WITH_FILES } from './with-files'
export { BY_ORCA, WITH_OTHERS } from './with-others'
/** How many tokens the makers' files say were used, by day and by model, and what that would cost at the makers' prices. */
export { invokeHostUsageAnalytics } from '../../../refs/orca/src/main/usage/host-usage-analytics'
export { RpcDispatcher } from '../../../refs/orca/src/main/runtime/rpc/dispatcher'
export { desktopRuntimeDispatchOptions } from '../../../refs/orca/src/main/runtime/client/desktop-renderer-runtime-capabilities'
/** Where the `orca` command that agents run finds this process, and the command itself. */
export { getOrcadCliLauncherPath, prepareOrcadCliLauncher } from '../../../refs/orca/src/main/orcad/serve-startup/orcad-cli-launcher'
/** Where a bot has its home, the page of what it remembers there as lines, and what is new or gone between two of them. */
export { botHomeFolder } from '../../../refs/orca/src/main/bots/workspaces/bot-home'
export { ownFile } from './own-files'
/** Whether nobody has written anything of who a bot is yet. */
export { isStarterSoul } from '../../../refs/orca/src/shared/bot-soul'
export { botMemoryChange, parseBotMemoryFacts } from '../../../refs/orca/src/shared/bot-memory-lines'
/** What the session host is given beside what the runtime gives it. Ours stands in for Orca's: see ../instead/list.ts. */
export { setHostNeeds } from '../instead/chat-host'
/** One more tool server for a single conversation. */
export { withToolServer } from './tool-server'
/** A model by the name people know it by, out of what its maker's program calls it. */
export { unlistedModelLabel as modelName } from '../../../refs/orca/src/shared/agent-session/options/model-catalog/model-id-label'
/** How each maker's program is installed and signed in to in a command line, and what it wants in its environment for that. */
export { agentSessionInstallCommand, agentSessionSetupFor, agentSessionSignInCommand, agentSessionSignInEnv } from '../../../refs/orca/src/shared/agent-session/lifecycle/launch/agent-session-setup-commands'
/** A proxy as everything Orca starts is given it. Nothing is wrong with none. Its own window tells the rest of it where to look for that. */
export { normalizeProxyUrl } from '../../../refs/orca/src/shared/network/network-proxy'
export { readNetworkProxySettings, setNetworkProxySettingsSource } from '../../../refs/orca/src/main/browser/network/execution-routes/browser-network-proxy-settings-source'
/** With what it asks the web itself, also Telegram and Feishu. For a window that knows the proxy; without one it goes by the environment alone. */
export { getMainHttpClient, setMainHttpClient } from '../../../refs/orca/src/main/network/http-client'
/** What somebody wrote on their phone, without what Orca puts around it for an agent, and whether that was the person, or who else. */
export { isThePersons, whoElse, wordsByPhone } from './by-phone'
/** The applications in which a bot can be spoken to, by what is kept of it. */
export { botConnectedChatApps } from '../../../refs/orca/src/shared/connectors/chat-app-registry'
/** What a bot says before what it wants decided. */
export { aroundAsked } from './asked'
/** What sleeps in it until somebody wants it, and what companions are told by whatever is open here. */
export { forgetKept, onUse, wake } from './asleep'
/** What is done with a page of the web is done in the window. */
export { handPagesOn } from './pages-elsewhere'
export { setTelling } from './told'
/** What each agent is called, and which of them is taken first where nobody has chosen one. */
export { tuiAgentDisplayName } from '../../../refs/orca/src/shared/agent-launch/catalog/tui-agent-display-names'
export { TUI_AGENT_AUTO_PICK_ORDER } from '../../../refs/orca/src/shared/agent-launch/catalog/tui-agent-selection'
/** Which agents there are, and which variable names each one's account folder. */
export { STRUCTURED_AGENT_RUNTIME_METADATA, structuredAgentRuntimeMetadata } from '../../../refs/orca/src/main/runtime/agent-session/installation/structured-agent-runtime-metadata'
/** The mark a request to a conversation carries, checked before it acts. */
export { computeAgentSessionPayloadFingerprint } from '../../../refs/orca/src/shared/agent-session/lifecycle/operations/agent-session-mutation-envelope'
/** The id a request to a conversation carries, so that a repeat is not done again. */
export { createStructuredAgentSessionOperationId } from '../../../refs/orca/src/shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
/** Where files that come with a message are kept, each under a folder of its own that the agents may read. */
export { journalDomainDatabasePath } from '../../../refs/orca/src/main/native-chat/agent-session-journal/database/journal-host-database'
export { getProfileUserDataPath } from '../../../refs/orca/src/main/orca-profiles/profile-storage-paths'
export { getAgentSessionAttachmentStore } from '../../../refs/orca/src/main/native-chat/agent-session-attachments/agent-session-attachment-store-registry'
export { agentSessionAttachmentStoreRoot } from '../../../refs/orca/src/main/native-chat/agent-session-attachments/agent-session-attachment-references'
export { AGENT_SESSION_ATTACHMENT_MAX_BYTES } from '../../../refs/orca/src/shared/agent-session/agent-session-attachments'
/** What an agent has heard is known by this: another maker's agent, one that went back, and one whose conversation was cleared are each in another. */
export { agentSessionInstructionsContext } from '../../../refs/orca/src/main/runtime/agent-session/records/agent-session-instructions-receipt'
/** Every conversation, in the one host there is of them. */
export { getStructuredAgentSessionHost } from '../../../refs/orca/src/main/native-chat/agent-session-wire/host/structured-agent-session-registry'
/** Opens a file only if it is one, and reads no more of it than is allowed. */
export { openLocalRegularFile, readLocalFileBounded } from '../../../refs/orca/src/main/filesystem/local-file-io/local-regular-file-read'
export { readFileHandleRange } from '../../../refs/orca/src/main/filesystem/local-file-io/local-file-range-read'
/** The permission modes each agent has, and which agents never ask. */
export { agentChatPermissionModes } from '../../../refs/orca/src/shared/agent-launch/permissions/agent-chat-permission-support'
/** Its settings, which hold the accounts, their order and who is used up until when. */
/** The account chosen for a maker's conversations. */
export { hostSelectionId } from '../../../refs/orca/src/main/providers/accounts/host-account-mutation-queue'
/** The limits read for one account, out of all that were read. */
export { getObservedAccountUsage } from '../../../refs/orca/src/shared/agent-usage/rate-limits/account-usage-observations'
/** What Codex wants to be sure of before it gives back what is used up. */
export { buildCodexResetCreditExpectedScope } from '../../../refs/orca/src/shared/agent-accounts/codex/codex-reset-credit-scope'
/** When such a reading said that the maker does not take the sign-in any more. */
export { usageSignedOutAt } from '../../../refs/orca/src/shared/agent-usage/rate-limits/usage-sign-out'
/** Signing in to Claude with its page shown elsewhere, the program that does it, and which of its pages comes back by itself. */
export { runClaudePastedCodeLogin } from '../../../refs/orca/src/main/claude-accounts/sign-in/claude-pasted-code-login'
export { runClaudeCommandProcess } from '../../../refs/orca/src/main/claude-accounts/sign-in/claude-command-process'
export { isClaudeLocalSignInLink } from '../../../refs/orca/src/main/claude-accounts/sign-in/claude-sign-in-browser'
/** Claude's program as it is installed here, or only its name where it is not. */
export { resolveClaudeCommandAsync } from '../../../refs/orca/src/main/codex-cli/command'
/** Signing in to Codex, how long that may take, and handing it to Orca. Ours stands in for Orca's: see ../instead/list.ts. */
export { CODEX_SIGN_IN_MS, handOver, signInToCodex, undoHandOver } from '../instead/codex-login'
/** The folder in which one of Claude's accounts is signed in to again is taken away. It leaves any other alone. */
export { removeClaudeReauthStagingFolder } from '../../../refs/orca/src/main/claude-accounts/sign-in/claude-reauth-staging'
/** Does one thing after another for each key. */
export { runKeyedSerializedOperation } from '../../../refs/orca/src/shared/concurrency/keyed-serialized-operations'
/** The file a maker's program keeps of one conversation, and what each reply in it took. */
export { structuredSessionRecoveryOptions } from '../../../refs/orca/src/main/runtime/agent-session/lifecycle/structured-session-recovery-options'
export { readClaudeUsageScanFile } from '../../../refs/orca/src/main/claude-usage/transcript-record-parser'
export { parseCodexUsageRecord } from '../../../refs/orca/src/main/codex-usage/codex-usage-record-parser'
/** Who takes over from an account that has nothing left, and all the others in the order in which they come after it. */
export { resolveNextHostAccount } from '../../../refs/orca/src/main/providers/accounts/next-account-resolution'
export { accountsAfterInOrder } from '../../../refs/orca/src/shared/agent-accounts/next-account-in-order'
/** The person's order of accounts. */
export { defaultProviderAccountOrder, isCompleteProviderAccountOrder, normalizeProviderAccountOrder } from '../../../refs/orca/src/shared/agent-accounts/provider-account-order'
/** The variables that sign Claude in or have it pay another way, and whether one does that to Codex. */
export { privateClaudeEnv } from '../../../refs/orca/src/main/claude-accounts/profiles/setup/claude-profile-private-settings'
export { codexEnvironmentOverridesLogin } from '../../../refs/orca/src/main/codex/structured/launch/codex-configured-launch-defaults'
/** Which shell Orca starts to learn what the person's profile sets. */
export { configureWindowsShellPathHydration, hydrateShellPath, mergePathSegments } from '../../../refs/orca/src/main/shell-environment/hydrate-shell-path'
/** The PowerShell the person has: the newer one where it is installed. */
export { selectWindowsShell } from '../../../refs/orca/src/main/shell-environment/windows-shell-path-hydration'
/** Finds the point saved before a turn. */
export { rewindCheckpointStorage } from '../../../refs/orca/src/main/native-chat/checkpoints/rewind-checkpoint-storage'
/** Where a conversation's points are kept in the project's git. */
export { checkpointScopeRefPrefix } from '../../../refs/orca/src/main/native-chat/checkpoints/rewind-checkpoint-budget'
/** Saves the workspace as it is, touching neither its files nor what is staged. */
export { captureGitCheckpoint } from '../../../refs/orca/src/main/native-chat/checkpoints/git-checkpoint-capture'
/** The submodules a point includes. */
export { listPopulatedSubmodules } from '../../../refs/orca/src/main/native-chat/checkpoints/git-checkpoint-restore-inspect'
/** Git, run as it runs it for these points. */
export { buildCheckpointEnv, runCheckpointGit } from '../../../refs/orca/src/main/native-chat/checkpoints/git-checkpoint-env'
export { treeNow } from './tree-now'
export { inTalk, setFolderAtHand, setProjectOf } from './whose-tools'
export { quietBotAnswer } from '../../../refs/orca/src/shared/bot-quiet-result'
export { withoutNativeChatVisualDirectiveLines } from '../../../refs/orca/src/shared/native-chat/visuals/native-chat-visual-directive'
/** What a maker's program is started with besides, taken apart as a command line would, and the proxy as a program is given it. */
export { structuredAgentConfiguredArgs } from '../../../refs/orca/src/main/native-chat/agent-launch/structured-agent-configured-args'
export { buildLaunchProxyEnv } from '../../../refs/orca/src/shared/network/network-proxy'
/** What a run of something that is done at its time is known by in its conversation, and taking back words that wait there. */
export { automationRunOperationId } from '../../../refs/orca/src/main/automations/launch/automation-run-operation'
export { withdrawUnsettledQueuedMessages } from '../../../refs/orca/src/main/native-chat/agent-session-wire/delivery/structured-agent-session-queued-stop'
/** One host for a data folder. */
export { acquireOrcadInstanceLock } from '../../../refs/orca/src/main/orcad/instance-lock/orcad-instance-lock'
/** On Windows, nothing the host starts outlives it. */
export { assignHostProcessToKillOnCloseJobWithNative } from '../../../refs/orca/src/main/windows/windows-host-job'
/** The programs a process has started, and their own, each known by when it began. */
export { snapshotWindowsProcessTree, terminateWindowsProcessTreeMembers } from '../../../refs/orca/src/main/windows/windows-process-tree-identity'
/** Where its code finds the application it runs in. */
export { setAppEnvironment } from '../../../refs/orca/src/shared/app-lifecycle/app-environment'
/** That application, for a plain Node process. */
export { createNodeServiceEnvironment } from '../../../refs/orca/src/main/backend/node-service-environment'
