# 道衍后台

道衍唯一的后台：一个普通的 Node 进程，没有窗口。agent、会话、许可、账号这些都[引用](../../packages/refs/README.md) Orca 和 DeepSeek harness 的实现，在这个进程里运行；Orca 的 `orcad` 和 DeepSeek harness 的 Host 都不启动。[内核和角色系统](../../packages/character/README.md)也在这里运行，几家的 agent 在房间里一起干活。

```sh
npm run build -w @daoris/host     # 打包到 apps/host/dist
npm test -w @daoris/host          # 打包，再测打包好的那份
node apps/host/dist/main.js --data <放数据的目录，写绝对路径>
```

在 Windows 上第一次打包要编两个原生模块，需要 Visual Studio 的 C++ 工具和 Python。编好会留着，它们的源码变了才重编。

## 怎么和它说话

标准输入输出上走 JSON-RPC，一行一条。它准备好时发来 `ready`；输入一关，或者输出没有人收了，它就停下 agent，存好，以退出码 0 退出。存盘最多等 15 秒，到时候还没存完就强行结束自己，说一句可能没存全，退出码不是 0。

存好以后，它先结束自己名下还在的程序，再让各个线程退，最多等 2 秒。先后不能反：在 Windows 上，线程往程序里写了东西又关了输入，那个程序不读也不退，线程就退不了。Orca 起程序的线程常常这样，例如另起一个 `claude` 去列斜杠命令。2 秒还退不了，只会是线程卡在原生代码里，它就发来 `heldUp`，`threads` 是哪几个线程，错误输出里也写一句，然后强行结束自己。这时退出码也不是 0，但东西都存好了，不算出错。

名字和 Orca 的一样，`accounts.`、`usage.` 开头的和 `agentSession.keepWaiting`、`stopTask`、`spent`、`list` 是道衍的。没有东西可答的方法答 `{}`，做不到的答一个写明原因的错误。全部名字、参数和答复的类型在 [`src/actions.ts`](src/actions.ts)，窗口直接用它。

| 方法 | 参数 | 做什么 |
| --- | --- | --- |
| `makers.list` | 无 | 有哪几家的 agent：`agent`、叫什么 `name`、有哪几种许可 `permissions`，空的是从来不问的，账号里没有的那一档知道以后就不再列，账号是不是由道衍管几个 `accounts`，看不看图 `pictures` |
| `file.read` | `path`（绝对路径） | 一个文件的全部内容，答 `base64`。超过 50 MB 不读，和附件的上限一样 |
| `file.readOn` | `path`，可省的 `from`（上次读到哪） | 还在写的文件里新添的，答 `base64`、从哪读到哪 `from` 和 `to`、一共多大 `size`。第一次、一次添了超过 512 KB，或者文件重新写过，就只读末尾那 512 KB |
| `file.keep` | `name`，加 `from`（文件现在在哪）或 `base64` | 存下一份要跟话一起给的附件，答 `path`，放进 `room.say` 的 `files` |

### 对话

| 方法 | 参数 | 做什么 |
| --- | --- | --- |
| `agentSession.create` | `agent`、`workspace`，可省的 `permission`、`model`、`effort`、`account` | 开一个会话，答 `sessionId` |
| `agentSession.modelCatalog` | `agent`，可省的 `workspace`、`model`、`waitForListing`、`relist` | 那一家有哪些模型，按 Orca 的分法答，不等它的程序。上次读到的存在盘上，先给出来；没有读过，或者旧了，就启动它的程序去问，这时有 `listingInProgress`。再带着 `waitForListing` 问一次，等到知道得更多，或者半分钟，还有 `listingInProgress` 就接着问。`unread` 说的是答的这一份单子：最近一次去列它没有列成，不管是谁要读的，`models` 里有的就还是上次的；读到了就没有它。换账号之类读到一半撤回的不算没列成，只为一个模型补问力度没成的也不算。`unavailable` 是知道的原因：`notSignedIn`、`cliMissing`、`agentCommandNotRunnable`，说的也是最近这一次。没读到以后 Orca 会歇一阵才肯再读，人要再试时给 `relist`，和 `waitForListing` 一起。`models` 里每个有 `id`、`label`、`isDefault`，`label` 和对话里写的是同一种写法，有的还有 `description`、能调的力度 `efforts` 和默认的 `defaultEffort`。`efforts` 没有是那一家不说，空的是不能调。Copilot 这样的几家只说得出正在跑的那一个有哪几档，给 `model` 就为它再问一次 |
| `agentSession.send` | `sessionId`、`text`，可省的 `pictures`（图的路径） | 发一句话 |
| `agentSession.subscribe`、`unsubscribe` | `sessionId` | 开始或停止收 `agentSession.event`：回答、问话、一轮的开始和结束。`mayChange` 和 `commands` 说的是眼下所有没答的许可询问，见下面 |
| `agentSession.respondToApproval`、`respondToQuestion` | `sessionId`、`itemId`、`expectedRevision` 和答复 | 答复它的许可询问，或者它提的选择题 |
| `agentSession.cancel` | `sessionId` | 中途停下。用完了在等的，停下后到点也不再接着做 |
| `agentSession.options` | `sessionId` | 用着哪个模型、哪档力度、哪种许可，和模型装了多满 `filling`。选的那一档这个模型没有时，照记着，但不算数，这里答的是它自己用的那一档 |
| `agentSession.stopTask` | `sessionId`、`taskId`（`children` 里的 `providerId`） | 停下它留在后台的一件，不碰正在做的这一轮。停不了就报错 |
| `agentSession.history`、`list` | `sessionId`，可省的 `limit`；无 | 看以前的内容，不写 `limit` 时是最近 40 条；列出会话 |
| `agentSession.keepWaiting` | `sessionId`、`turnItemId`、`resetsAt`、`on` | 用完了在等的会话，`on` 为 `false` 时到点也不自己接着做，为 `true` 时恢复。前三样从 `agentSession.status` 里来 |
| `agentSession.spent` | `sessionId` | 每一次回答用了多少令牌，答 `replies`：什么时候 `at`、哪一家的 `agent`、实际是哪个模型 `model`、多大力度 `effort`、新读的 `input`、从那一家的缓存里读的 `cached`、写出的 `output`。只有 Claude 和 Codex 有。换过厂家的，几家的都在；当初用的账号拿掉了也在 |
| `agentSession.rewindCheckpoint` | `sessionId`、`itemId` | 退到这句话之前，会动哪些文件，见[退回](#退回和删除) |
| `agentSession.rewind` | `sessionId`、`itemId`，可省的 `restoreFiles`、`seen` | 退回。文件一起退的，答里的 `filesRestored` 说退成没有 |
| `agentSession.delete` | `sessionId` | 删掉会话，连它的回退点 |

上一句没答完就又发的话先排着，照 Orca 的做法。它不在 `items` 里，在事件和 `history` 的 `queuedMessages` 里：每次都是整张单子，没变就不带。窗口要把排着的显示出来，因为 agent 被停下或者后台重开以后它还排着，人再说一句新的，新的会先送到，排着的随后才送。

事件里的 `backgroundTasks` 是它在这一轮之外还开着的：留着跑的命令、派出去的下手。`children` 每个有 `kind`、`description`、`state` 和能不能停 `stoppable`，`finishedRuns` 是刚做完的下手。没变就不带，`null` 是没有。各家报告多少就有多少，`incomplete` 表示还有没列出来的。下手自己做的步骤也在 `items` 里，带着 `agentId`。

`agentSession.status` 不用订阅，每个会话的状态一变就发来：`sessionId`、`agent`、`status`（在干活是 `working`，等人答复是 `attention`，闲着是 `idle`）、`accountId`（这一次用的哪个账号，还没有账号或者那一家只有一个时是 `null`），用完了在等时还有 `usageLimitContinue`。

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
| `accounts.useComputer` | `agent`、`use` | 许不许用这台电脑上本来的登录，下次打开后台才生效。Claude 和 Codex 不行，见[下面](#账号和登录) |

`accounts.list` 按家答，每家的 `accounts` 照人排的先后，正在登录时还有 `signIn`。一个账号有 `email`、`name`、`workspace`、`needsSignIn`、`selected`、`off`（停用着）、`next`（在用的用完就轮到它，由 Orca 说，真用完时换的也是它）、`limits`，用完了的还有 `usedUp.until`（什么时候恢复，说不准时是 `null`）。`sameAs` 是它和排在前面的哪一个其实是同一个账号，`was` 是重新登录时换了人、原来是谁，后台重开以后不再提。`limits` 是上一次读到的，没读过时没有：`session` 是 5 小时的，`weekly` 是一周的，各有 `usedPercent` 和 `resetsAt`；`status` 不是 `ok` 时 `why` 说是哪一种原因，`error` 是原话。

### 花费

| 方法 | 参数 | 做什么 |
| --- | --- | --- |
| `usage.read` | 可省的 `range`（`7d`、`30d`、`90d`、`all`，默认 `30d`）、`again` | 在道衍里做事用了多少，`makers` 里 Claude 和 Codex 各一份：每天的 `days`，每个模型的 `models`，几段对话 `conversations`，照公开标价估的美元 `cost`。`cost` 是 `null` 就是没有标价，`isPart` 是有的模型没算进去。`readAt` 是什么时候数到的；`error` 是这次没有数成，数还是 `readAt` 那时的，从来没数成过 `readAt` 就是 `null`。五分钟内不重数，`again` 为 `true` 时马上重数 |

时间都是 1970 年以来的毫秒数。

## 房间

伙伴、职责、项目和房间都用编号指。`add` 返回 `{ id }`，`change` 只写要改的那几项，写成 `null` 是去掉那一项。

| 方法 | 参数 | 做什么 |
| --- | --- | --- |
| `companion.add`、`change` | `name`、`nature`（性子），可省的 `face`（一张图的路径，用 `file.keep` 存） | 建一位伙伴 |
| `companion.become` | `seat`、`name`、`nature` | 只有职责的那位起个名字留下来：从此是这位新伙伴，答它的 `id` |
| `companion.remove`、`role.remove`、`project.remove` | `id` | 移除。只管以后：在的房间照旧，说过的话还在它名下，`cast.list` 里带着 `removed` |
| `person.allow` | `permissions` | 大家默认能做什么，不分厂家。没有定过就是完全放行。职责写了的照职责，一间房里选了的照那间房 |
| `role.add`、`change` | `name`、`work`（活是什么）、`maker`（哪家 agent，和上面的 `agent` 一样），可省的 `model`（哪个模型，不写就用那一家默认的）、`permissions`（和上面的 `permission` 一样）、`askFirst`（要许可时先问谁：一位伙伴，或者在座的哪个职责） | 建一个职责 |
| `project.add`、`change` | `name`，可省的 `rules`、`folder`（绝对路径）、`roles`、`companions`（`[{ companion, role }]`，常来的伙伴）、`memory` | 建一个项目 |
| `cast.list` | 无 | 列出人的编号，大家的默认许可 `permissions`，它是人定的还是没有定过（`permissionsChosen`），和所有伙伴、职责、项目、房间。每间房带着列表要显示的：第一句 `first`、最后一句 `last`、在哪个文件夹干活 `folder`、在座的几位，谁从什么时候起在干活（`since`），排着的话 `queue`。`name` 是人起的名字；没有时用 `title`，是第一句话送到以后让那一家的程序另外起的，起不出就没有 |
| `room.open` | 可省的 `name`、`project`、`seats`（`[{ companion, role, choice }]`） | 开房间，返回 `{ id, seats }`。不写 `seats` 就请项目常来的伙伴 |
| `room.change` | `id`，要改的 `name`、`pinned`、`archived`、`read`（人看到第几号） | 改房间的名字，和它在人的列表里怎么放 |
| `room.bring` | `room`、`companion`，可省的 `role` | 请一位进来，已经在的换职责。换职责时，人在这间房里给它选过的许可留着，厂家、模型和力度照新的职责。这间房里每一位都另选过许可的，后来的也照其中最紧的那一档，它自己本来就更紧的不动 |
| `room.choose` | `seat`，可省的 `maker`、`model`、`effort`、`permissions` | 这一位在这间房里改用什么，盖过职责写的，别的房间不变。每次给全，没写的照职责。许可职责也没写的，照 `person.allow`，那里也没定就是完全放行；模型和力度职责也没写的，会话里现在是什么就还是什么。都从人的下一句起用，正在做的一轮照原来的做完。许可看的是话递给 agent 的那一刻人怎么说，程序还没起来时改的也算。换了一家也在原来的会话里，下一次叫到这一位时换，不管是人还是同事叫的，见[下面](#换厂家)。排着等换的时候再选一次，排着的话就照新的来；选回现在这一家就是不换了。从来不问人的那几家，接不了一个还要问人的会话。选了也记着，只是仍由现在那一家接着做，座位上写着 `stays`；这间房改成完全放行以后，下一句就换过去。换得过去时，不管是等着额度时选的，还是先选了、手上这家后来才用完，都当场停下，不等原来那家恢复 |
| `room.handing` | `seat`、`maker`，可省的 `model` | 现在换过去会带走什么：说过几句 `said`、做过几步 `steps`、问出去没回的 `out`、约多少词元 `tokens`、那个模型装得下多少 `holds`（没有人说过就没有）、要截短几处 `shortened`，和换过去以后的许可 `permission`，从来不问人的那几家没有这一项 |
| `room.read` | `room` | 在座的几位，说过的话，和他们互相问过的事 `asked`：谁问谁、问什么、怎么答的，`passed` 是留给了人，`until` 是到什么时候，要许可的还有 `leave`，和它在问的那位的会话里是哪一条 `mark`。哪一位在等额度，它的 `waits` 里写着 |
| `room.say` | `room`、`text`，可省的 `to`（座位编号的列表）、`files`（附件的路径）、`later` | 人说话。图给看图的那几家直接看，别的附件告诉它在哪。`later` 为 `true` 时，要听的几位都做完手上的再说；都闲着就马上说。不写 `to`，在座的都答。对方正干着活，话就插进它这一轮，怎么插由 Orca 照各家的做法定 |
| `room.takeBack`、`sayNow` | `room`、`id` | 排着的一句：拿回来，答 `was`；或者不排了，现在就说。有人被停下或者没做成，排着的就不自己往下送，等人再说一句或者按 `sayNow`。后台重开以后也一样 |
| `room.stop` | `seat` | 停下这一位，别人不受影响。正在等额度的，到点也不再接着做。它正在做着的，留在后台的命令和派出去的下手也一起结束，这是 Orca 的做法；它没在做、只是话在等着换厂家的，停下的只是那句话，命令还在跑，要停用 `agentSession.stopTask`。在这之前说的、它还没拿到的话不会接着送，下次跟它说话时一起带上 |
| `room.tryAgain` | `seat` | 正在等额度的这一位现在就再试一次，不等到点，它接着做起来了才答。还是用完的就接着等。没答之前再叫几次都只算一次，这时说的话排在它后面，它接着做起来以后就听到。试过以后额度重读一遍；这一轮做成了，那个账号就不再算用完，不管那一家原来说几点恢复 |
| `person.waiting` | 无 | 等人决定的事。`notes` 是先问过的同事怎么说，要许可时 `detail` 是它要做什么，见下面的“许可” |
| `person.answer` | `question`（那件事的 `seq`），加 `choice` 或 `text` | 人的决定。要许可时只写 `text` 算拒绝，话会带给支持的 agent |
| `memory.history` | `companion` 或 `project` | 记过的每一条：谁记的、听谁说的、为什么 `why`、从哪天起、被哪条换掉。来自房间里的一句话时，`from` 是哪间房、谁说的 `by`、那句原话，`message` 是它的 `seq` |
| `memory.keep` | `companion` 或 `project`、`text`，可省的 `always`（不写就是每次都要）、`message`（由哪句话来的）、`replaces`（改正哪几条）、`why` | 人让它记下一条 |
| `memory.end` | `companion` 或 `project`、`id`，可省的 `why` | 人撤回一条，从下一轮起不再算数，已经开着的会话也会听到这条不算了。历史里还在 |

后台自己会说六件事：

- `makers.changed`：`makers.list` 答的变了，`makers` 是新的一份。
- `room.changed`：一间房变了，给它在 `cast.list` 里的那一条：有人说了话、开始或做完一件事、问了同事，或者改了名字。某一位的活在哪段会话里（`session`），刚知道时也说一次，窗口从那时起就能跟着看。
- `room.said`：有人说完了一段。`re` 是答的哪一条，人自己的话不重复说。`text` 为空是做完了但没写字；`failed`、`stopped` 表示没做完；停下时 `unheard` 列出它还没拿到的话的 `seq`。`goesOn` 表示说完这段时又有话插进来，它还在接着做。有 `handed` 的一条没有字，说的是另一家接手了：`from`、`to`、选了的模型 `model`，和交过去了什么，见[换厂家](#换厂家)。
- `room.writing`：某一位写到哪了，每次给全文。
- `room.waits`：某一位在等额度。`waits` 里的 `maker` 是等哪一家，`until` 是等到几点，那一家没说时是 `null`；不等了，`waits` 就是 `null`。
- `person.waiting`：等人决定的事变了，每次给整张单子。

每一位在自己的会话里干活，编号是座位的 `session`，agent 拿到第一句话以后才有。要看它用了哪些工具，用上面的 `agentSession.subscribe` 和 `history`。

- **话。** 人的每句话都会在房间里得到答复，失败和停下也会说出来。连着说的话一批一批送，前一批到了才送下一批。对方正在答同事时，人的话等它答完再送。没送到 agent 手里的，下次连同新的话一起送。对方正等着同事时人开了口，它就先不等，好早点听到。先后看它是哪一种：
  - Claude，和 Orca 要先停下才能把话给它的几家，一听到人说话就丢下手里的事，还当成是人不让做。所以等手里的 `ask_colleague` 和 `remember` 落定了才把话送进去，最多等 5 秒，等许可的时间不算。5 秒后还没落定，话照样送，并说明没有人拒绝、可以再做一次。
  - Codex 这类接着做，到下一步才读。所以先把话送进去，再让 `ask_colleague` 交回，它下一步就读到。5 秒后还没读到，再问就照常等同事。
  - 它自己别的工具会不会被打断，由 Orca 和那一家定。
  - 话插进来以前它已经答了的，单独记成房间里的一条，带 `goesOn`，插进来的话答在后面另一条里。要等它接着做起来才记，在那以前可能还没写完。话插进来时还没答的，它接着两件都答，分几段说的都在同一条里。只是边做边说的一句，后面紧跟着步骤，不算答复，这是 Orca 的分法。
- **自己做起来。** agent 有时没人叫也会开一轮，例如 Claude 留在后台的命令跑完了，它醒来接着做。后台照 Orca 记的认：这样的一轮，`userItemId` 是它自己。一开头就算这一位的一轮，和被叫起来的一样。它正干着房间的活时冒出来的，并进手上这一轮一起答复；它正答着同事，同事只拿到自己问的，它自己做的那份另外进房间。什么也没说没做的，例如重开以后只是记下“上次的命令没跑完”，房间里不提；人的话正赶上这时候，答在它的下一轮里，也只进房间一次。哪一家会这样，Orca 报了就算，不按厂家分。
  - 上一轮没做成或者被停下以后，在有人再说话之前，Orca 不替它另开一轮，它做的落在所有轮之外，什么时候完也不说。后台把这些也归成它自己的一轮：说完话 5 秒、做完别的 30 秒再没有动静，就算完。Orca 分不出一句话是说完了还是说到一半，停过 5 秒又接着说的，后面那半另起一条进房间。说过的那次失败不再说一遍。
  - 选了另一家，在它接手以前，醒来的仍由原来那一家做完，看得见、停得下、要许可进待办、说的话进房间，模型和许可照它原来的。
- **工具。** 每一位多两样 MCP 工具：`ask_colleague` 问在座的同事，`remember` 记住一件事。它们由后台在本机回环地址上提供，agent 问能不能用时后台直接答应，不问人。Claude 的询问写着工具的全名，照它认；别家的看同一轮里正在进行的那次调用，名字和参数都对得上才算。分不清时照常问人，别的服务里同名的工具也一样。同事 45 秒内没答完，或者人开口了，工具先交回，agent 用原话再问一次就接着等，不会问成两件事。它也可以先把这一轮结束：答复到了，后台叫它起来，把答复交给它。后台重开以后，窗口先直接对它的会话说话，它也带着这两样；但这两样要在房间的一轮里才能用，平时用会答一句现在不在干活。
- **许可。** 职责写了 `askFirst`，就先问那位同事。同事只能批这一次，长期有效的和标了只有人能答的都到人这里。同事和人看到的是同一件事：
  - `detail.calls` 是要许可的那次调用，每个写着工具名 `name` 和原样的参数 `input`，例如哪个文件、写什么进去。怎么显示由窗口定。`tool`、`command`、`file`、`mayChange` 是其中看得出来的几样，`command` 只有真是运行命令的才有，别的工具的参数碰巧叫这个名字不算，`reason` 是为什么要问，`refusals` 是哪几个选项等于不准。提选择题时 `detail.kind` 是 `choice`，`open` 说能不能用自己的话答。
  - `certain` 为 `false` 表示认不准是哪一次，例如询问只写着文件名，同一轮又有别的调用在进行。这时 `calls` 是可能的几次，全部列出，`mayChange` 一定是 `true`，`shown` 是那一家自己的说明。
  - 同事读到的也是整份参数。单段超过 20000 字的从那里截断，写明一共多少字、全文在人这里。
  - 走 ACP 的几家，参数超过 16 KB 时 Orca 在做完以前只留开头，`input` 就成了 `{ truncated, byteLength, head }`，人这里也没有全文。
- **卡住。** 被问的同事 10 分钟没有动静，也没有命令在跑，问题就转给人。等额度不算没有动静。
- **用完额度。** 房间里的一轮碰上用完，照[下面](#额度和用完了怎么办)换账号或者等，做完了才答复，不当成失败说出来。中间强行结束再打开，接着等，原话不再说一遍。那一家没说什么时候恢复的也等着，等到有别的账号可换，或者人再说一句。换过去的账号没有登录，也由 Orca 接着往下找。只有不会再自己接着做了，才说失败：连着换或等了 5 次、程序起不来、有人在它的会话里取消了，或者停在一个没有登录的账号上。最后这种会说出要重新登录哪一个；登录好或者改选别的以后，它不会自己做起来，再跟它说一句才接着做。刚换到没有登录的那个，人正好说了话，Orca 就不再往下找，哪怕后面还有能用的，也会要人登录这一个。不想等就用 `room.stop`。等的时候选了另一家，这一轮就停下，记一条 `stopped`，人再说一句由新的那家接着做。只有 Claude 和 Codex 这样，别家用完了照旧说失败。
- **模型。** 写什么就交给那一家，不在单子里的也照交，由它的 agent 自己接受或拒绝，和 Orca 一样。单子可能旧了，也可能只在某个项目自己的设置里才有。
- **改了从哪起算。** 职责、伙伴的 `nature`、项目的 `rules` 改了，都从下一轮起算，会话不换：后台把现在的整份说明放在那一轮的话前面，只说一次。插进正在做的那一轮里的话不带。agent 拿到过哪一份由 Orca 记着，换了厂家、清空过前情都会重说。

### 换厂家

同一位换一家来做，用 Orca 在同一段会话里换的那一套：选好的跟着下一句话去，原来那家手上没活了才换。什么时候换、换完以后的会话和账号都由它定，道衍写交过去的那段话，再守住一条：照人最后说的，不多也不少。

换手走到哪一步，后台自己不记。现在是谁在做、下一家拿到前情没有，看 Orca 存在那段会话上的；要换给谁、能做什么，每次用到时现问人那边。所以换到一半被强行结束、没起来，或者人改了主意，都接得上。

- **什么时候。** 原来那家正在答、留着后台命令，或者命令完了还欠一句话，都先不换，话在 Orca 的队里等。人用 `agentSession.stopTask` 停下命令就不用再等。人停掉的命令，有的家不会再为它醒来，Orca 却一直等那一声。后台看会话里那几条命令是怎么结束的：全是被停掉的，1.5 秒以后还没有动静，就收掉原来那家的程序，把话再交一次。收不掉就说没做成，再说一句会重试。下一家的程序刚在起时人按了停下，它占的位要等程序真的没了才还回来，后台等到那时才递下一句：早递了，Orca 会说起不来，或者一直留着不送。等的时候人停下了，这句就不送，马上停；改了交给谁或者能做什么，照等完那一刻的来。
- **改主意。** 还没有人拿到的话，在人改了交给谁或者能做什么以后收回来，照新的再交一次；选回原来那家，马上就交给它，不等命令。已经送出去的不追。
- **许可。** 还是这一位的那一份。接手的那一家没有这一档就每次都问。原来那家从选好到换完只会变紧，不会因为给下一家选得宽就跟着变宽。Orca 换的那一刻也只许变紧，所以一换完、下一家的程序启动以前，后台把许可设成人最后说的那一档，它第一轮就照这一档。程序起来要几秒，这期间 Orca 的记录不收改动，所以每次把话递给 agent 以前，后台再照人说的设一次；和它起来时的不一样，Orca 就换一个程序再递。
- **正做着时改许可。** 照 Orca 的来：这一轮照原来的做完，从人的下一句起换，它在会话里留一条 `notice:permission-next-message`，窗口照着显示。这时插进去的一句也是下一句，手上那一轮就到那里为止，不算没做成，窗口的提示里写明了这一点。收紧时不替人停下它，要停由人按 `room.stop`。从来不问人的那几家收紧也管不到，照样接着做。
- **交过去什么。** 房间里说过的话和问答是原话；原来那家做过的每一步写明做成了、没做成、被拒绝、没开始，还是说不准，留在后台的命令写明是做完了还是被停掉的，说不准的另列出来，让接手的先看有没有做成；还有它自己列的步骤，和问出去没回的。都标明是背景，和文件夹里现在的样子对不上时以文件夹为准。当时的记录另存一份 `before.txt`，和附件放在一起，每换一次存一份，不清理。它不一定是全文：一步的结果超过 64 KB，Orca 存的时候就只留开头和结尾，中间的哪里都没有了，所以这样的几步单独写明，要用中间那段得再读一次。Claude 读得到它要看的那一份，不为此问人；Codex 每次都问时读哪里都不问。
- **放不下时。** 模型能装多少，照那一家上次跑完说的记在 `windows.json`，按账号分。知道的先量，前情最多占一半；不知道的不猜，全给，那一家说太长才减半重来，直到放得下，或者没有可截的了，这时说明白是装不下。每次重来都让那一家另起一段，因为被它拒绝的话可能还留在它自己的记录里；这期间人又说的话排在后面一起重交，不会丢。没有换过厂家、自己的对话长到装不下，也这样重来。先截旧的工具结果和长回答，只留开头，写明多长、其余的在哪；再不够就从最旧的几步开始不带。人说的话最后才截，而且一句不少。
- **看得到。** 房间里的 `handed` 有 `said`、`steps`、`shortened`（截短了哪几样）、`left`（几条没带）、`lost`（哪几步的结果只留下了头尾）、`unknown`（哪几步说不准）、`out`、`tokens`、`holds` 和那份记录 `file`。换过去了但话还没送到就断了的，记在真的送到的那一次，`from` 照旧是原来那家；刚送到就断了的，重开以后补上。
- **换回来也一样。** 原来那家重新听一遍，包括中间那家做过的。Orca 只在一句话都没说就换回来时接回它自己的那段。
- **停不下的。** 脱离 agent 自己跑的程序，停下和换厂家都结束不了：Orca 在 Windows 上看 agent 自己退出就算收掉。

### 记忆

用 [lyntai](https://github.com/JiarongGu/lyntai) 存在 `memory.db` 里。伙伴的那份跟着伙伴走，只有它自己找得到。项目的那份由 `memory` 决定：

| `memory` | 存在哪 |
| --- | --- |
| `daoris`，不写也是它 | 这台电脑上，在这个项目里干活的都找得到 |
| `none` | 不存 |
| `documents` | agent 直接读写项目文件夹里的 `AGENTS.md` 和 `docs`，跟着文件夹走。是不是仓库都行，只要有文件夹 |

记的时候如果和现有的某条相近，工具会先列出来，由说话的 agent 说明是换掉还是并存。换掉的留作历史。没有接向量模型，所以项目的只按字词找；标成“每次都要”的不用找，每一轮都带上，一条不漏。伙伴自己的那份每一轮都带，最多 8000 字，先带最近记下和用过的，再加上按这句话找到的。没带上的照样算数，只是这次没说。撤回或换掉一条时，agent 前面听过的还在它的会话里，所以下一轮逐条告诉它哪几条不算了，项目的惯例也一样。这样的惯例伙伴和项目各最多 200 条、共 8000 字，再多就不收，由 agent 告诉人，合并几条或换掉旧的才能再记。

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

- `accounts.useComputer` 选了，那一家就改用本机的目录，也拿得到环境变量里的密钥。只是换个地方，不搬也不链接什么。
- `agentSession.create` 的 `account` 可以另指一个目录，要写绝对路径。OpenCode 的两个名字共用 `accounts/opencode`，不能另指，它自己的设置文件仍然读本机的。
- **Antigravity 不听这个目录。** 没选用时，它也用这个人自己的 `~/.gemini` 和那里的登录，Orca 还把每段对话的目录链接到那里。
- Kiro、Muse 和 Copilot 的登录，照 Orca 的代码看，不全在这个目录里，没选用时也可能用上本机的。
- 后台启动时，Orca 会看一眼 `~/.grok/auth.json`，只为知道登录过没有，不往外发。

## 花费只算道衍里的

令牌从那一家的程序自己留下的对话文件里数，只数数据目录的 `accounts/.claude/projects` 和 `accounts/.codex/sessions`。这个人在道衍外面用同一家程序做的事不在里面，也不去读。数的活在另一个线程里做，结果记在 `state` 里，下次只看变了的文件。

费用是假如照公开标价按量付费，大约要多少。订阅不这么收钱，它的额度是另一种计量，两样不互相换算。没有标价的模型不估，不写成 0。Claude 的文件里没有写力度，由后台记在 `state/efforts.json`，以前的对话就没有。话交给它之前那一刻记下是哪一家、多大力度，所以中途改的从下一轮起算，和 Orca 一样，换过厂家也各归各的。没有人选过力度时，等那一家说了自己用的是哪档再补上。这个文件坏了就当没有记过。

## 额度和用完了怎么办

额度照 Orca 的频率读：`accounts.subscribe` 之后，正在用的账号约 15 分钟一次，别的账号在开始看的时候和刚登录好时读一次。要新的就用 `accounts.refresh`，每个都重读，没在用的 Claude 账号一分钟里只读一次。换账号时 Orca 会丢掉新的那个读过的数，后台替它留着，`updatedAt` 是哪时读的。到了恢复的那一刻，`accounts.event` 自己再发一次，用完的不再写着用完。Claude 的问 `api.anthropic.com`，Codex 的问装好的 `codex` 和 `chatgpt.com`。带着账号时，后台自己只联这两处。

一轮做到一半用完了，那一轮以失败结束，接着：

1. 照人排的先后，从现在这个往后找，到底了绕回开头，换到第一个有余量的账号；读不到额度的放在最后试。在同一段对话里让 agent 从停下的地方接着做，原来的话不再说一遍。停用的跳过。对话里留一条“Moved to …”，`agentSession.status` 的 `accountId` 变成新的。换过去才发现那个账号没有登录，就再往下找；没有别的可换就停在那里，对话里说没有登录，是哪个账号看 `accountId`。登录好以后它可能自己接着做，也可能要人再说一句。
2. 都没有余量就等。`usageLimitContinue` 说在等什么：`resetsAt` 是这个账号恢复的时间，`continueAt` 是真正接着做的时间（和前者不同时才有），`switchResetAt` 是别的账号更早恢复的时间。`state` 是 `scheduled` 时到点自己接着做，`cancelled` 是人说了不要，`failed` 是试了几次都不成。
3. 等的时候登录了新的账号，或者人用 `accounts.select` 换了一个，马上接着做。再选一次本来就在用的那个不算换。
4. 等的时候后台被关掉或强行结束，再打开还在等。

到了恢复的时间，Orca 先等 15 秒，重读一次额度再动，所以会晚 15 到 40 秒；额度读不到时再多等 2 分钟。

所以窗口看到一轮失败时，要先看 `agentSession.status`：还有 `usageLimitContinue`，或者又在 `working`，就不是真的失败。连着换或等了 5 次还没做完，就停下等人。那一家没说什么时候恢复的，要等有别的账号可换，或者人再说一句。

这一套只有 Claude 和 Codex 有。

## 许可

`permission` 是 `ask`（每次都问）、`accept-edits`、`auto` 或 `full-access`（完全放行），各家 agent 支持其中几种，给了它没有的就报错，并说出它有哪几种。Pi 和 Auggie 从来不问，所以总是完全放行，随时开得了，也写得进职责。

不写就照人给大家定的（`person.allow`），那一家没有这一档就每次都问。Copilot 和 Antigravity 有没有 `auto` 要看账号，程序起来才说得出。Orca 只在一段对话头一次启动时退到每次都问，往后每句都拒绝；所以后台记住这一家没有，它的对话都改成每次都问，后台重开以后再问一次。会话里说过一次就不再说，人自己又选了这一档才再说。去过这一家又换回来的，不受影响。人没有定过，就是完全放行：这一档直接读 Orca 的默认设置，不另写。原来开着的会话在后台启动时也改成现在该有的那一档，所以改了默认、或者从默认是“每次都问”的旧版升上来，都不用一段段去改。

- **每次都问**：`commands` 里是每个询问的整条命令，`mayChange` 列出可能改动东西的，人可以拒绝。只有看得出问的是哪一次调用、而且那次调用只是读，才不列进 `mayChange`，其余一律列上。道衍不会另外提醒命令里的变量是空的。
  - 询问本身不一定写着命令：Grok、OpenCode 这类只给一个标题，Claude 的超过 4000 字符会截断。这时命令取自同一轮里没结束的那次工具调用。只有标题而同时又有几次，就算分不清，哪怕标题和其中一次对得上：`commands` 里没有它，`mayChange` 里有。
- **完全放行**：道衍这边什么都不拦。目录变量为空的删除命令，例如 `rm -rf "$BUILD_DIR"/*`，会照样执行。

## 数据和进程

所有东西都写在 `--data` 指的目录里，临时文件也是，除非某一家选用了本机的登录，或者用的是 Antigravity：内核的记录在 `daoris.db`，记忆在 `memory.db`，没有目录的项目在 `rooms/<编号>` 里干活。登录信息在 `accounts` 和 `state` 里，这个目录不要给别人。

`host.json` 只认两样：`commands` 指定某家 agent 对话时用哪个程序启动，`computerSignIn` 列出选用本机登录的 agent。写了别的，agent 的名字写错，或者给 Claude、Codex 选用本机登录，后台说明原因，不启动。

一个目录只许一个后台：第二个会说出谁在用，以退出码 3 结束。前一个被强行结束的，后来的可以直接接手。

平时只有这一个进程。每个开着的会话多一个 agent 的进程；列模型、读额度、存回退点时会临时起几个很快结束的。没有守护进程。在 Windows 上，后台一结束，它启动的程序也跟着结束，被强行结束时也一样。

强行结束后再打开，会话都在。没答完的那一轮标成 `interrupted`，没答复的询问作废，并有一句话说明停在哪。Claude 和 Codex 已经写出来的都留着；Grok、OpenCode 这类走 ACP 的，正在写的那一段只留到上一次存盘的地方，可能丢掉大半。正常关掉时哪家都不丢。它不会自己重做，等人再说一句才接着往下。用完了在等的不算，那些到点自己接着做。房间里的不用等：没做完的那一轮会用原来的会话接着做，强行结束前没答的问题还在 `person.waiting` 里。人刚答完、答复可能还没到 agent 手里就被强行结束的，会再问一次。

## 退回和删除

每一轮开始前，Orca 把工作区的样子存进项目自己的 git 仓库。`itemId` 是人说的一句话，退回就是回到说这句话之前：它和它后面的都从对话里拿掉，agent 也不再记得。`restoreFiles` 为 `true` 时文件一起退，不写就只退对话。

文件要先看再退：

1. `agentSession.rewindCheckpoint` 答 `files`，每个有 `path` 和 `change`：`overwritten` 改回去，`deleted` 删掉，`brought back` 找回来。人在这之后自己改的也在里面。`path` 从工作区算起；工作区是仓库里的一个子目录时，只退这个子目录。退不了时 `canRestoreFiles` 是 `false`，`reason` 说为什么，例如 `non-git`、`no-checkpoint`、`workspace-busy`。
2. `agentSession.rewind` 带上它答的 `seen`。从看过到现在，文件又变了就不退，要重新看。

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

`test/stand-in.mjs` 代替四家 agent 的程序，说它们各自真实的协议，也代替登录和额度，里面的登录信息都是假的。`test/notice.mjs` 是它在房间里照着做的剧本。测试时由 Node 自己禁止后台联网、禁止写测试目录以外的地方，主目录换成测试目录里的一个。里面预先放着这个人自己的 Claude 和 Codex，环境变量会指到的别处也放一份；每次关掉后台都核对，多了、少了、改了一个文件，或者多出一个链接的名字，就不通过。对话和房间那两组只要被禁止过一次就不通过，房间的只放行本机回环；账号那一组只许想联那一家自己的服务器。除了 `node`、`git` 和 Windows 自带的程序，什么都不许启动，PATH 上也只有替身，所以不会碰到本机装着的、已经登录的 agent。登录的网页也由替身给，在本机上等人回来。哪一步要开窗口，测试就不通过。人自己的 PowerShell 配置也不运行：测试的主目录里有 `profile.ps1` 就用它，没有就当这台电脑上没有 PowerShell。
