# 每个系统用哪一家的

核对的是 Orca `28af2d23998` 和 DeepSeek harness `e018ed8`。见[这次换版带来的变化](../../docs/orca-28af2d2.md)。

“把握”一栏说的是核实到哪一步：

- **在用**：已经引用，`apps/host` 的测试在跑，或者窗口里在用。
- **能打包**：入口真的打包过一遍，量过大小，确认没有牵进 `electron`；还没有运行。
- **读过**：只看了源码。

Orca 的后台整个打包进来，用它自己的 `backend/core-runtime.ts` 起在 `apps/host` 的进程里，窗口照它自己的窗口那样问它。所以“用 Orca 的”这张表里，写“在用”的不再一样一样接，只说入口在哪、哪里动过。Orca 的入口都在 `refs/orca/src/main/` 下，DeepSeek harness 的都在 `refs/deepseek-harness/` 下。

## 用 Orca 的

| 系统 | 入口 | 为什么选它，两家差在哪 | 把握 |
| --- | --- | --- | --- |
| 整个后台 | `backend/core-runtime.ts`、`runtime/client/desktop-renderer-runtime-capabilities.ts` | 后台单独一个进程，按 Orca 桌面窗口的身份和能力调用 RPC。这一版在 Windows 上打包约 1.85 万个源文件，108.5 MB。DeepSeek harness 的 Host 架在 Cordis 上 | 在用 |
| 会议室 | `bots/groups/` | 它的群聊：几位各有自己的对话，答复里 `@名字` 叫醒那一位，按停，在座的都停，它们请来的帮手接着做完。谁接话先问内核。DeepSeek harness 没有 | 在用 |
| 派活、问话、请帮手 | `runtime/orchestration/`，agent 用 `orca` 命令 | 每句话都写进它的留言表，帮手干完叫醒派它的那一位。交给谁、什么时候开始先问内核。DeepSeek harness 的只管它自己的 agent | 在用 |
| 伙伴 | `bots/` | 它的 bot：家、性子、随身的一页、几段对话、夜里什么时候开始、手上的事和要人决定的问题。开头那段话前面加几句，夜里问的换成灵台的做梦、默认关、由谁来做能选，写页面还是它的；两边说过的话和经历存在灵台 | 在用 |
| 接各家 agent | `runtime/agent-session/installation/structured-agent-session-runtime.ts` | 会话主机登记了 28 种 agent，其中 23 种走 ACP。道衍从同目录的 `structured-agent-runtime-metadata.ts` 读名单。DeepSeek harness 也有 ACP、Claude、Codex 三个客户端，但只跑一次就结束，许可由写死的规则回答，不问人 | 在用 |
| 会话和历史 | 同上 | 随会话主机一起来，存在 SQLite 里。DeepSeek harness 的存法绑在它自己的事件格式上 | 在用 |
| 许可和问话 | 随会话主机；各家的模式在 `../shared/agent-launch/permissions/` | 每家 agent 自己的许可模式都对上了。人没有选过时用哪一档，也读它的设置 `../shared/settings/default-native-chat-settings.ts`。DeepSeek harness 的许可服务只认它自己的会话；它的预设（`packages/interaction/permission-presets`）把“在哪能动”和“问不问”配成一档，人只看见一个选择，道衍各档的说明照这个写法 | 在用 |
| 退回 | 随会话主机；存点在 `native-chat/checkpoints/` | 每轮开始前用 git 存一个点，写在项目仓库的 `refs/orca/checkpoints` 下，退回时对话和文件可以分开退。它退之前只问文件退不退，不说会动哪些，这一步是道衍加的：用它存点的函数把现在也存一份，两份一比。退到一半断了的，它记着、留着点，但不说也不接着退，道衍拿它记的问人，再用它的函数把文件退回去。DeepSeek harness 里没找到 | 在用 |
| 删除对话 | `native-chat/chat-deletion/orca-chat-delete.ts` | 停下 agent，记录、文件和回退点一起删。整个后台都交给了它，所以它自己查得到是不是哪位伙伴的 | 在用 |
| 账号 | `orcad/account-launch/orcad-account-services.ts` | Claude 和 Codex 的多账号、登录、切换、各自的目录、共用对话记录，按 Orca 自己不带窗口的那套来装。DeepSeek harness 只有 DeepSeek 自己的账号 | 在用 |
| 登录 | `claude-accounts/sign-in/claude-pasted-code-login.ts`、`codex-accounts/service.ts` | 用它给没有屏幕的服务器准备的那条：登录在后台进行，网址和码交出来，由窗口显示。Windows 上它把这条关了，改开命令行窗口：Claude 的换个接法就能走，Codex 的只能[顶替一个文件](README.md#换掉它们的某个文件)。DeepSeek harness 没有 | 在用 |
| 各家的程序：装、登录、更新 | `../shared/agent-session/lifecycle/launch/agent-session-setup-commands.ts`、`agent-cli-update/`、`agent-launch/preflight/` | 装了哪几家，怎么装，怎么登，有没有新版（`preflight.installedAgents`、`agentCliUpdate.*`）。Windows 上的更新它多半只给一行命令，由人来跑。DeepSeek harness 没有 | 在用 |
| 代理 | `../shared/network/network-proxy.ts` | 设置里一个地址，它启动的程序和自己去问的都走。后台用 `setNetworkProxySettingsSource` 让登录也能读到设置，用 `setMainHttpClient` 接上它自己发的请求。给 Git 和 curl 的 HTTP、HTTPS 代理地址带上默认端口。飞书的长连接只认 HTTP 代理 | 在用 |
| 额度 | `rate-limits/service/rate-limit-service.ts` | 正在用的账号约 15 分钟查一次。道衍开了 Claude 和 Codex 两家。Codex 可以在这里提前恢复额度，Claude 要到它的网页上恢复 | 在用 |
| 用完了换账号、等恢复 | `runtime/agent-session/agent-usage-limits-part.ts`、`providers/accounts/next-account-resolution.ts` | 后台从 `runtime.parts.usageLimits` 取换号服务。照人排的先后换，没排过按账号最近更新的时间从新到旧。停用、拿掉和卡上的“下一个”都问同一个入口。都用完就等到恢复，后台重开也还在等 | 在用 |
| 用量统计 | `usage/host-usage-analytics.ts` | 从各家程序的对话文件里数令牌，照公开标价估费用，另起一个线程数。它读的是主目录，道衍打包时让它改读自己的，[见这里](README.md#换掉它们的某个文件)。DeepSeek harness 没有 | 在用 |
| 文件夹和 git | `runtime/repositories/`、`git/` | 一个文件夹就是一个项目，加的时候说明是仓库还是普通文件夹，两种都能开对话。仓库里改了什么问它的 `git.status`，和要合回去的分支比用 `git.branchCompare`，副本用 `worktree.list`、`worktree.rm`，删之前问 `git.atRiskLocalFiles` 有没有别处没有的文件，合入请求问 `hostedReview.forBranch`（要 `gh`）。它的“副本开好先跑一条命令”只在终端里跑，我们没有终端，用不上。普通文件夹里改了什么它不说，道衍自己看文件的时间（`apps/host/src/changed.ts`）。DeepSeek harness 的要先备好六个 Cordis 服务 | 在用 |
| 终端 | `providers/local-pty/local-pty-provider.ts` | 能在我们的进程里直接跑，不必起守护进程，代价是后台重启后终端不在了。DeepSeek harness 的也用 `node-pty`，但要 Cordis | 能打包 |
| 人的 shell 里才有的 PATH | `shell-environment/hydrate-shell-path.ts` | 启动时运行一次人的 shell，只并进 PATH。它还能把整份环境带进来，道衍不用那一半，配置里的变量会把账号的目录指到别处。DeepSeek harness 在 Windows 上不读，在别处取整份环境 | 在用 |
| 设置 | `persistence/profile-state/startup/profile-state-startup-authority.ts` | 随后台一起来，在 `state/profiles`。道衍自己的设置另放 | 在用 |
| 给会话带 MCP 工具 | `mcp-servers/session-mcp-tools.ts` | 随后台一起来。道衍自己的是灵台的那几个，每段对话各带一份（`apps/host/src/tools.ts`）：项目记忆的五个，伙伴翻自己记忆的六个，和去问别的项目的一个；问同事用 `orca` 命令。人自己的 MCP 服务名单还没接到窗口 | 在用 |
| 一轮的答复 | `../shared/structured-agent-session-send-turn.ts`、`../shared/agent-session/requests/structured-agent-session-turn-reply.ts` | 说得出哪句话由哪一轮答的、最后说了什么，也分得出一句是答复还是边做边说。中途插话各家做法不同，也由会话主机处理 | 在用 |
| 有哪些模型 | `native-chat/agent-model-catalog/`，随会话主机 | 启动各家的程序去问，记住答案，按账号分开，下次打开先给上次的。没读到就隔 30 秒、一分钟地往后歇，人按重新读取时不歇。答的那一份从哪来，它自己说：`origin` 是 `unknown` 就是没读到。有几家只说得出正在跑的那一个模型有哪几档力度，带着 `selectedModel` 问，它就为那一个再去看。力度谁轻谁重用它的 `effort-level-order.ts`。窗口等着读完，用它的 `joinHostModelListingWait`。DeepSeek harness 列的是它自己的 agent 能调用的，不问别家的 | 在用 |
| 排着的话 | `native-chat/agent-session-wire/delivery/` | 干活时说的先排着，停下、失败或重启后还没送的退回给人。会议室里的由它的群聊管 | 在用 |
| 技能 | `skills/discovery/skill-native-discovery.ts` | 认得各家的技能目录 | 能打包 |
| 外接工具 | `mcp-servers/`、`bots/tools/` | 一份单子大家共用，`mcpServers.*` 加、去、登录、试连、定给哪几家和哪几个项目；伙伴自己的在 `bots.tools.*`。写进别家配置文件的那条路（`agentFiles`）不用，那是人自己的文件 | 在用 |
| 技能 | `bots/skills/` | `bots.skillProjects.scan` 看伙伴自己写的和项目自带的，`skillProjects` 定带上哪几个项目的 | 在用 |
| 四处看看、夜里做梦 | `bots/look-around/`、`bots/soul-memory/` | `bots.update` 的 `lookAround`、`tidyUp`，想到的在 `bots.activity` 的 `upNext` | 在用 |
| 搜说过的话 | 不用它的 `ai-vault-search/` | 按空格切词，认不出中文；备索引时扫主目录里各家的全部对话。改在它的账本里直接找（`apps/host/src/search.ts`） | 在用 |
| 让 agent 点别的软件 | `computer/` | 随后台一起来，由 `packages/plugins` 里的一个插件打开，没打开就答不能用。Windows 上靠 `native/computer-use-windows/runtime.ps1`，打包时放在后台旁边，0.2 MB。用真的 Claude 操作过一个小窗口；Linux 要 `native/computer-use-linux/runtime.py`，Mac 要它的原生程序，都没有带。DeepSeek harness 的要 Cordis | 在用 |
| 让 agent 上网页 | `browser/`、`runtime/browser/commands/browser-commands.ts` | 它桌面版的那一套，装进道衍窗口的主进程，不用它给没有窗口的服务器准备的那条（`orcad/browser-providers/`）：那条要这台电脑上装着 Orca 或 Chromium。后台把命令原样交给窗口，答的、错的都是它自己的。操作网页用它选的 `agent-browser`，22.7 MB，连引擎一共 29 MB，第一次开网页时才载入。DeepSeek harness 有好几种接法，都要 Cordis | 在用 |
| 定时 | `automations/automation-service.ts` | 随后台一起来，伙伴用 `orca` 命令能给自己约时间，窗口的“定时”一页看、停、改、删、现在就跑。下一次在几点也问它的 `nextAutomationOccurrenceAfter`，不另算。停一次没有现成的：`automation.cancelRun` 只把记录写成结束，`agentSession.cancel` 停的是整段对话，道衍认出那一次是哪一轮，再停那一轮（`apps/host/src/times.ts`）。它认 cron 和几种重复规则，一天几个时刻的分钟得一样。DeepSeek harness 的要先备好四个 Cordis 服务 | 在用 |
| 搜索对话 | `ai-vault-search/session-search-in-process-service.ts` | 能搜各家 agent 留下的对话。DeepSeek harness 的搜索还在实验，是给 agent 用的工具 | 能打包 |
| 给对话起名字 | `runtime/agent-session/naming/` | 照会话的账号另外启动一次那一家的程序，只为起名。道衍只多说一句：用第一句话的语言 | 在用 |
| 换模型、力度、许可 | 随会话主机；提示在 `../shared/native-chat/transcript/notices/agent-permission-next-message-notice.ts` | 会话开着就能换，不用重开。正在做的一轮照原来的做完，它在会话里留一条提示，道衍的窗口认出来照着显示。DeepSeek harness 的只管它自己的 agent | 在用 |
| 换厂家 | 随会话主机；在 `native-chat/agent-session-wire/operations/` | 同一段会话里换，等原来那家没有活了才换，换的那一刻许可只会变紧，写给接手那一家的摘录也是它的，最多 36,000 字。DeepSeek harness 没有 | 在用 |
| 话前面带的 | 随会话主机的 `turnContext` | 它记着 agent 听过哪一份，变了才补上。道衍在这里加三样：没有 git 的文件夹里别盖原件；这个项目的规矩和记得的，换了一家、退回或压缩以后再说一遍，听过哪一份照它的办法认；伙伴想起来的、旁听到的 | 在用 |
| 上下文用了多少 | 随会话主机 | 各家报多少就有多少，Claude 有分项 | 在用 |
| 后台的命令、派出去的下手 | 随会话主机；记在 `agent-hooks/server/agent-hook-server.ts` | 记的这一处是它收各家钩子的服务，这里只用来记，不启动，也不监听端口 | 在用 |
| 读懂工具调用 | `../shared/native-chat/tools/`、`../shared/native-chat/input/task-lists/` | 各家给工具起的名字归成几类，从参数和结果里认出改了哪几行，和它自己列的步骤。都是不碰 Node 的函数，窗口的页面直接用。DeepSeek harness 的只认它自己的工具 | 在用 |
| 读一个文件 | `filesystem/local-file-io/local-regular-file-read.ts` | 只打开真的文件，读到上限就停。认 Word、Excel、PDF 用道衍自己的 `packages/documents` | 在用 |
| 搜文件 | `ripgrep/bundled-ripgrep-text-search.ts` | 输入框里打 `@` 就是它。要带上 `rg` 程序，打包时一起放好 | 在用 |
| 看着文件变 | `filesystem/watcher-process/parcel-watcher-process.ts` | 会另起一个进程 | 能打包 |
| 附件 | `native-chat/agent-session-attachments/`、`claude/structured/permissions/claude-attachment-folder-grant.ts` | 按对话清理。Claude 可以读这段对话的所有附件，最多把最近的 32 个附件目录当作工作目录。道衍另加人指定的项目目录 | 在用 |
| 飞书、Telegram | `lark/lark-host-service.ts`、`telegram/telegram-host-service.ts` | 随后台一起来，各由 `packages/plugins` 里的一个插件打开，没打开时什么都不装载。直接连对方，插件问 `bots.telegram.*`、`bots.lark.*`，主动说话用 `connector.postOwner`，定时的结果用 `resultsTo: 'owner'`。道衍改了几处：开不开、来处怎么标、别人点的头写下是谁、话里提到 Orca 的地方、代理。测试用它自己的假服务器。Orca 的 Slack、Linear、GitHub 要经过它自己的云，不用。DeepSeek harness 没有 Telegram | 在用，没有接过真的账号 |
| SSH、WSL | `ssh/connection/ssh-connection-manager.ts` | 远端要装它的服务端，等真要用时再定 | 能打包 |
| 语音 | `speech/stt-service.ts` | 会下载模型，另起一个进程 | 能打包 |
| 一个目录只许一个后台 | `orcad/instance-lock/orcad-instance-lock.ts` | 前一个被强行结束的，后来的可以接手。DeepSeek harness 只管窗口不重复打开 | 在用 |
| 后台结束时带走它启动的程序 | `windows/windows-host-job.ts`、`windows/windows-process-tree-identity.ts` | 用 Windows 的作业对象，被强行结束时也有效。一次管住整个后台。正常关时用后一个先结束还在的，免得起它们的线程等着退不了；它按启动时刻核对，不会错杀后来用了同一个编号的。DeepSeek harness 的是给每个子程序单独建一个，要多带一个原生包 | 在用 |

## 用 DeepSeek harness 的

| 系统 | 入口 | 为什么选它，两家差在哪 | 把握 |
| --- | --- | --- | --- |
| 截短一段字 | `packages/util/output-retention/src/index.ts` | 不会断在一个字的中间。Orca 的 `surrogate-safe-text-slice` 做同一件事，两家一样，用没有别的依赖的这一个 | 在用 |
| 窗口和后台说话 | `packages/sdk/protocol/src/transport.ts` | 一个类，没有依赖，走标准输入输出。Orca 的那套连着整个 runtime | 在用 |
| 语言服务（LSP） | `packages/lsp/lsp-stdio/src/instance.ts` | Orca 没有 | 能打包 |
| Office 文档 | `packages/document/office-kit/src/index.ts` | Orca 没有。要 Cordis | 能打包 |
| 取网页 | `packages/web/web-fetch-http/src/provider.ts` | Orca 没有单独的。构造时不要 Cordis | 能打包 |
| QQ | `vendor/im/adapter-qq` | Orca 没有。要 Cordis | 读过 |
| 企业微信、钉钉 | `packages/connector/wecom`、`packages/connector/dingtalk` | 装官方的命令行程序，再配上技能，不是聊天接入。Orca 没有 | 读过 |

## 两家都不合适

| 系统 | 为什么 | 怎么办 |
| --- | --- | --- |
| Electron 外壳 | 两家的主进程都和自己的整个产品连在一起 | 留在 `apps/desktop`，只学做法 |
| 插件 | Orca 的牵进 128 万行，还要 `electron`，能加的里面没有聊天软件；DeepSeek harness 的就是 Cordis | 自己写一层薄的，在 `packages/plugins`，一个文件两百来行。学了 Orca 的清单：全是数据，说清要用什么；学了 DeepSeek harness 的关法：登记过的一样样收回来，每个插件自己管自己怎么登录 |
| 自动更新 | 两家都连自己的服务器 | 不带 |
| 沙箱 | Orca 没有。DeepSeek harness 的 `packages/sandbox/sandbox-windows-acl` 里起不来 `node` 和 PowerShell，见下文 | 不接 |
| 检查命令里的变量是不是空的 | 两家都没有 | 不另写。选了“每次都问”，整条命令会先给人看 |

## 目录变量为空的删除命令，两家拦不拦得住

用来试的是 `rm -rf "$BUILD_DIR"/*`，变量是空的，于是从根目录删起。

| | 结果 |
| --- | --- |
| Orca，每次都问 | 不会自己拦。整条命令原样给人看，标出“可能改动”，人可以拒绝。不会提醒变量是空的 |
| Orca，完全放行 | **拦不住**，直接过去 |
| DeepSeek harness，看命令 | 没有这种检查 |
| DeepSeek harness 沙箱，目标在工作区外 | **拦住了**：Windows 报“拒绝访问”，文件还在 |
| DeepSeek harness 沙箱，目标在工作区里 | **拦不住**，照样删光 |

前两行试的是 Orca 自己的判断，道衍没有改过。沙箱只在临时目录里试过一次，不接：`node`、PowerShell 和 Git 自带的工具在它里面都起不来，agent 没法干活；它还会改项目目录的访问权限，而且不会改回来。

## 不带 Cordis

DeepSeek harness 的包架在它的插件框架 Cordis 上。道衍的后台里不启动它，只拿不需要它就能用的部分。

Cordis 本身很小，16 个文件、4,000 行。贵的是它的规矩：一个包开工前，要别的包先把服务摆好。定时任务要 agent、会话、存储和会话存盘四样，工作树要六样。引用一个，就得把它的会话那一套也搬进来，和 Orca 的后台并排跑，同一件事两个主人。

QQ 和 Office 只有它有，真要做的时候再单独看那一样。
