# Orca 索引：要做的事，它在哪儿做过

Orca（`stablyai/orca`，Electron 加 TypeScript，MIT）是一个管编程 agent 的桌面，道衍要碰的机制它多数都碰过。动手修东西或加东西之前，先在这里找到那件事，读它的文件，能直接引用就引用。

路径从 Orca 仓库的根算起，在道衍里就是 `refs/orca`。哪些系统定了用它的、哪些已经接上，见[对照表](../packages/refs/systems.md)。索引最初按 `94436098b37` 和 `3e8ba6e3bf3` 编写，路径已按 `28af2d23998` 核对。见[这一版与道衍有关的变化](orca-28af2d2.md)。对照表里没标“在用”的部分只供查阅。

## 各家的程序怎么接

- **Claude（stream-json）**：`src/main/claude/claude-stream-json-connection.ts`、`src/main/claude/child-process/claude-agent-sdk-process-spawn.ts`、`src/main/claude/structured/journal/claude-usage-limits.ts`。Agent SDK 启动 `claude`，身份、用量、限额（`rate_limit_event`）、权限询问（`can_use_tool`）和工具（`mcp_message`）都走它的标准输入输出。
- **Codex（`codex app-server`）**：`src/main/codex/app-server/codex-app-server-handshake.ts`、`src/main/codex/app-server/codex-app-server-notification-schema.ts`、`src/main/codex/structured/prompts/codex-server-request-disposition.ts`、`src/main/codex/structured/catalog/codex-usage-limits.ts`。标准输入输出上的 JSON-RPC，限额是有类型的（`codexErrorInfo`），不用从文字里猜。
- **会话主机的名单**在 `src/main/runtime/agent-session/installation/structured-agent-runtime-metadata.ts`。Claude、Codex、Pi、Muse Code 和 ZCode 各有自己的接法。Muse Code 走 MSP，见同目录的 `muse-msp-runtime-registration.ts`，ZCode 见 `zcode-runtime-registration.ts`。
- **共用 ACP 客户端的各家**登记在 `src/main/agent-acp/acp-launch-registry.ts`，其中包括 MiniMax Code。各家的差别见 `src/main/acp/acp-dialects/acp-dialect.ts`、`src/main/acp/acp-dialects/devin-rate-limit.ts`。读取官方登记处和核对下载文件的代码在 `src/main/acp/registry/`。
- **装程序，以及用谁装的那个**：`src/main/managed-agent-cli/managed-agent-cli-registry.ts`、`src/main/claude/managed-runtime/claude-managed-runtime.ts`、`src/main/codex/managed-runtime/codex-managed-runtime.ts`、`src/main/agent-cli-update/agent-cli-own-install.ts`、`src/main/agent-cli-update/agent-cli-update-service.ts`。人自己装的优先，没有才下载一份，按厂家清单核对大小和 sha256，还要答得出版本号。
- **启动前先查**：`src/main/agent-launch/preflight/`、`src/main/environment-doctor/`。程序没装或太旧就不启动，并说该怎么办。
- **对话搬到另一个 agent**：`src/shared/native-chat/transcript/agent-session-handoff-context.ts`、`src/main/native-chat/conversation-adoption/`。有篇幅上限的摘要，说的话和工具结果分开算，最早的要求和最近的来往都留着。
- **终端那条路**：`src/main/pty/`、`src/main/daemon/`、`src/main/agent-hooks/`。

## 进程的启动、看管和结束

- **先好好结束，再强行结束**：`src/main/codex/app-server/codex-app-server-process-tree-kill.ts`、`src/main/claude/child-process/claude-child-exit-proof-ladder.ts`、`src/main/claude/child-process/claude-child-tree-snapshot.ts`、`src/main/provider-process/provider-process-supervisor.ts`、`src/main/provider-process/provider-process-teardown.ts`、`src/main/provider-process/provider-group-orphan-guard.ts`。关掉标准输入，等一段有限的时间，Windows 上再用 `taskkill /pid N /t /f`，最后逐级确认真的退了。
- **只有一个启动入口**：`src/packages/process-host/`、`src/main/provider-process/provider-process-spawn.ts`、`src/main/provider-process/provider-stderr-tail.ts`。
- **登录用的程序也要结束**：`src/main/claude-accounts/sign-in/claude-login-process-termination.ts`。
- **脚本到时限就连它启动的一起结束**：`src/main/workspace-hooks/hooks.ts`、`src/main/automations/dispatch/precheck-runner.ts`。
- **同时跑几个 git**：`src/shared/git/admission/`，按处理器个数定。

## 只开一个，谁占着这份资料

- **一份资料只开一个窗口**：`src/main/startup/profile-startup/single-instance-lock.ts`。先定资料目录再上锁，开发版和正式版互不挡。
- **开发版给自己起不同的名字**：`src/main/startup/profile-startup/dev-instance-identity.ts`。
- **桌面和后台抢同一份资料时用锁文件分开**：`src/main/startup/profile-startup/desktop-profile-instance-lock.ts`、`src/main/orcad/instance-lock/orcad-instance-lock.ts`。

## 账号、登录、限额和切换

- **一个账号一个目录，历史共用**：`src/main/claude-accounts/profiles/setup/claude-profile-history.ts`、`src/main/claude-accounts/profiles/setup/claude-profile-sharing.ts`、`src/main/codex-accounts/managed-homes/codex-config-mirror.ts`。Claude 的历史目录用联接指到同一处，任何账号都能接着任何一段对话。
- **系统默认账号和自己管的账号，选好后怎么传到启动**：`src/main/claude-accounts/profiles/claude-profile-paths.ts`、`src/main/claude-accounts/profiles/routing/claude-profile-router.ts`、`src/shared/agent-accounts/claude/claude-profile-routing.ts`。
- **到了限额换下一个**由 `src/main/providers/accounts/automatic-account-switch.ts` 和 `src/main/providers/accounts/next-account-resolution.ts` 决定。顺序和账号卡共用 `src/shared/agent-accounts/provider-account-order.ts`。读不到额度的放在最后。某账号因限额拒绝过同一条消息，恢复前跳过它，见 `src/main/providers/accounts/account-refusals.ts`。
- **提前恢复额度**时，Codex 先用 `src/shared/agent-accounts/codex/codex-reset-credit-scope.ts` 核对账号。Claude 改在自己的网页上办理，`src/main/runtime/rpc/methods/accounts/claude-reset-grant-method.ts` 只给旧客户端答 `unavailable`。
- **限额恢复后接着做**：`src/main/native-chat/agent-session-wire/recovery/structured-agent-session-usage-limit-continue.ts`、`src/renderer/src/components/native-chat/usage/`。
- **登录**：`src/main/claude-accounts/sign-in/claude-login-session.ts`、`src/main/codex-accounts/login/codex-login-session.ts`。Claude 用 `auth login` 并接住网址，Codex 用 `codex login` 并看着 `auth.json`。在 Windows 上两家都开命令行窗口。
- **登录的网址和码交给别处显示**：`src/shared/agent-accounts/host-account-sign-in-types.ts`、`src/main/runtime/agent-session/environment/host-account-sign-in-flows.ts`、`src/main/claude-accounts/sign-in/claude-pasted-code-login.ts`。给没有屏幕的服务器用的，一家同时只有一次，后来的顶掉前面的。
- **账号的界面**：`src/renderer/src/components/settings/accounts/`、`src/renderer/src/components/status-bar/usage/UsageRosterPanel.tsx`。一行里放下名字、在用、额度和切换；左下角每家一行，最紧的在前，就地换账号。
- **读用量**：`src/main/rate-limits/`、`src/main/rate-limits/providers/codex/codex-rpc-rate-limit-mapper.ts`。窗口在前面时约 15 分钟一次，别的账号打开切换时才读。
- **用量统计**：`src/main/claude-usage/scanner.ts`、`src/main/claude-usage/claude-model-pricing.ts`、`src/main/claude-usage/worktree-attribution.ts`、`src/renderer/src/components/stats/`。扫各家程序的对话文件，花费是估的。

## 权限和询问

- **谁能批准，先答的算数**：`src/main/runtime/orchestration/workers/approvals/worker-approval.ts`、`src/main/runtime/rpc/methods/orchestration/access/worker-approval-access.ts`、`src/main/runtime/orchestration/workers/turn-stops/worker-approval-text.ts`。人允许了，统筹的 agent 才能代批，而且只批这一次。
- **标了“只有人能答”的，agent 批不了**：`src/main/claude/structured/permissions/claude-permission-presentation.ts`、`src/main/runtime/orchestration/workers/approvals/chat-worker-approval-prompt.ts`。后一个文件还用 `expectedRevision` 保证答的就是眼前这一问。
- **崩溃后清掉没主的询问**：`src/main/runtime/orchestration/workers/approvals/terminal-approval-orphans.ts`、`src/main/runtime/orchestration/workers/approvals/chat-worker-approval-watch.ts`。
- **权限档位带下去，只会变紧**：`src/shared/agent-launch/permissions/agent-chat-permission-mode.ts`、`src/main/runtime/rpc/methods/orchestration/worker/start/worker-chat-permission.ts`、`src/main/runtime/rpc/methods/orchestration/worker/start/placement/worker-placement-topology.ts`。agent 没有那一档就落到“先问”，并说出来。
- **账号里没有“自己判断”**：`src/main/native-chat/agent-session-wire/startup/structured-agent-session-refused-auto-fallback.ts`。只有 Copilot 和 Antigravity 要看账号。一段对话头一次启动时退到“先问”，写一行说明；启动过、换过厂家的不退，每句都拒绝，叫人另选一档。
- **没有选过就是完全放行**：`src/shared/settings/default-global-settings.ts` 的 `agentPermissionDefault` 和 `src/shared/settings/default-native-chat-settings.ts` 的 `nativeChatPermissionMode` 都是 `full-access`。第一次打开时用 `src/renderer/src/components/onboarding/YoloPermissionsControl.tsx` 的开关说明，关掉就照各家自己的设置。从来不问的 Pi 和 Auggie 在 `src/shared/agent-launch/permissions/agent-chat-permission-support.ts` 里没有档位，界面上写成完全放行。选单里换到完全放行不另外确认，那一项用醒目的颜色，输入框边上的图标不用（`src/renderer/src/components/native-chat/session/options/controls/NativeChatPermissionModePicker.tsx`）。
- **替人把文件夹标成可信**：默认开着（`agentWorkspaceTrustEnabled`）。Claude 和 Cursor 的由会话主机的 `workspaceTrust` 决定（`src/main/claude/structured/launch/claude-structured-workspace-trust.ts`、`src/main/cursor/cursor-acp-workspace-trust.ts`），不给就不标；Codex 的在准备账号目录时写（`src/main/runtime/agent-session/installation/structured-agent-runtime-metadata.ts`），除了所选账号的目录，还写进启动环境里那个主目录的 `.codex`。
- **只收走会盖过所选账号的密钥**：Claude 的四个变量在 `src/main/claude-accounts/runtime-auth/environment.ts`，别的环境变量照给。别家各在自己的 `*-acp-launch-spec.ts` 的 `scrubEnvironment`：OpenCode 收走指着账号的四个，Antigravity 收走 `GEMINI_API_KEY` 和 `GOOGLE_` 开头的，Copilot 和 DeepSeek harness 收走会改许可的，别的不收，模型密钥照给。
- **人的 shell 里才有的 PATH**见 `src/main/shell-environment/windows-shell-path-hydration.ts`、`src/main/shell-environment/hydrate-shell-path.ts`。Windows 上运行带配置文件的 PowerShell，最多等 10 秒。道衍只取 PATH。Orca 另有读取整份环境的 `src/main/shell-environment/login-shell-environment.ts`。
- **这一串活最早是替谁做的**：`src/shared/bots/access/bot-acts-for.ts`、`src/main/runtime/orchestration/db/dispatch-row-writer.ts`。
- **说清一项权限够得着什么**：`src/shared/bots/access/bot-access-reach.ts`。
- **外来的文字框起来，标明不是指令**：`src/shared/quoted-text-fence.ts`、`src/main/automations/automation-event-prompt.ts`。
- **只读靠允许名单，不靠叮嘱模型**：`src/main/bots/bot-look-around-policy.ts`。
- **安静运行时仍然弹出权限询问**：`src/shared/bots/work/bot-spawned-agent-mute.ts`。

## 对话、列表和窗口

- **上下文用了多少**：`src/main/claude/context-usage/claude-context-usage.ts`、`src/main/codex/structured/journal/codex-context-usage.ts`、`src/main/acp/timeline/acp-context-usage.ts`。
- **agent 列表**：`src/renderer/src/components/activity/thread-list/activity-thread-row.tsx`、`src/renderer/src/components/activity/thread-list/activity-thread-grouping.ts`、`src/shared/agent-status/presentation/agents-view-thread-filters.ts`。
- **什么时候提醒人**：`src/renderer/src/attention/agent-attention-policy.ts`、`src/renderer/src/attention/agent-attention-contract.ts`。未读有原因，看见了自动算读过，帮手做完只告诉叫它的那个。
- **状态从各个 agent 汇总，没有证据的结束写成“未确认”**：`src/shared/worktree/row-display/worktree-status-rollup.ts`、`src/shared/agent-status/contracts/agent-status-types.ts`。
- **一串工具调用说成一句话，一轮的改动合在一起**：`src/shared/native-chat/tools/native-chat-tool-run-sentence.ts`、`src/renderer/src/components/native-chat/conversation/turns/NativeChatWorkingStatus.tsx`、`src/renderer/src/components/native-chat/tools/diffs/NativeChatTurnDiffRollup.tsx`。
- **等人答复时占住输入框，答完留一行**：`src/renderer/src/components/native-chat/prompts/NativeChatApprovalCard.tsx`、`src/renderer/src/components/native-chat/prompts/NativeChatResolutionReceipt.tsx`。
- **输入框的工具条、排队的话和中途插话**：`src/renderer/src/components/native-chat/composer/controls/NativeChatComposerToolbar.tsx`、`src/renderer/src/components/native-chat/queue/`。
- **模型的单子还在读、没读到、再试**：`src/renderer/src/components/agent/agent-launch-picker-acquisition.ts`，换了账号时收走旧的、不听过期的答复也在这里；说的话在 `src/renderer/src/components/agent/agent-launch-setup-option-rows.ts` 的 `agentLaunchSetupCatalogState`，同一个文件的 `agentLaunchSetupModelRows` 把没有列出来的那一个补成一行。有单子时重新读的按钮是 `src/renderer/src/components/agent/AgentPickerRefreshModelsButton.tsx`。
- **选 agent、模型和力度**：选中的那一个还没说有哪几档力度时再问一次，在 `src/renderer/src/components/agent/agent-launch-setup-state.ts`；力度谁轻谁重在 `src/shared/agent-session/options/view/effort-level-order.ts`，选的那一档模型没有时怎么算在 `src/shared/agent-session/options/reconciliation/structured-agent-session-effective-effort.ts`；在做的对话设不了“默认”，用实际的那一档代替，在 `src/renderer/src/components/native-chat/session/options/controls/native-chat-harness-switcher-options.ts`；选完以后焦点回到输入框，在 `src/renderer/src/components/native-chat/composer/focus/native-chat-picker-focus-return.ts`；画出来的是 `src/renderer/src/components/agent/AgentLaunchPicker.tsx`、`src/renderer/src/components/agent/agent-picker-search-rows.tsx`、`src/renderer/src/components/agent/AgentPickerAgentRail.tsx`、`src/renderer/src/components/agent/AgentLaunchEffortColumn.tsx`。
- **各家的图标**：`src/renderer/src/components/agent/icons/AgentIcon.tsx`。道衍没有用：MIT 只管 Orca 自己的代码，图标是各家的商标，OpenAI 和 GitHub 都写明要先得到许可。窗口里用字写是哪一家。
- **长对话边上的跳转刻度**：`src/renderer/src/components/native-chat/viewport/rail/`。
- **工作副本的建立、删除和清理**：`src/main/workspaces/removal/worktree-trash.ts`、`src/main/git/worktrees/removal/worktree-at-risk-local-files.ts`、`src/main/workspaces/creation/preparation/worktree-create-preparation-pool.ts`、`src/shared/workspace-cleanup/workspace-cleanup-policy.ts`。先改名挪开再在后台删，崩溃后接着删，删前列出只在这里有的文件。
- **把对某几行的意见、失败的检查交给 agent**：`src/shared/file-review/diff-comments-format.ts`、`src/shared/source-control/checks/pr-checks-fix-prompt.ts`。

## 定时、事件和多 agent 协作

- **定时的活，先查一下，错过了宽限多久**：`src/shared/automations/automation-definition.ts`、`src/main/automations/automation-due-runs.ts`、`src/main/automations/dispatch/precheck-runner.ts`、`src/shared/automations/scheduling/`。
- **由事件开始的活**见 `src/shared/automation-event-triggers.ts`、`src/main/automations/automation-event-prompt.ts`。Telegram 和飞书群消息可在本机触发，命令的选项见 `src/cli/automations/automation-trigger-options.ts`。要经云端中转的在 `src/main/connector-cloud/`。
- **会议室**里紧跟中文的点名由 `src/shared/bots/groups/bot-group-mention-starts.ts` 识别。迟到的答复由 `src/main/bots/groups/bot-group-late-answer.ts` 另起一行，原问题留一个占位。把伙伴的新设置同步到家里的对话和会议室席位见 `src/main/bots/chats/bot-launch-sync.ts`。
- **派出去的帮手**已经交差才收到答复，见 `src/main/runtime/orchestration/db/dispatch-context/answered-worker-continuation.ts`。它自己又请了帮手，未读消息归谁，见 `src/main/runtime/orchestration/db/messages/helper-mailbox-hand-back.ts`。
- **没什么可说就不发**：`src/shared/bot-quiet-result.ts`。
- **bot 的模板和打包**：`src/shared/bots/create/bot-templates.ts`、`src/main/bots/create/bot-template-create.ts`、`src/shared/bots/sharing/bot-package.ts`、`src/renderer/src/components/bots/templates/BotTemplateDetail.tsx`。
- **bot 的做事方式写在开头**：`src/main/bots/turns/bot-preamble.ts`。
- **谁能找 bot、混着来的要求按谁算**：`src/shared/bots/access/bot-access-request.ts`、`src/main/bots/access/bot-access-host.ts`、`src/main/bots/access/bot-request-askers-of.ts`。
- **从聊天软件找 bot** 的说明在 `docs/connectors/`，两家在 `src/main/telegram/`、`src/main/lark/`，共用的在 `src/main/local-connectors/`、`src/main/external-conversations/`，窗口里一步步带人接的在 `src/renderer/src/components/bots/telegram/`、`src/renderer/src/components/bots/lark/`。
- **bot 记下的话是谁说的**：`src/shared/bots/turns/bot-memory-source.ts`、`src/main/bots/soul-memory/bot-turn-end-memory.ts`。
- **编排：一轮活、任务、派发、来信、嵌套几层**：`src/main/runtime/orchestration/`、`src/cli/orchestration/`、`src/shared/orchestration/workers/nested-worker-depth.ts`。

## 设置和其余

- **设置一页，一个搜索框搜全部**：`src/renderer/src/components/settings/search/`、`src/renderer/src/components/settings/navigation/`。
- **agent 干活时不让电脑睡**：`src/renderer/src/components/settings/agents/behavior/AgentAwakeSetting.tsx`。
- **MCP 服务一份名单，按 agent 和地方选用**：`src/renderer/src/components/settings/mcp-servers/McpServersPane.tsx`、`src/renderer/src/components/settings/mcp-servers/McpServerWorkspacesGroup.tsx`。
- **每个 agent 的命令、参数和环境变量**：`src/renderer/src/components/settings/agents/launch/AgentCatalogRow.tsx`。
- **通知分类，窗口在前面时不响**：`src/renderer/src/components/settings/notifications/NotificationsPane.tsx`。
- **第一次使用的引导**：`src/renderer/src/components/setup-guide/`。
- **用假语言找漏翻和截断的字**：`src/shared/i18n/pseudo-localization.ts`。
- **内置浏览器**：`src/main/browser/`、`src/renderer/src/components/browser-pane/`。agent 的命令在 `src/main/runtime/browser/`，教它怎么用的在 `src/cli/skills/guides/orca-cli/references/browser.md`。没有窗口时怎么开网页在 `src/main/browser/backends/`，后台把命令交给桌面做的在 `src/main/runtime/desktop-browser-bridge/`。重载和导航在 `src/main/browser/guest-lifecycle/manager/navigation/`，本地文件的读取限制见 `src/main/browser/sessions/partition-policies/browser-session-file-protocol-guard.ts`。
- **点别的软件**：`src/main/computer/`，从 `computer-provider-lifecycle.ts` 进，Windows 和 Linux 还要分别带上 `native/computer-use-windows/runtime.ps1` 和 `native/computer-use-linux/runtime.py`，教 agent 怎么用的在 `src/cli/skills/guides/orca-computer-use.md`。
- **颜色、字号和样式说明**：`src/renderer/src/assets/main.css`、`docs/STYLEGUIDE.md`。
- **仓库里套着的仓库、每份副本占多少盘**：`src/main/project-groups/`、`src/main/workspaces/space-analysis/`。Orca 不分析仓库之间的依赖。

## 活儿在哪里跑（Windows 和 WSL）

- **文件归谁，程序由谁启动**：`src/shared/execution-host/project-runtime-preference.ts`、`docs/site/content/docs/wsl-hosts.mdx`。一种是程序在 WSL 里跑、Windows 盘上的 git 仍由 Windows 做，另一种是全放进一个 WSL 2。
- **WSL 的命令行、登录外壳和路径**：`src/shared/shell/wsl/wsl-login-shell-command.ts`、`src/shared/file-access/wsl-paths.ts`、`src/main/claude-accounts/profiles/wsl/claude-profile-wsl-paths.ts`、`src/main/wsl/filesystem/wsl-guest-windows-drive-path.ts`。
- **受管的对话要在本地放置，走不通时建议什么**：`src/main/provider-process/supervised-provider-child-location.ts`、`src/main/agent-launch/agent-launch-wsl-host-recovery.ts`、`src/shared/wsl-move/wsl-move-rollout-stage.ts`、`src/main/wsl/orcad/wsl-orcad-stdio-bridge.ts`。
- **一个文件夹和一个 git 项目为什么区别对待**：`src/main/runtime/repositories/windows-drive-folder-exemption.ts`。
- **人在哪一处登录过**：`src/renderer/src/components/onboarding/AgentStep.tsx`。在终端里查得到，不等于别处也能用，要在启动的那个环境里查。
- **什么可以叫醒停着的 WSL**：`src/main/wsl/discovery/wsl-background-exec-gate.ts`、`src/main/wsl/host-lifecycle/wsl-host-launch-connect.ts`。启动时只连已经在跑的，停着的等人来叫。

## 换一个 agent 接手

- **哪些已经做过**：`src/main/external-conversations/external-conversation-delivery-receipts.ts` 认得出重复的送达，也说得出中断的那次结果不明。`src/main/runtime/orchestration/db/attempt-outcome-projection.ts` 把“没有证据”单列出来。
- **同一段会话里换厂家**时，`src/main/native-chat/agent-session-wire/operations/` 里 `structured-agent-session-queued-target-*.ts` 让选择跟着一句话排队，`structured-agent-session-provider-switch-owed-work.ts` 判断原来那家还欠不欠活，`structured-agent-session-provider-switch-commit.ts` 执行切换，`structured-agent-session-provider-handoff.ts` 写给接手的那段摘录。许可见 `src/shared/agent-launch/permissions/agent-chat-switch-permission.ts`。换完、下一家启动以前会叫一次会话主机的 `onProviderSwitched`。换到一半的状态存在会话记录的 `providerHandoff` 上，下一家接了第一句话才清掉，见 `src/main/runtime/agent-session/records/agent-session-record-provider-switch.ts`。
- **等上一家收尾**时，已取消的后台命令不再等唤醒通知，取消子 agent 仍要等，见 `src/main/native-chat/agent-session-wire/recovery/structured-agent-session-outgrown-child.ts`。程序占了位还没起来时，会话记录不收改动，报 `agent_session_ownership_unknown`。起到一半被停下的，程序没了才还位，`host.reads.startAttemptsEnded` 等到它还完。
- **开着的会话怎么知道说明改了**：会话主机的 `turnContext`（`src/main/native-chat/agent-session-wire/structured-agent-session-turn-context.ts`）在人的话前面补上，记着这一家的这段前情里已经有哪一份。每次把开头一轮的话递给 agent 以前都会叫它，叫完才核对许可（`delivery/structured-agent-session-fresh-input-admission.ts`），所以也是最后还能改许可的地方。
- **正做着时改许可**：`src/main/native-chat/agent-session-wire/options/structured-agent-session-permission-notice.ts` 在会话里留一条“从下一句起用”，改回去就撤掉。下一句递出去时换一个程序，手上那一轮就此打断，记成 `interrupted`。
- **下一个打不打得开材料**：`src/main/native-chat/agent-session-wire/recovery/structured-agent-session-continuation-context.ts` 把对话文件的路径换成接手那边能用的。文件里不一定是全文：`src/main/native-chat/agent-session-journal/output/journal-tool-output-cap.ts` 在存的时候就把超过 64 KB 的工具结果去掉中间。
- **还有谁在跑**：`src/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-process-client.ts` 说明为什么过早结束启动器会留下没人管的程序，`src/main/provider-process/provider-group-orphan-guard.ts` 分得清“没有了”“结束了”和“查不出”。
