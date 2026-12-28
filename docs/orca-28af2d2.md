# Orca 换版清单

从 `5da85da145` 到 `28af2d23998` 共 1,883 笔提交。下表选出道衍能用的变化，路径从 `refs/orca/` 算起。**已随后台带入**表示道衍已有调用入口。**另接**表示还要给窗口、插件或打包加入口。测试用的是本机替身，未登录外部服务。

| 用在哪 | 这次的变化和源码位置 | 道衍现状 |
| --- | --- | --- |
| 窗口选厂家 | 新增 MiniMax Code、ZCode，Muse Code 改走 MSP。名单在 `src/main/agent-acp/acp-launch-registry.ts` 和 `src/main/runtime/agent-session/installation/structured-agent-runtime-metadata.ts` | **已随后台带入**。窗口读同一份名单，共 28 种。Muse 多账号要另接 |
| 对话 | Hermes 能报告委派给子 agent 的工作。停掉 Claude 的后台命令后，排队换厂家的请求可以继续。见 `src/main/acp/acp-dialects/hermes-child-sessions.ts`、`src/main/native-chat/agent-session-wire/recovery/structured-agent-session-outgrown-child.ts` | **已随后台带入** |
| 附件 | Claude 能读全部附件，只把最近 32 个附件目录列为工作目录，避免大量附件拖垮命令。见 `src/main/claude/structured/permissions/claude-attachment-folder-grant.ts` | **已随后台带入**。另保留人选的项目目录 |
| 窗口看图、审批 | 看图时就地写编号批注，从清单跳到标记。审批卡有独立回复栏。见 `src/renderer/src/components/native-chat/media/notes/`、`src/renderer/src/components/native-chat/prompts/NativeChatApprovalCard.tsx` | **另接**。这两处属于 Orca 的窗口 |
| 伙伴记忆 | 整理时对照自己的技能，超额的新事实留到下次再读。撤销整理时保护原先就有的行。见 `src/main/bots/soul-memory/` 的 `bot-memory-tidy-up-skills.ts`、`bot-memory-tidy-up-completion.ts` 和 `bot-memory-record.ts` | **用上一条**。道衍夜里只做梦，不碰随身那一页：一夜看不完的，照“留到下次”的办法下一次接着看。对照技能和保护原有的行是为改那一页准备的，用不着 |
| 伙伴在手机上 | Telegram、飞书可用文字回答单个开放问题或允许自由输入的多选题。发出的文件可留在原对话。见 `src/main/external-conversations/connector-typed-answer.ts`、`src/main/bots/connectors/bot-note-sent-files.ts` | 插件打开后**已随后台带入**。同名的两位打字回答时，也用请进来时的名字。窗口要把发件记录画成可打开的文件，还要接 `src/shared/bots/connectors/bot-sent-files.ts` |
| 群消息触发定时工作 | Telegram、飞书群消息可以触发任务，在原话题答复。Telegram 也可以向有权限的群发话。见 `src/main/local-connectors/message-triggers.ts`、`src/cli/automations/automation-trigger-options.ts`、`src/main/telegram/telegram-actions.ts` | 打开相应插件后，伙伴的命令**已随后台带入**。窗口编辑群消息触发条件要另接 |
| 派活 | 帮手正常交差后才收到问题的答案，有条件地接着做。帮手再请人时，未读消息仍归原来的收件人。帮手交差时写出它做的文件的完整路径。见 `src/main/runtime/orchestration/db/dispatch-context/answered-worker-continuation.ts`、`src/main/runtime/orchestration/db/messages/helper-mailbox-hand-back.ts`、`src/main/runtime/orchestration/workers/launch/worker-dispatch-preamble.ts` | **已随后台带入**。派给谁仍问内核。窗口照写出来的路径认一份文件是哪段对话做的 |
| 从任务开对话 | 把 GitHub、GitLab、Linear 或 Jira 上的一件事直接交给伙伴开新对话。见 `src/renderer/src/components/bots/send-to-bot/` | **另接**。道衍要有对应的任务来源和操作入口 |
| 会议室 | 中文后紧接的 `@名字` 能点到人。保存伙伴的新厂家时，同步已有席位。迟到的答复可另起一行并带上原问题。见 `src/shared/bots/groups/bot-group-mention-starts.ts`、`src/main/bots/chats/bot-launch-sync.ts`、`src/main/bots/groups/bot-group-late-answer.ts` | **已随后台带入**。道衍能读新行，伙伴记得迟到的那句答的是哪一句。点击引文跳回原问题要另接 |
| 账号 | 自动换号跟卡片顺序一致，报全用完前再查其余账号，恢复前跳过因限额拒绝过同一条消息的账号。见 `src/main/providers/accounts/` 的 `next-account-resolution.ts`、`automatic-account-switch.ts`、`account-refusals.ts` | **已随后台带入**。没有手排顺序时，按最近更新的账号优先 |
| 提前恢复额度 | `src/main/runtime/rpc/methods/accounts/claude-reset-grant-method.ts` 只为旧客户端保留，固定答 `unavailable` | **已调整**。Claude 改在它的网页上恢复。道衍仍能给在用的 Codex 账号恢复 |
| 浏览器 | 重载会等到目标页面就绪，关闭标签即停止等候。按 URL 查 Cookie，限制本地文件可加载的资源。见 `src/main/browser/guest-lifecycle/manager/navigation/`、`src/main/browser/cookies/browser-cookie-get-by-url.ts`、`src/main/browser/sessions/partition-policies/browser-session-file-protocol-guard.ts` | “上网页”插件打开后**已随窗口带入**：网页开在道衍的窗口里，用的是同一份浏览器。顶替的四个文件都还要：它没有窗口时，网页仍画在看不见的地方 |
| 电脑操作 | Windows、Linux 优先按应用名匹配窗口，Linux 在发送前拒绝未知按键。见 `native/computer-use-windows/runtime.ps1`、`native/computer-use-linux/runtime.py` | “点别的软件”插件打开后，Windows **已随后台带入**，脚本放在后台旁边。Linux 的没有带。它的命令仍不说是哪段对话在用，这一处照旧顶替 |
