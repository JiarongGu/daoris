# 道衍后台

道衍唯一的后台：一个普通的 Node 进程，没有窗口。里面整个运行着 Orca 的后台，会话、接各家、账号、许可、换人接着做、群聊、派活、伙伴、文件夹和 git 都是它的，[引用](../../packages/refs/README.md)过来，不另起它的 `orcad`。道衍自己的只有五样：[内核](../../packages/kernel/README.md)定谁来做、什么时候做；[灵台](../../packages/character/README.md)记着伙伴的经历和项目里学到的；[插件](../../packages/plugins/README.md)想用才打开；登录在窗口里走完；所有东西都留在道衍自己的目录里。

```sh
npm run build -w @daoris/host     # 打包到 apps/host/dist
npm test -w @daoris/host          # 打包，再测打包好的那份
node apps/host/dist/main.js --data <放数据的目录，写绝对路径>
```

在 Windows 上第一次打包要编两个原生模块和一个 `orca` 命令，需要 Visual Studio 的 C++ 工具和 Python。编好会留着，它们的源码变了才重编。

## 怎么和它说话

标准输入输出上走 JSON-RPC，一行一条。它准备好时发来 `ready`；输入一关，或者输出没有人收了，它就停下 agent，存好，以退出码 0 退出。存盘最多等 15 秒，到时候还没存完就强行结束自己，说一句可能没存全，退出码不是 0。

存好以后，它先结束自己名下还在的程序，再让各个线程退，最多等 2 秒。先后不能反：在 Windows 上，线程往程序里写了东西又关了输入，那个程序不读也不退，线程就退不了。Orca 起程序的线程常常这样，例如另起一个 `claude` 去列斜杠命令。2 秒还退不了，只会是线程卡在原生代码里，它就发来 `heldUp`，`threads` 是哪几个线程，错误输出里也写一句，然后强行结束自己。这时退出码也不是 0，但东西都存好了，不算出错。

Orca 有的，照它自己的窗口问它的名字和参数，原样转过去，例如伙伴要人决定的事用 `bots.items.owner.list` 和 `bots.items.owner.comment`；道衍的另有名字。没有东西可答的答 `{}`，做不到的答一个写明原因的错误。类型在 [`src/actions.ts`](src/actions.ts)，窗口直接用它。

| 方法 | 参数 | 做什么 |
| --- | --- | --- |
| `orca.call` | `method`、`params` | 问 Orca 一件事，例如 `bots.groups.create`、`agentSession.history` |
| `orca.act` | `method`、`sessionId`、`fields` | 改一段对话，例如 `agentSession.create`、`send`、`cancel`、`setOption`。防重复的记号由后台补上 |
| `orca.follow`、`orca.leave` | `id`、`method`、`params`；`id` | 一直听一件事，说什么都以 `orca.told` 发来，带着这个 `id` |
| `room.say` | `groupId`、`text`、`to`，可省的 `threadId`、`picked`、`images`、`followUps` | 在会议室里说一句，或者在这一间另起的话头里。`to` 是人选的那几位，话里写了谁的名字都不改；`picked` 是写的时候从单子里点的几位，名字写在哪里都交到。都空着就看话里写的名字，再照排法 |
| `project.open` | `path` | 用一个文件夹，是不是仓库都行，答 `project` 和 `workspace`。用过的还是原来那一个 |
| `project.list` | 无 | 有哪些项目 `projects`，和给不归项目的事用的那一个 `home` |
| `project.change` | `project`，可省的 `name`、`rules`、`memory` | 起名，写规矩，定学到的存在哪：`daoris`、`documents` 或 `none`，见[下面](#项目里记得的) |
| `project.remembers`、`keep`、`takeBack` | `project`；加 `text`，可省的 `why`、`replaces`；加 `id`，可省的 `why` | 项目里记得的每一条，和不再算数的；记一条，或者改掉 `replaces` 那条；撤回一条 |
| `project.about` | `id`，可省的 `project`、`alone` | 这段对话或这间会议室做的是哪个项目。`alone` 是不带项目记得的。不写 `project` 就是不归哪个项目 |
| `project.remove` | `project` | 不再列出来，文件夹不动 |
| `makers.list`、`makers.models` | 无；`agent`，可省的 `model`、`waitForListing`、`relist` | 有哪几家；一家有哪些模型。单子怎么读、什么时候算没读到，都照 Orca：`listingInProgress` 是还在读，`unread` 是没读到，`unavailable` 是知道的原因 |
| `file.read`、`file.readOn`、`file.keep` | 见类型 | 读一个文件，超过 50 MB 不读；接着读还在写的；存下要跟话一起给的附件 |
| `talk.rewindCheckpoint`、`talk.rewind` | `sessionId`、`itemId` | 见[退回](#退回和删除) |
| `talk.changed` | `since`，可省的 `project`、`workspace`、`companions` | 从那时起，项目的文件夹（在副本里做的是那份副本）和这几位伙伴家里多了、改了哪些文件。仓库里是还没提交的，和从那时起提交了的，家里不算它自己的那几份（性子、记忆、技能）。看的是文件自己的时间，所以命令生成的、复制来的也在里面，不说是谁做的 |
| `talk.spent` | `sessionId` | 每一次回答用了多少令牌，哪一家、哪个模型、多大力度。只有 Claude 和 Codex 有 |
| `companion.list`、`add`、`change`、`remove` | 见类型 | 伙伴。拿掉一位，记得的一起没有，文件夹留着 |
| `companion.remembers`、`keep`、`takeBack` | `companion`；加 `text`，可省的 `why`、`replaces`；加 `id`，可省的 `why` | 记得的每一条，和不再算数的；让它记一条，或者改掉 `replaces` 那条；撤回一条 |
| `companion.listens` | `companion`、`to` | 旁听哪几处，写 `all` 是哪里的都听 |
| `plugin.list` | 无 | 有哪些插件，开着的现在怎样，窗口照着画。有变化时发来 `plugins.changed` |
| `plugin.open`、`close` | `plugin` | 打开，关掉。关掉时把它设好的全收回来，收不回来就说为什么，它还开着 |
| `plugin.press` | `plugin`、`does`，可省的 `on`、`with` | 人按了它画的一样东西，`with` 是填的字 |
| `tree.see` | `workspace` | 一个仓库文件夹现在的样子，起一个名字：里面全部内容的指纹（`tree`），加上分支和最后一次提交。只看，不动人暂存的 |
| `tree.commit` | `workspace`、`message`、`seen` | 把 `seen` 那一刻的全部提交。答 `committed`；从那以后有改动、换了分支就答 `moved`，什么都不做；git 不知道是谁在提交就答 `nobody` |
| `tree.send` | `workspace`、`seen`，可省的 `publish` | 推送 `seen` 那条分支。答 `sent`，换了分支或者又有提交就答 `moved` |
| `tree.sign` | `workspace`、`name`、`email` | 谁在这个仓库里提交。只写在这个仓库自己的设置里 |
| `time.stop` | `automation`、`run` | 停下定时的这一次，同一段对话里别的都不动：排着队的撤回来，正在做的停那一轮。答 `stopped`，还没开始答 `waiting`，已经不在做了答 `over` |
| `makers.command` | `agent`，`what`：`install`、`signIn` 或 `update` | 装那一家的程序、登录、更新，要在命令行里跑的一行（`line`）和它要的环境变量（`env`），设了代理就带着代理。没有的答空。Claude 和 Codex 的登录不在这里 |
| `makers.change` | `agent`，可省的 `program`、`args`、`env`、`usesComputer` | 用哪个程序启动那一家，`null` 是命令行里找得到的那一个；启动时另加什么参数、给什么环境变量，引号没关上的不收；许不许用这台电脑上本来的登录，从它下次启动起。Claude 和 Codex 不行，见[下面](#账号和登录) |
| `settings.read`、`change` | 无；可省的 `permissions`、`arrangement`、`proxy`、`visuals` | 大家默认能做什么，没点名时谁来做，经过哪个代理连各家（空的照系统的），和以后开的对话能不能在回答里画图。答的还有谁旁听哪里，每段对话做的是哪个项目，和升级时没带过来的（`left`） |

### 账号

Claude 和 Codex 可以各有几个账号。`agent` 写 `claude` 或 `codex`，`accountId` 从 `accounts.list` 里来。

| 方法 | 参数 | 做什么 |
| --- | --- | --- |
| `accounts.list` | 无 | 两家的账号，见下面 |
| `accounts.subscribe`、`unsubscribe` | 无 | 开始或停止收 `accounts.event`，里面的 `makers` 和 `accounts.list` 答的一样。开始时先答一份现在的 |
| `accounts.refresh` | 无 | 马上重读额度，答新的一份 |
| `accounts.add` | `agent` | 开始登录一个新的，马上答这次登录的 `id`。走到哪一步在 `accounts.event` 里说，见[下面](#账号和登录)。正在用的不变 |
| `accounts.signIn` | `agent`、`accountId` | 同样，重新登录这一个 |
| `accounts.signInBy` | `agent`、`way` | 换一种方式接着登：`page` 是网页自己回来，`code` 是用登录码 |
| `accounts.pasteCode` | `agent`、`code` | 把网页给的码交回去。`taken` 为 `false` 是这段码不全，或者是另一次登录的，可以再贴 |
| `accounts.cancelSignIn` | `agent` | 不登了，等它的程序退了、留下的目录删了才答 |
| `accounts.rename` | `agent`、`accountId`、`name` | 起名，`null` 去掉名字 |
| `accounts.order` | `agent`、`accountIds` | 排先后，要写全 |
| `accounts.select` | `agent`、`accountId` | 现在就用这一个。停用着的也就开了 |
| `accounts.enable` | `agent`、`accountId`、`on` | 参不参加。停用的不会自己换过去；正用着的停用时，换到写着 `next` 的那个。都没有余量时换到后面第一个登录着的，在那里等；一个都没有就不许停。同一家的改动一件一件做，所以几个一起停用时，后一件看得到前一件的结果 |
| `accounts.remove` | `agent`、`accountId` | 拿掉，连它的登录一起删。正用着它时，照停用那样先换到下一个。正给它重新登录的，那次登录也取消 |
| `accounts.reset` | `agent`、`accountId`、`id` | 用掉一次那一家送的“提前恢复”，`id` 在账号的 `resets` 里。答那一家怎么说：`reset` 是恢复了。Codex 只给正在用的那个账号 |

`accounts.list` 按家答，每家的 `accounts` 照人排的先后，正在登录时还有 `signIn`。一个账号有 `email`、`name`、`workspace`、`needsSignIn`、`selected`、`off`（停用着）、`next`（在用的用完就轮到它，由 Orca 说，真用完时换的也是它）、`limits`，用完了的还有 `usedUp.until`（什么时候恢复，说不准时是 `null`）。`sameAs` 是它和排在前面的哪一个其实是同一个账号，`was` 是重新登录时换了人、原来是谁，后台重开以后不再提。`limits` 是上一次读到的，没读过时没有：`session` 是 5 小时的，`weekly` 是一周的，各有 `usedPercent` 和 `resetsAt`；`status` 不是 `ok` 时 `why` 说是哪一种原因，`error` 是原话。

### 花费

| 方法 | 参数 | 做什么 |
| --- | --- | --- |
| `usage.read` | 可省的 `range`（`7d`、`30d`、`90d`、`all`，默认 `30d`）、`again` | 在道衍里做事用了多少，`makers` 里 Claude 和 Codex 各一份：每天的 `days`，每个模型的 `models`，几段对话 `conversations`，照公开标价估的美元 `cost`。`cost` 是 `null` 就是没有标价，`isPart` 是有的模型没算进去。`readAt` 是什么时候数到的；`error` 是这次没有数成，数还是 `readAt` 那时的，从来没数成过 `readAt` 就是 `null`。五分钟内不重数，`again` 为 `true` 时马上重数 |

时间都是 1970 年以来的毫秒数。

## 谁来做、什么时候做

Orca 里要定这件事的几处，打包时都换成先问一声内核，[清单](../../packages/refs/instead/list.ts)里前六行就是。默认的排法答的和 Orca 一样。

| 在哪 | 问什么 |
| --- | --- |
| 人在会议室里说一句 | 谁接话 |
| 一位在会议室里的答复点了别人的名 | 交给谁。谁也没点到的不问，那一轮就完了 |
| 一位用 `orca` 命令给另一位捎话、派活 | 给谁 |
| 一位用 `orca` 命令请帮手 | 用哪一家的 |
| 除了人，谁要让一位开始一轮 | 现在能不能开始 |
| agent 之间的每句话落笔时，和人对一位说话时 | 不问，只让旁听的听到 |

会议室里没点名的话该由谁答，是每间各选的，存在 Orca 的 `replyMode`：`all` 都答，`bot` 固定一位，`mentions` 点了名才答，用 `bots.groups.update` 改。Orca 新建时是第一位答，窗口建好就改成 `all`。内核的排法只在这几位里排：“谁闲谁做”是其中闲着的答，都在忙就都交给；“轮着来”是一次一位。固定了一位的还是那一位，点了名才答的还是谁也不答。

人点了名，或者在窗口里选了几位，总是他们做，排法改不了。`@everyone` 是在座的都点到。选了谁是跟着话一起交过来的，不从话里猜，所以话里引用一个名字不会送错人。排法出了错，或者说出一个不在场的，照平常的来，写进错误输出。加一种排法，只在 `packages/kernel` 的 `ARRANGEMENTS` 里加一个函数，和窗口里的一个名字。

旁听的在下次有人跟它说话时一起知道，最多最近 40 句。后台关掉就不留了。一句话只听到一次：信在寄出去落笔时才算说了，按实际收信的那段对话算，寄信、收信和在场的几位不再当旁听的给。派给帮手的活，等帮手真开了工才听到，没派成的不说。

## 会议室和派活

都是 Orca 的：会议室是它的群聊，一位的答复里写 `@名字` 就叫醒那一位；派活、问话、请帮手用它的 `orca` 命令，每个 agent 的 PATH 上都有。帮手干完，派它的那一位被叫醒，结果回到原来的会议室。按停，停的是会议室里的几位；它们已经请来的帮手接着做完，要停就到那个帮手的对话里停，这是 Orca 的做法。

怎么派、怎么避开别人正用着的文件夹，用 Orca 原来的那段交代：仓库另开一份副本，同一件事回去找原来的帮手。道衍只在前面加几句：它是谁；活不只是代码；不是仓库的文件夹没有副本，先看有没有人在里面做；只有人能定的，用 Orca 的事项来问；和它记得什么。

伙伴用事项来问的，窗口放进待办，人选了它就被叫醒接着做。窗口只显示事项上的题目，不显示别的留言，所以结果说在对话里。Orca 有三处叫它答在事项上：开场的规矩、叫醒它的那封信、`orca skills` 里事项那篇说明，都换成了这一种说法（`packages/refs/src/answer-here.ts`），Orca 换了说法打包就过不了。

每位伙伴在自己的家里（`state/bots/<名字>`）开对话。人在某个文件夹里请几位一起做时，由窗口在话的前面写明是哪个文件夹。会议室里每次只给一位看最近的一段，更早的靠它自己记得的，这是 Orca 的做法。

## 伙伴记得的

`MEMORY.md` 是它随身带的一页，它自己改，照 Orca 的办法。每一处改动同时记进灵台（`memory.db`）：换掉的留着旧的，拿掉的写明不再算数。人说话时，和这句话有关、又不在那一页上的，跟着话一起给它。改口的写明原来是什么、为什么改，有人说过原因才写。在项目里听到、学到的归项目，不写在这一页上：别人后来改了，这里的就旧了。

夜里什么时候整理、谁来整理、给几分钟，是 Orca 的；问什么由道衍定：新记下什么、换掉哪条、哪几条留在页上。答案当成 Orca 自己的那种草稿交回去，由它照原来的规矩核对：整理时那一页又变了就不写，一夜拿掉的有上限，离开那一页的都归档。页面真写成了，灵台才跟着改，一次改完；灵台没改成，页面也放回去。所以整理没成，两边都不变，整理途中新记下的也还在。

在项目里说过的话，夜里也读，标题上写明是哪个项目，并交代：项目的约定归项目，不另抄；人是怎样的、它自己学到的做法，照记。选了“不存”的项目，说过的话夜里一句也不给它看。会议室没有了、项目移走了，说不出人那时想不想留的，也不给。

换一家的模型，家、性子和记得的都不变。

**有两样开头和 Orca 不一样。** Orca 让新的一位每天自己四处看看几次，又不给它用人加的外接工具；道衍反过来：四处看看先关着，工具先给。每位只在头一次见到时设一次，别的伙伴提议、人点头请进来的也一样，之后人怎么改就怎么算。

**共用的外接工具跟着对话做的项目走。** Orca 按伙伴自己的家给工具，而道衍的伙伴在哪个项目里都干活，只对项目关掉就管不到它们。这里换成看这段对话做的是哪个项目（`project.about`），启动时给哪些、中途连不连得上都照它；不归项目的对话照“别处”那一个开关。

## 插件，和手机上的伙伴

插件是什么、怎么加，见[它的说明](../../packages/plugins/README.md)。后台在 [`src/plugins.ts`](src/plugins.ts) 里替它们接上三样：问的转给 Orca，内核里说的话转给要听的，它要的就在 Orca 里叫醒。开着哪几个写在 `host.json` 的 `plugins` 里。哪一个是什么，这里不知道。

Telegram 和飞书各是一个插件，做事的是 Orca，后台直接连这两家。谁能找、群里怎么用、话题、图片和文件、点头的卡片都照它的[两份说明](../../refs/orca/docs/connectors/)。手机上的一段对话就是伙伴的一段对话，`companion.list` 的 `elsewhere` 说哪几段是从哪儿来的。道衍自己加的和改的：

- **是谁说的。** 这个人在手机上说的，和在窗口里说的一样记，那一页上不标来处。别人说的在那一行后面写着 `· from:`，灵台里也记着是谁；夜里问的时候写明哪句是谁说的，别人的话顶不掉这个人的。几段对话同时在做，照记录看是哪一段写的（`packages/refs/instead/whose-word.ts`），看不出来的照 Orca 把来处都标上。同一个群里几个人一起说的，也都标上；这个人在群里回复别人时说的，仍是这个人的话。请进来的人也能替这个人点头，那时写明是谁点的：Orca 只记从哪段对话来，名字由 `packages/refs/instead/who-answered.ts` 补在后面，窗口用 `answeredElsewhere` 读。
- **也过内核。** 手机来的话和别的一样等排法放行，旁听的也听得到。插件最后才开，所以关着那会儿攒下的话到的时候，别的都已经就绪。
- **要人定的事发过去。** 伙伴在事项上问的，后台说给内核（[`src/asks.ts`](src/asks.ts)），插件听到了写成一条发给这个人，并答它送到了哪一家。送到的记在 `host.json` 的 `brought` 里，一件只发一次，重开也不重发；没有插件接得了的，接上以后补送，没有送成的过一会儿再送。手机上的答复不指明是答哪一件，所以这个人在那一家单独对伙伴说的下一句，带着送到了那里、还没定的几件，由伙伴认。每件带着事项的版本，写回去时对不上就被 Orca 退回。
- **主动说一句。** 伙伴用 `orca bot post --to owner`，开头的话里交代过；定时的结果选 `owner` 就发到手机上。
- **代理。** 设置里的那一个也管这两家，只认 http 的。
- **会议室和直接找的 agent，手机上找不到**，只有伙伴能接，这是 Orca 的做法。

钥匙和账号的登录放在一处。关掉插件时一起删。`ORCA_…_BASE_URL` 这样的环境变量把哪一家换成别的服务器，测试用；别的 `ORCA_` 开头的环境变量都不收。

## 项目里记得的

一个项目里学到的归这个项目，不归哪位伙伴：在里面干活的都看得到，没做过的伙伴那里没有。存在哪由人给每个项目各选一种（[`src/projects.ts`](src/projects.ts)）：

| 存在哪 | 怎么做 |
| --- | --- |
| `daoris`，默认 | 存在这台电脑的灵台里，不动项目的文件。每次都要守的，头一句话前面全给；别的说到时才给。已经给过的不再说，改了的、不算数的补一句 |
| `documents` | 不存。交代 agent 先读项目自己的 `AGENTS.md` 和 `docs`，学到的写回那里 |
| `none` | 不存，交代 agent 也别记在别处，包括伙伴自己那一页。原来记着的不提，留着，改回来又用上 |

给过没有，认的是 agent 现在的那一段上下文，和 Orca 认它自己那几样一个办法：换了一家、退回、清空、那一家把对话压缩过，都算新的一段，后台重开也算，就从头给一遍。前一段里可能还留着后来撤掉的约定，所以新的一段里也说一句，这段对话开始以后哪几条不算数了。

人写的规矩（`rules`）和这个分开，哪一种都给。伙伴在自己的家里干活，所以窗口用 `project.about` 说明做的是哪个项目，后台把在哪个文件夹做一起告诉它，不写进人说的话里；带 `alone` 时它只看得到规矩和文件夹。

存在这里的，agent 用灵台自己的五个工具去查、去添、去改（`project_lookup`、`project_wander`、`project_open`、`project_remember`、`project_end`），改口要说原因。改了马上算数，不问人：旧的留着，人在设置里看得到是谁改的、为什么，能撤回。Orca 没有只给一段对话的工具的口子，所以多一个只听本机的 MCP 服务（[`src/tools.ts`](src/tools.ts)），每段对话一个口令。许可再严，用它们也不来问人：不碰人的文件，也不往外发。

## 搜说过的话

`talk.search` 给几个词，答哪几段对话里有一句话全带着它们，最近的在前，一段一句；给了 `among` 就只在这几段里找。直接在 Orca 的账本（`journalDomainDatabasePath`）里找，只读，一次只看一小段（[`src/book.ts`](src/book.ts)）：五万条一共要 0.1 到 0.2 秒，中间别的请求最多等 8 毫秒。窗口不显示的不算说过：伙伴没话说时写的 `NO_REPLY`，定时和别的 agent 交来的话，会议室里 Orca 替成员加的那一大段。

不用 Orca 自己的搜索，两个原因都量过：它按空格切词，一整句中文算一个词，搜“橘子”搜不到“记得带橘子酱”；它备索引时扫主目录里各家留下的全部对话，人在道衍外面说的也在内，写死在代码里，没有设置能只扫道衍的。`bots.chats.search` 在索引关着时只比标题和最后一句。升级前的对话不在账本里，搜不到。

## 没有 git 的文件夹

不做版本管理，也退不回去。有三样顶着：第一句话前面交代 agent，改图改文档另存一张，不盖原件，人要盖才盖；`talk.changed` 说得出多了什么、改了什么；什么都不归的事，在 `orca/projects/Home` 里做，交给伙伴的在它自己的家里做。

## 账号和登录

**登录在那一家自己的网页里完成，后台只把网页和码交出来。** 不开命令行窗口，也不替人打开浏览器。`accounts.event` 里那一家的 `signIn` 说走到哪一步：`phase` 是 `starting`（在等程序给网页）、`waiting`（等人）、`checking`（在核对）或 `failed`；`url` 是要打开的网页，`until` 是最晚到几点，照那一家自己的时限，例如 Codex 的网页 10 分钟，登录码 15 分钟；`code` 有时是网页要填的码，`pastes` 为 `true` 时是网页会给一段码、要贴回来；`problem.kind` 说为什么没成。登好了 `signIn` 就没有了，账号多出一个。一家同时只有一次，再来一次就顶掉前一次。中途不登了、没登成或者关了后台，程序结束，新账号的目录删掉。后台被强行结束时来不及删，下次打开时补上：登录期间 `temp/<那一家>-sign-in` 里的 `into` 记着登录正放进哪个目录，账号存好了才拿掉。只清记着的那一个，已经是账号的不动。登好了、账号还没存下就断掉的，要再登一次。这个目录里有文件被别的程序占着时，登好的照样马上算登好；下一次登录等 2 秒还清不掉，就以 `held` 失败，放开以后再登就行。

两家给的东西不一样。Claude 的程序一次给两个网页：一个登完自己回到这台电脑，一个最后给一段码；它只把后一个印出来，前一个交给浏览器，所以由后台充当它的浏览器，把网址接下来。Codex 的问它自己的服务要，自己回来的网页和登录码各是一种，换一种要重新开始。Codex 先登进一个临时的目录，登好了才交给 Orca 收下：Orca 收的时候别的账号动不了，所以网页开着多久都不碍事，换号、停用和用完了自动换照常，也不会把登录掐断。用的是 PATH 上装好的 `claude` 或 `codex`，读 Codex 的额度也用它，`host.json` 里指定的程序管不到这两处。

Codex 重新登录时换了一个人，这个账号就变成那个人的，`was` 里说原来是谁；同一个人登了两次，后一个的 `sameAs` 会说。Claude 遇到这两种都不收，`problem.kind` 是 `other` 或 `here`。

**选用哪个账号，对这一家的所有会话都算数。** 一家的账号共用一份对话记录，所以换了账号，同一段对话接着聊。第一个账号加好就用它，后加的都排着等，不会换掉正在用的。

**Claude 和 Codex 只用在道衍里登录的账号，不用这台电脑上本来的登录。** 要用同一份订阅，就用 `accounts.add` 再登录一次，效果一样。道衍不读 `~/.claude` 和 `~/.codex` 里的登录和设置，也不往里写；`CLAUDE_CONFIG_DIR`、`CODEX_HOME` 这类变量把它们指到别处时，那里也不碰。只有技能目录会看：Claude 列不出自己的命令时，Orca 改读主目录里各家的 `skills`，这两处也在内。几个账号共用的对话记录，在数据目录的 `accounts/.claude/projects` 和 `accounts/.codex/sessions`。

**环境变量里会盖过所选账号的，不传给那一家的 agent，登录时也不带。** Claude 拿不到 `ANTHROPIC_`、`CLAUDE_` 开头的，Codex 拿不到 `OPENAI_`、`CODEX_` 开头的，否则会换一个账号，或者换一种方式付钱。别的照给，和 Orca 一样，例如 Claude 干活时要用的 `OPENAI_API_KEY`，命令行里用云服务要的 `AWS_`、`AZURE_`、`GOOGLE_` 开头的几个。别家是同一个道理：

| 哪一家 | 拿不到的 |
| --- | --- |
| Grok、Cursor、Copilot | `XAI_`、`CURSOR_`、`COPILOT_` 开头的，各是自己那一家的 |
| Gemini | `GEMINI_` 开头的，和 `GOOGLE_` 开头、`API_KEY` 结尾的 |
| Antigravity | `GEMINI_`、`GOOGLE_` 开头的，Orca 自己也收走 |
| 其余的，例如 OpenCode、Pi | 各家模型的密钥。它们哪一家的密钥都能拿来登录 |

Orca 对别家的模型密钥一个也不收，因为它用的就是这台电脑上本来的登录；道衍给每一家另放了目录，密钥会盖过那里登的账号，所以多收这几个。人选用了本机的登录，就全都给。

**只在 PowerShell 配置里加进 PATH 的工具也找得到。** 照 Orca，后台启动时运行一次人的 PowerShell（装了新版就用新版），带着配置文件，只取它最后的 PATH，放在前面；配置里设的别的变量一个也不带进来，免得把账号的目录又指到别处。窗口不等它，只有启动 agent、登录和读额度等它说完，最多 10 秒，没等到就照原来的 PATH。

**干活的文件夹标成可信。** 不标，Claude 不理项目 `.claude/settings.json` 里允许过的命令，Codex 不读项目的 `.codex/config.toml`，Cursor 新的版本干脆不启动。所以照 Orca 的默认替人标上。Claude 和 Codex 的只写在道衍自己的目录里，人自己的那份设置不动；Cursor 是启动时带 `--trust`，不写文件。

**别家只有一个账号。** 它的目录是数据目录的 `accounts/<名字>`，后台用那一家自己的变量指过去。`accounts.add` 管不到它们，现在要人自己在命令行里登录：把同一个变量指到同一个目录，再运行那一家的登录命令，例如：

```powershell
$env:GROK_HOME = '<数据目录>\accounts\grok'; grok login
$env:XDG_DATA_HOME = '<数据目录>\accounts\opencode\data'; opencode auth login
```

- `makers.change` 选了 `usesComputer`，那一家就改用本机的目录，也拿得到环境变量里的密钥。只是换个地方，不搬也不链接什么。
- 别家的登录是在命令行里跑它自己的程序，`makers.command` 给出那一行，窗口替人打开。登录存在道衍给它的目录里，和人自己的分开；说不出目录在哪的几家，本来就是共用的。
- 代理由 Orca 交给它启动的一切：登录、各家的 agent、读额度。git 照它自己的设置。
- OpenCode 的两个名字共用 `accounts/opencode`，它自己的设置文件仍然读本机的。
- **Antigravity 不听这个目录。** 没选用时，它也用这个人自己的 `~/.gemini` 和那里的登录，Orca 还把每段对话的目录链接到那里。
- Kiro、Muse 和 Copilot 的登录，照 Orca 的代码看，不全在这个目录里，没选用时也可能用上本机的。
- 后台启动时，Orca 会看一眼 `~/.grok/auth.json`，只为知道登录过没有，不往外发。

## 花费只算道衍里的

令牌从那一家的程序自己留下的对话文件里数，只数数据目录的 `accounts/.claude/projects` 和 `accounts/.codex/sessions`。这个人在道衍外面用同一家程序做的事不在里面，也不去读。数的活在另一个线程里做，结果记在 `state` 里，下次只看变了的文件。

费用是假如照公开标价按量付费，大约要多少。订阅不这么收钱，它的额度是另一种计量，两样不互相换算。没有标价的模型不估，不写成 0。Claude 的文件里没有写力度，由后台记在 `state/efforts.json`，以前的对话就没有。话交给它之前那一刻记下是哪一家、多大力度，所以中途改的从下一轮起算，和 Orca 一样，换过厂家也各归各的。没有人选过力度的，就不写。这个文件坏了就当没有记过。

## 额度和用完了怎么办

额度照 Orca 的频率读：`accounts.subscribe` 之后，正在用的账号约 15 分钟一次，别的账号在开始看的时候和刚登录好时读一次。要新的就用 `accounts.refresh`，每个都重读，没在用的 Claude 账号一分钟里只读一次。换账号时 Orca 会丢掉新的那个读过的数，后台替它留着，`updatedAt` 是哪时读的。到了恢复的那一刻，`accounts.event` 自己再发一次，用完的不再写着用完。Claude 的问 `api.anthropic.com`，Codex 的问装好的 `codex` 和 `chatgpt.com`。带着账号时，后台自己只联这两处；打开了插件，再加它连的那一处。

一轮做到一半用完了，那一轮以失败结束，接着：

1. 照人排的先后，从现在这个往后找，到底了绕回开头，换到第一个有余量的账号；读不到额度的放在最后试。在同一段对话里让 agent 从停下的地方接着做，原来的话不再说一遍。停用的跳过。对话里留一条“Moved to …”。换过去才发现那个账号没有登录，就再往下找；没有别的可换就停在那里，对话里说没有登录。登录好以后它可能自己接着做，也可能要人再说一句。
2. 都没有余量就等。`usageLimitContinue` 说在等什么：`resetsAt` 是这个账号恢复的时间，`continueAt` 是真正接着做的时间（和前者不同时才有），`switchResetAt` 是别的账号更早恢复的时间。`state` 是 `scheduled` 时到点自己接着做，`cancelled` 是人说了不要，`failed` 是试了几次都不成。
3. 等的时候登录了新的账号，或者人用 `accounts.select` 换了一个，马上接着做。再选一次本来就在用的那个不算换。
4. 等的时候后台被关掉或强行结束，再打开还在等。

到了恢复的时间，Orca 先等 15 秒，重读一次额度再动，所以会晚 15 到 40 秒；额度读不到时再多等 2 分钟。

所以窗口看到一轮失败时，要先看这段对话的状态：还有 `usageLimitContinue`，或者又在 `working`，就不是真的失败。连着换或等了 5 次还没做完，就停下等人。那一家没说什么时候恢复的，要等有别的账号可换，或者人再说一句。

这一套只有 Claude 和 Codex 有。

## 许可

`ask`（每次都问）、`accept-edits`、`auto` 和 `full-access`（完全放行），各家支持其中几种，都照 Orca。先看这段对话里选的，再看伙伴的，最后看人给大家定的（`settings.change`）；都没有定过，就是 Orca 的默认，完全放行。Pi 和 Auggie 从来不问，总是完全放行。伙伴去做一个项目时，那个文件夹也算她能看的，和她自己的家一样；这是说给 Claude 听的，见 `packages/refs/instead/folder-at-hand.ts`。

完全放行时什么都不拦。目录变量为空的删除命令，例如 `rm -rf "$BUILD_DIR"/*`，会照样执行；每次都问时，整条命令原样给人看，也不会另外提醒变量是空的。

## 数据和进程

所有东西都写在 `--data` 指的目录里，临时文件也是，除非某一家选用了本机的登录，或者用的是 Antigravity。Orca 的在 `state`，伙伴的家在里面的 `bots`；登录信息在 `accounts`、`state` 和 `.orca` 里，这个目录不要给别人；伙伴和项目记得的在 `memory.db`；仓库另开的副本在 `copies`。Orca 原来会往主目录的 `.orca`、`.codex` 和 `orca/workspaces` 写，都改到了这里；它往各家设置里装的钩子关掉了，用量上报也关掉了。

`host.json` 只认十一样：`commands` 指定某家 agent 用哪个程序启动，`args` 和 `env` 是启动它时另加的参数和环境变量，原样写在这里，`computerSignIn` 列出选用本机登录的 agent，`arrangement` 是排法，`listens` 是谁旁听哪里，`projects` 是人给每个项目定的，`about` 是哪段对话做的是哪个项目，`welcomed` 是哪几位伙伴已经照道衍的开头设过，`plugins` 是开着哪几个插件，`before` 是升级走到哪一步。写了别的，或者写错了名字，后台说明原因，不启动。

换到这一版以前的目录，第一次打开时带过来（[`src/before.ts`](src/before.ts)），一步一步做，做完一步在 `host.json` 里记一步，中途被关掉，再开从那一步接着：

- **账号、项目、伙伴。** 项目连名字、规矩、存在哪和记得的一起；没有文件夹的，或者文件夹不见了的，在 `projects` 里给它一个。两位同名的都在，后一位的名字后面加数字。
- **记得的一条不少**，仍在灵台里原来的位置，补上是谁说的、哪天、为什么。伙伴随身的那一页写进每次都要的和最近的，留出地方，别的说到时再想起来。
- **谁都不比原来能做得多。** 伙伴照它在各处选过的最严的那一档。只有职责选得严、又没有伙伴用它的，大家的默认收到那一档。
- **带不过来的说清楚。** 对话看得到，不能接着说：Orca 找不到它们那时记的位置。职责没有了，写的是什么列出来。这些和没人听到的话一起放在 `settings.read` 的 `left` 里，窗口照着说。

原来的两份记录留着：`daoris.db.before` 是原来那份改了名，`memory.db.before` 是动手之前抄的一份，因为灵台一打开就把文件升上去，旧版再打不开。要退回旧版，把这两份的 `.before` 去掉、换回去。

一个目录只许一个后台：第二个会说出谁在用，以退出码 3 结束。前一个被强行结束的，后来的可以直接接手。

平时只有这一个进程。它给 `orca` 命令开着一个本机的管道和一个只听回环地址的端口，要口令。每个开着的会话多一个 agent 的进程；列模型、读额度、存回退点时会临时起几个很快结束的。没有守护进程。在 Windows 上，后台一结束，它启动的程序也跟着结束，被强行结束时也一样。

强行结束后再打开，会话都在。没答完的那一轮标成 `interrupted`，没答复的询问作废，并有一句话说明停在哪。Claude 和 Codex 已经写出来的都留着；Grok、OpenCode 这类走 ACP 的，正在写的那一段只留到上一次存盘的地方，可能丢掉大半。正常关掉时哪家都不丢。正做到一半的，Orca 会叫它从停下的地方接着做，人原来的话不重发，对话里有一句写明；排着的话跟着送。停下时正等人答复的不自己接，等人再说一句。用完了在等的，到点自己接着做。

## 退回和删除

每一轮开始前，Orca 把工作区的样子存进项目自己的 git 仓库。`itemId` 是人说的一句话，退回就是回到说这句话之前：它和它后面的都从对话里拿掉，agent 也不再记得。`restoreFiles` 为 `true` 时文件一起退，不写就只退对话。

文件要先看再退，窗口里在那句话的菜单里：

1. `talk.rewindCheckpoint` 答 `files`，每个有 `path` 和 `change`：`overwritten` 改回去，`deleted` 删掉，`brought back` 找回来。人在这之后自己改的也在里面。`path` 从工作区算起；工作区是仓库里的一个子目录时，只退这个子目录。退不了时 `canRestoreFiles` 是 `false`，`reason` 说为什么，例如 `non-git`、`no-checkpoint`、`workspace-busy`。
2. `talk.rewind` 带上它答的 `seen`。从看过到现在，文件又变了就不退，要重新看。

对话先退，文件后退，照 Orca 的做法。所以会有对话退了、文件没退成的时候，例如有个文件被别的程序占着，工作区里有目录链接，或者子模块里有新的提交。这时答的 `filesRestored` 是 `false`，这句话也不能再退一次，窗口要把它说出来。文件还是退之前的样子，除非答里还有 `filesPartlyRestored`：那是可能只退了一部分，`folder` 是哪个目录，`backupDir` 是原来那些文件的备份。想要的那一版还在这一轮的点里，用下面的命令找到它，再用 `git restore --source=<引用> -- <文件>` 拿回来。

被盖掉的还找得回来：看的时候会把当时的样子存成 `refs/orca/checkpoints/<会话>/now`，在工作区里用 `git show <这个引用>:./<文件>` 就能看，下一次看才换掉。git 忽略的文件不存也不动，也不列出来。工作区里另外的 git 仓库也一样，除非是子模块。分支和暂存区不变。Codex 很早以前开的对话退不了，会说明原因。

点存成 `refs/orca/checkpoints/<会话>/turn-<轮>` 这样的引用，两段都是哈希，`<会话>` 是会话号的 SHA-256 的前 24 位。平常的 `git push` 不会推出去。不是 git 仓库的目录不存。每个会话留最近的 30 个，再多就删最旧的，删会话时一起删。

```powershell
git for-each-ref --sort=-creatordate refs/orca/checkpoints   # 看有哪些，新的在前。git log --all 里也看得见
git update-ref -d <引用的全名>                                # 删一个
git for-each-ref --format='%(refname)' refs/orca/checkpoints | ForEach-Object { git update-ref -d $_ }   # 全删
```

删掉以后，那几轮的文件就退不回去了，别的不受影响。

`agentSession.delete` 停下 agent，删掉对话和它的点。那一家自己目录里的对话记录留着，工作区的文件不动。

## 测试

`test/stand-in.mjs` 代替六家 agent 的程序，说它们各自真实的协议，也代替登录和额度，里面的登录信息都是假的。`test/acts.mjs` 是它照着做的剧本：写一个文件、运行一条命令、把活交给别人、给项目或自己记下一条。`test/phone.ts` 是一部手机：Telegram 和飞书的服务器用 Orca 自己写的假的，人在上面写字、发图、按按钮、扫码。测试时由 Node 自己禁止写测试目录以外的地方，联网由 `test/watch.mjs` 只放行本机，主目录换成测试目录里的一个。里面预先放着这个人自己的 Claude 和 Codex，环境变量会指到的别处也放一份；每次关掉后台都核对，多了、少了、改了一个文件，或者多出一个链接的名字，就不通过。除了 `node`、`git`、Windows 自带的程序和后台自己带着的 `rg`，什么都不许启动，PATH 上也只有替身，所以不会碰到本机装着的、已经登录的 agent。登录的网页也由替身给，在本机上等人回来。哪一步要开窗口，测试就不通过。人自己的 PowerShell 配置也不运行：测试的主目录里有 `profile.ps1` 就用它，没有就当这台电脑上没有 PowerShell。

一次开六个文件，一个文件里最多三条一起（`test/host.ts` 的 `AT_ONCE`），同时最多十六个左右的后台。全部一起开会有四十多个，旁边再有别的活，后台就来不及在 15 秒里起来。只跑一个文件用 `node --test`。文件按名字先后开，要等很久的放在前面。
