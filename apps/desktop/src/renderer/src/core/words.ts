// What the window itself says. What a component says is in the component library.
import { defineWords, useTable } from "@daoris/ui/foundation";

const zh = {
  name: "道衍", me: "你",
  nav: { start: "新对话", home: "首页", inbox: "待办", times: "定时", members: "成员", settings: "设置", search: "搜索", accounts: "账号", hideList: "收起侧栏", showList: "展开侧栏", unread: (n: number) => `${n} 项有更新`, needs: (n: number) => `${n} 件事等你`, lapsedOne: (maker: string) => `${maker} 要重新登录`, lapsed: (n: number) => `${n} 个账号要重新登录` },
  menu: { all: "菜单", file: "文件", edit: "编辑", view: "视图", help: "帮助", folder: "打开项目文件夹…", undo: "撤销", redo: "重做", cut: "剪切", copy: "复制", paste: "粘贴", selectAll: "全选", back: "后退", forward: "前进", list: "显示侧栏", beside: "显示概览", keys: "快捷键", intro: "怎么用道衍" },
  intro: ["登录一个账号，然后用自己的话说想做什么。可以直接说，也可以交给一位伙伴，或者请几位一起在会议室里做。", "做的过程里可以随时插话或者停下。只有你能决定的事会放进待办，答一次就够。", "做出来的文件和改动，在对话旁边的“产物与文件”里。"],
  tray: { open: "打开道衍", leave: "退出，手上的事下次接着做" },
  host: { starting: "正在打开…", gone: "后台停了，正在做的事都停在原处。", closed: "后台自己关了，东西都存好了。", again: "重新打开" },
  start: {
    ask: "今天想一起做什么？", askIn: (project: string) => `在 ${project} 里做什么？`, withWho: (who: string) => `想和${who}聊什么？`, withWhoIn: (who: string, project: string) => `想和${who}在 ${project} 里做什么？`,
    placeholder: "想聊点什么，或交代一件事…", people: "伙伴", place: "选择项目或文件夹", nowhere: "不归项目", nowhereNote: "文件放在道衍自己的目录里", known: "带上项目的记忆", without: "不带项目的记忆", knownNote: "大家在这个项目里学到的。伙伴自己记得的总带着",
    connect: "登录一个账号就可以开始", manage: "管理账号", needAccount: "先登录一个账号", active: "进行中", ideas: "可以做的", ideasNote: "伙伴自己四处看看时想到的。点一下放进输入框，你看过再发。", noIdea: "不用了", results: "结果", all: (n: number) => `全部 ${n} 个`, less: "收起",
    tries: ["帮我把周末要做的事排一下", "写一份给邻居的停水通知", "看看这个项目现在做到哪一步了"], another: "换一个", firstOne: "请一位伙伴来，记得你说过的事",
    orUse: "已经装好的也能直接用", getOne: "做事的是各家自己的程序，先装一个", orGet: "也可以装一个", unread: (n: number) => `只看没看过的 ${n}`, seen: "都看过了",
  },
  /** That agents act without asking. */
  unasked: {
    title: "做事不先问你", note: "它们改文件、运行命令都不先问，有几家还不进沙箱。只在信得过的项目里这样用。", on: "哪位伙伴、哪段对话要另定，随时能改。", off: "关着就每次都先问你。哪位伙伴、哪段对话要另定，随时能改。",
  },
  people: { title: "请谁来", search: "搜索名字、性子、厂家或模型", alone: "谁也不请，直接说", done: "完成", manage: "管理", none: "没有找到。", addCompanion: "添加伙伴", create: (name: string) => `新来一位，叫“${name}”` },
  talk: {
    search: "在对话里查找", results: "产出", overview: "概览", files: "产物与文件", beside: "概览", changes: "改动", contents: "文件夹", closeBeside: "关上", placeholder: "输入消息", everyone: "在座的各位", everyoneToo: ["所有人", "大家", "全部"], everyoneSays: { usual: "没点名时都答", free: "没点名时闲着的答", turns: "没点名时轮着答，一次一位" } as Record<string, string>, named: "点了名的", namedNote: "没点名时谁也不答", unchanged: (why: string) => `没改成由谁来答：${why}`, here: "在座的", writing: "正在写", thinking: "正在想", waits: (until: string) => `额度用完了，${until} 接着做`, failed: "没有做成。", helper: "帮手", sentBy: (who: string) => `${who}派出来的帮手`, timed: "到点自己做的", room: "会议室", cameFrom: (who: string) => `${who} 交来的消息`, came: "道衍叫它接着做", inFolder: (path: string) => `这件事在这个文件夹里做：${path}`,
    switched: (from: string, to: string) => `从 ${from} 换成 ${to}`,
    /** What Orca writes into a conversation about the accounts. What is not here is shown as it came. */
    notes: [
      [/^Moved to (.+?)\.?$/, to => `额度用完了，换到“${to}”接着做`], [/^(.+) isn't signed in\. Switched to (.+)\.$/, (from, to) => `“${from}”要重新登录，换到“${to}”接着做`], [/^All saved .+ accounts are out of/, () => "几个账号都用完了，有一个恢复就接着做"],
      [/You only have one .+ account saved/, () => "额度用完了，没有别的账号可换"], [/your other accounts are paused/, () => "额度用完了，别的账号都关着"], [/Your other accounts need signing in again/, () => "额度用完了，别的账号要重新登录"], [/^(.+) isn't signed in, and no other/, who => `“${who}”要重新登录，别的账号也接不了`],
      [/^Memory updated(?: · (.+))?$/, (what = "") => `它的记忆有改动${what && "："}${what.replace(/(\d+) added/, "添了 $1 条").replace(/(\d+) removed/, "去掉 $1 条").replace(/(\d+) notes? changed/, "改了 $1 篇笔记").replace(/(\d+) changes?/, "$1 处").replaceAll(", ", "，")}`],
      [/^Context cleared/, () => "从这里起，前面说过的它不再记得"], [/^Forked from/, () => "从另一段对话接过来的，前面是抄过来的"], [/^Updated soul applied$/, () => "它的性子改了，从这里起照新的"], [/^Memory edited outside this chat$/, () => "它记得的在别处改过了"], [/^Updated soul applied · Memory edited/, () => "它的性子和记得的都改过了，从这里起照新的"],
      [/^File changes were interrupted before completion\.$/, () => "改文件改到一半被打断了"],
    ] as [says: RegExp, told: (...names: string[]) => string][], facts: { input: "读入的令牌", cached: "从缓存读的令牌", output: "写出的令牌" }, empty: "从这里开始", archive: "归档", unarchive: "取消归档", anew: "另起一个话头", branched: (title: string) => `${title}（另开的）`, quiet: "不提醒", loud: "恢复提醒", unread: "标为未读", folder: "打开文件夹", open: "用它自己的程序打开",
    stays: "不换了", comes: (maker: string) => `下一句起换成 ${maker}，说过的和做过的一起带过去`,
    /** What was asked of the conversation itself, and what Orca writes down beside what was said. */
    commands: { compact: "你让它把前面的压短", clear: "你让它从头开始，前面的不再带着" } as Record<string, string>,
    kept: {
      closed: { quit: "道衍关上了，手上的停在这里", update: "道衍更新重开了，手上的停在这里", crash: "道衍意外停了，手上的断在这里", reboot: "电脑重启了，手上的断在这里" } as Record<string, string>,
      and: "；", due: (name: string) => `到点了：${name}`, time: (name: string, isNew: boolean, next: string) => `${isNew ? "定了时" : "改了定时"}：${name}${next && `，下一次 ${next}`}`, waited: { event: name => `等的事来了：${name}`, deadline: name => `到时候了：${name}`, expired: name => `等过了头，不等了：${name}` } as Record<"event" | "deadline" | "expired", (name: string) => string>,
      notBegun: (name: string, why: string) => `到点没做成：${name}。${why}`, tool: (name: string) => `它给自己加了一样工具：${name}`, came: (name: string, isDone: boolean, what: string) => `${isDone ? "定时的做完了" : "定时的没做成"}：${name}${what && `。${what}`}`, tidied: (n: number) => `整理了记得的，改了 ${n} 处`,
      short: (before?: number, after?: number) => before && after ? `把前面的压短了：${Math.round(before / 1000)}k → ${Math.round(after / 1000)}k 令牌` : "把前面的压短了", took: (title: string) => `记下一件事：${title}`, changed: (title: string) => `改了这件事的写法：${title}`, stands: (title: string, to: string, note: string) => `${title}：${to}${note && `，${note}`}`, said: (isMe: boolean, title: string, text: string) => `${isMe ? "你" : "它"}在“${title}”上写：${text}`,
    },
    fromNext: (mode: string) => `从你的下一句起用“${mode}”。现在就插进去说，手上这一轮会断在那里。想马上换，先停下这一轮`, noAuto: (maker: string) => `${maker} 的这个账号没有“自己判断”这一档，所以改成每次都问`,
  },
  /** What is done when its time comes. */
  times: {
    title: "定时要做的", soon: "接下来一天", add: "新的定时", edit: "改一改", none: "还没有定时要做的事", note: "道衍开着、电脑醒着才会做。错过不到 12 小时的，打开后补做一次。也可以直接跟伙伴说“每天早上九点……”。", waits: "等一件事发生", hourly: (minute: number) => `每小时的第 ${minute} 分`, agentOf: (maker: string) => `${maker}，不请伙伴`,
    nobody: "做这件事的伙伴已经不在了", rests: (name: string) => `${name} 歇着，不会做`, gone: "那次的对话已经不在了", often: "这么密，额度会用得很快。",
    cannot: { noTime: "还没选时刻", noDays: "至少选一天", past: "这个时刻已经过了", far: "最远只能定到 360 天以后", minutes: "一天做几次时，几个时刻的分钟得一样，例如 9:00 和 18:00", hours: "时段要从整点到整点，后面的晚于前面的", every: "只能隔 5、6、10、12、15、20、30 分钟，或者整小时", lastDay: "“最后一天”现在定不了，可以选 28 日" },
  },
  /** Somebody new whom a companion proposes. */
  offer: { watches: "看着什么", does: "做什么", reports: "怎么回报", times: "想定的时", maker: "由谁来做", take: "请进来", came: (name: string) => `${name} 来了`, speak: "说句话", look: "看看设置", gone: "请进来过，后来移除了", nobody: "提议的那位已经不在了", taken: (name: string) => `已经有一位叫 ${name}，先给那位改个名字` },
  /** What a companion has under way. */
  work: {
    states: { planned: "打算做", working: "在做", waiting: "等外面", needs_you: "等你决定", done: "做完了", canceled: "不做了" } as Record<string, string>,
    title: "伙伴手上的事", note: "伙伴把每件要交的东西记成一条，做到哪了写在这里。", under: "手上的", over: "做过的", none: "没有伙伴在做的事。交代一件事，它会自己记下来。", nobody: "请一位伙伴来，交给它的事会记在这里。", noneOver: "还没有做完的。", stands: "做到哪", means: "做到什么算完", say: "写一句给它", sayHint: "它会看到，接着往下做", send: "发给它",
    finish: "算做完了", drop: "不做了", again: "接着做", later: "稍后再说", tomorrow: "明天再问我", week: "下周再问我", give: "交给", talk: "去那段对话", sleeps: (until: string) => `${until} 再问`,
    made: "记下了这件事", now: (to: string) => `改成“${to}”`, changed: "改了写法", linked: "连上了别的", passed: "换了人做", you: "你",
  },
  /** What was changed in a folder of a repository, and the copies of one that helpers work in. */
  changes: {
    programs: { terminal: "在这里开命令行", code: "用 VS Code 打开" }, ways: "打开文件夹和别的", reading: "正在看改了什么…", unread: "没有读到改动", none: "没有改动", uncommitted: (n: number) => `${n} 个文件没提交`, ahead: (n: number, into: string) => `比 ${into} 多 ${n} 次提交`, taken: (into: string) => `${into} 里都有了`,
    review: (n: number, how: string) => `合入请求 #${n} · ${how}`, reviews: { closed: "关掉了", merged: "合进去了", draft: "草稿" } as Record<string, string>, checks: { pending: "正在检查", success: "检查都过了", failure: "检查没过", neutral: "等人看" } as Record<string, string>,
    words_: { send: "记下", draftComment: "还没说" }, remarked: "我看了改动，下面几处要改：", at: (file: string, lines: string, isOld: boolean) => `\`${file}\` 第 ${lines} 行${isOld ? "（改之前的）" : ""}：`, untold: (n: number) => `写了 ${n} 处，还没告诉它`, tell: (who: string) => `告诉 ${who}`, told: (who: string) => `已经告诉 ${who}`, nobody: "没有人在这里做，批注先留着",
    what: "这次改了什么", words: "让它看了写一句，用一点额度", commit: (n: number) => `提交 ${n} 个文件`, send: (n: number) => `推送 ${n} 次提交`, most: (n: number) => `改动太多，只列出前 ${n} 个文件`,
  },
  copies: {
    title: "副本", note: "请帮手在仓库里做事时，每件活有自己的一份，互不影响。做完由伙伴自己合回来。都提交了，又合完了或放了七天的，会自己收走，说过的话都留着。", none: "现在没有副本。", in: (project: string) => `${project} 的副本`, gap: "", look: "看改动", busy: (who: string) => `${who} 正在里面做`, was: (who: string) => `${who} 在里面做过`,
    remove: "删掉这份副本", ask: (name: string) => `删掉副本“${name}”？`, stops: (who: string) => `${who}还在里面做，会停下。`, loses: (n: number) => `有 ${n} 个文件没提交，删了就没有了。`, keeps: (n: number) => `还没合的 ${n} 次提交留在这条分支上。`, stays: "说过的话都留着。", cleaned: (names: string) => `自己收走了：${names}`,
    base: "副本从哪条分支开", baseNote: "做完也合回这一条。", usual: (name: string) => name ? `照平常：${name}` : "照平常", gone: "它做事的那份副本已经收走了，这段只能看",
  },
  /** What a companion does by themselves, and what they have to do it with. */
  habits: {
    looks: "自己四处看看", looksNote: "隔一阵看一遍有什么在等你、接下来能做什么，列几条建议放在首页。只看，不动手。每看一次都用你的额度，所以平常关着。", cannot: (maker: string) => `只有 Claude 和 Codex 的伙伴会，${maker} 不会。`, when: "多久一次", days: "哪几天", every: { "every-4h": "每 4 小时，8 点到 20 点", "every-2h": "每 2 小时，8 点到 20 点", "twice-daily": "8 点和 13 点", mornings: "每天早上 8 点" }, workdays: "工作日", allDays: "每天", focus: "重点看什么", focusHint: "重点看什么，例如“谁的生日快到了”。不写就看有什么在等你", looking: "正在看…", lastLooked: "上次看是", neverLooked: "还没有看过", lookNow: "现在就看",
    nights: "整理记得的", nightsNote: "把一天里说过的理一遍：新知道的记下来，过时的换掉，重复的并起来。用一点额度。", nightly: "每天夜里", weekly: "一周一次", from: "几点以后", fromAt: (at: string) => `${at} 以后`, tidying: "正在整理…", tidied: (n: number) => `整理过，改了 ${n} 处`, undone: "整理过，后来撤回了", neverTidied: "还没有整理出什么", undo: "撤回这次", tidyNow: "现在整理", notNow: { busy: "它手上还有一轮没做完，做完了再来。", running: "已经在做了。", paused: "它歇着，先别让它歇了。" } as Record<string, string>, turnedOff: "连着几次没整理成，它自己停了。再打开就接着试。",
    skills: "会的本事", skillsNote: "它自己写下来的做法，和从项目里学的。选了项目开始做事时，那个项目教的会自己带上。", noSkills: "还没有自己写下来的。跟它说“把这个做法记成一项技能”，它就会写。", skillFolder: "打开文件夹", fromProject: (name: string) => `带上“${name}”教的`, comma: "、",
    tools: "外接工具", toolsNote: "地图、日历、数据库这些别处的东西。它也会听你的话给自己加，加了就在这里。", shared: "用大家共用的", noShared: "现在还没有。加一次，每一位都能用。", dropTool: (name: string) => `去掉 ${name}`,
  },
  tools: {
    title: "外接工具", note: "加一次，每一家的 agent 都能用，登录也只登一次。", manage: "加共用的工具", here: "已经加了的", none: "还没有外接工具", noneNote: "比如地图、日历、文档。很多服务的说明里写着它的 MCP 地址，或者一行命令。",
    add: "加一个", addNote: "把说明里给的那一段贴过来：网址、命令，或者一段配置都行。命令会在这台电脑上运行，只加信得过的。", source: "网址、命令或配置", sourceHint: "https://…\n或 npx -y …", name: "名字", nameNote: "不写就用它自己的。只能用字母、数字、- 和 _。", addIt: "加上",
    whose: "给哪几家用", everybody: "每一家", some: "其中几家", where: "在哪几个项目里用", allProjects: "所有项目", someProjects: (n: number) => `${n} 个项目`, more: "更多", test: "试试连不连得上", works: "连得上", signIn: "登录", signOut: "退出登录", signedOut: "还没有登录", waiting: "在打开的网页里点同意，这里会自己接上。", keyMissing: "它要的密钥没有了，去掉再加一次。", removes: "每一位都用不到它了。登录也一起去掉。",
    troubles: { "sign-in": "要先登录", failed: "连不上", unconfirmed: "没有回音，不确定连没连上" } as Record<string, string>, failures: { unsupported: "它的登录方式这里还不支持。", unavailable: "连不上它，看看地址对不对。", denied: "网页上没有同意。", expired: "等得太久，这次登录失效了。", "no-keyring": "这台电脑没有地方安全地存登录。", other: "没有登录成功，再试一次。" } as Record<string, string>,
  },
  /** The makers' own programs. */
  programs: {
    title: "各家的程序", note: "做事的是各家自己的程序，装在这台电脑上，道衍不带。在这里登录、更新，装新的。", here: "装好的", away: (n: number) => `还没有装的 ${n} 家`, nothing: "这台电脑上还没有装任何一家。先装一个，就能开始。", look: "看看有没有新版", newer: (was: string, now: string) => `有新版：${was} → ${now}`, update: "更新", brings: (models: string) => `新版才用得上：${models}`, comma: "、",
    signIn: "登录", apart: "在命令行里登一次。只给道衍用，和你平时在命令行里登的分开。", shared: "在命令行里登一次。和你平时在命令行里用的是同一个登录。", then: (what: string) => `打开以后输入 ${what}。`, openLine: "打开命令行登录", check: "看看登上了没有", works: (n: number) => n ? `登上了，有 ${n} 个模型` : "登上了",
    usesComputer: "用这台电脑上本来的登录", usesComputerNote: "你在命令行里登过的那个，连同环境变量里的密钥。从它下次开始做事起。", usesKeysNote: "环境变量里的密钥也给它。从它下次开始做事起。",
    program: "用哪个程序", programNote: "不写就用命令行里找得到的那一个。", keep: "保存", get: (maker: string) => `安装 ${maker}`, install: "打开命令行安装", copy: "复制命令", inAccounts: "在“账号”里登录，可以有好几个。", noLine: (names: string) => `这几家没有给这个系统的安装命令，照它们自己网站上的说明装：${names}。`,
  },
  folder: { title: "文件夹里的", none: "这个文件夹是空的。", reveal: "在文件夹里指给我看" },
  fresh: { menu: "拿一个仓库，或新建项目…", title: "新的项目", ways: { web: "从网址拿一个", new: "空文件夹", git: "空仓库" }, url: "仓库的网址", urlNote: "照网页上“Clone”给的那一行贴过来。", where: "放在哪", choose: "选一个文件夹", there: (path: string) => `会放在 ${path}`, begin: "建好就开始", fetching: "正在拿…", leave: "算了" },
  /** At the box to speak in. */
  box: {
    does: "它能做的", files: (project: string) => `${project} 里的文件`, noFile: "没有找到这个文件", commands: { compact: "把前面说过的压短，腾出地方", clear: "从头开始，前面的不再带着" } as Record<string, string>,
    clear: "从头开始", askClear: "从头开始？", noteClear: "前面说过的还看得见，但它不再记得。它自己记在记忆里的、做出来的文件都还在。", sendKey: "怎么发送", sendKeys: { enter: "回车", "mod+enter": "Ctrl + 回车" }, sendKeyNote: "另一种是换行。", reply: "回他", refused: (what: string) => `自己判断时没有放行：${what}`, over: "这一轮接不上了，直接说要它接着做什么。", once: "准这一次", allowed: "准了这一次",
  },
  leave: {
    may: { command: "可以运行这条命令吗？", edit: "可以改这个文件吗？", read: "可以读这个文件吗？", tool: "可以用这个工具吗？", plan: "照这份计划做吗？", page: "要你在浏览器里打开这一页" },
    line: { command: (what: string) => `运行 ${what}`, edit: (what: string) => `改 ${what}`, read: (what: string) => `读 ${what}`, tool: (what: string) => `用 ${what}`, plan: (what: string) => `照计划做：${what}`, page: (what: string) => `打开 ${what}` },
    /** What the makers' programs call the ways to answer. What is not here is shown as it came. */
    answers: { Allow: "允许", "Allow for this session": "这段对话里都允许", Deny: "拒绝", Reject: "拒绝", Stop: "停下", "Approve plan": "照这份计划做", "Keep planning": "先不做，再改改计划", "Open sign-in page": "打开这一页", Accept: "同意", Decline: "不同意", Yes: "是", No: "不" } as Record<string, string>,
  },
  run: {
    label: (who: string) => `${who}用的模型和力度`, title: (who: string) => `${who}用哪个模型`, usual: "默认模型", reading: "正在问有哪些模型，头一次要等一会儿", unread: { unread: "没有读到有哪些模型", notSignedIn: "登录以后才读得到有哪些模型", cliMissing: "没有找到它的程序", agentCommandNotRunnable: "它的程序运行不了" } as Record<string, string>, before: (why: string) => `${why}，先用上次读到的`, unlisted: "它的单子里没有列出来，仍照它去做，那一家可能不收", again: "重新读取", next: "手上这一轮做完再换，之后都用它。",
    paces: { usual: "平常", fast: "快一些", fastNote: "同一个模型，答得更快，额度也用得更多。" },
    plan: "计划", plans: "先说计划，不动手", plansNote: "它先看、先想，把打算怎么做写出来，等你点头再动手。",
    efforts: { minimal: "最低", low: "低", medium: "中", high: "高", xhigh: "很高", max: "最高", none: "不想" } as Record<string, string>,
    /** What the makers call the parts of what a model holds. What is not here is shown as it came. */
    parts: { messages: "对话", "system prompt": "系统提示", "system tools": "自带工具", "mcp tools": "外接工具", "memory files": "说明文件", "custom agents": "下手", skills: "技能", "mcp tools (deferred)": "外接工具", "system tools (deferred)": "自带工具" } as Record<string, string>,
    blind: "这一家不看图，会告诉它文件在哪", tooLarge: (most: number) => `超过 ${most} MB，放不进来`,
  },
  waiting: { title: "等你决定", none: "没有等你决定的事。", unsure: "说不准是哪一步，可能是下面这几件：", all: "内容", cut: (bytes: number) => `太长了，那一家只交来开头这一段，全的有 ${bytes} 字节。`,
    /** What the makers' programs call what they give a step. What is not here is shown as it came. */
    given: { tool: "工具", description: "说明", timeout: "时限（毫秒）", run_in_background: "放到后台", replace_all: "全部替换", dangerouslyDisableSandbox: "不进沙箱" } as Record<string, string>,
  },
  overview: { title: "概览", steps: "步骤", tasks: "后台", silent: "它没有说输出写在哪里，这里看不到内容。", place: "文件夹", people: "谁在做", ownFolder: "会话文件", made: "产出", under: "手上的事", toolCount: (n: number) => `连上了，有 ${n} 样`, reach: { connected: "连上了", pending: "正在连", "needs-auth": "要先登录", failed: "连不上", disabled: "关着", "not-started": "开始做事时连", unreported: "它没有说连没连上" } as Record<string, string>, sent: "派出去的", helping: { "needs-you": "等你点头", running: "在做", waiting: "在等", done: "做完了", failed: "没做成" } as Record<string, string>, stop: "停下", invite: "请人来", leaves: "请出去", nobodys: "原来固定由它接话。现在点了名才有人答，可以在“发给”里改。", git: "仓库", copy: (branch: string) => `副本 ${branch}`, ways: "打开文件夹和别的", plain: "不是仓库，没有版本可以回去", remembers: "记得什么" },
  learn: {
    menu: "记住这句", title: "记住", shared: "这个项目的，在里面干活的都看得到", about: (words: string) => `由这句话来的：“${words}”`, own: "它自己的，换项目、换厂家都带着", keep: "记住", kept: "记住了，从下一轮起算数", by: { "the person": "你", "they themselves": "它自己", "a night": "夜里整理", "taken back": "撤回来的", "the page": "它自己" } as Record<string, string>,
  },
  back: {
    menu: "退回到这句之前", ask: "退回到这句之前？", note: "这句和它后面说的、做的，都从对话里拿掉。这句话会放回输入框里。", action: "退回", files: "文件也放回那时的样子", filesNote: "下面这些会变，你自己后来改的也算在内。", looking: "正在看哪些文件会变…", same: "文件和那时一样，不用放回。", stay: "文件留着现在的样子：这里没有存下那时的。", more: (n: number) => `还有 ${n} 个`,
    changes: { overwritten: "改回去", deleted: "拿掉", "brought back": "放回来" },
  },
  before: {
    kind: "升级前的", pageNote: "道衍换过底子。哪些和原来不一样，没带过来的在哪儿。", notice: "道衍换了底子，有几样和原来不一样", waits: (n: number) => `有 ${n} 段话你写了没发出去，都留着`, look: "看看", unsent: "没发出去的话", take: "放进新对话", drop: "不要了", files: (n: number) => `${n} 个文件`, onlyFiles: (n: number) => `${n} 个文件，没有写字`, changed: "和原来不一样的",
    rooms: (n: number) => `原来的 ${n} 段对话都在列表里，只能看。要接着做，在那段对话里点“开新的接着做”。`, kept: (name: string, mode: string) => `${name}能做什么和原来一样：“${mode}”。`, everybody: (roles: string, mode: string) => `你给“${roles}”选过“${mode}”。职责没有了，所以现在谁都照“${mode}”，在“常规”里可以改。`, renamed: (was: string, name: string) => `有两位都叫${was}，后一位现在叫${name}。`, folder: (name: string, folder: string) => `“${name}”原来没有文件夹，或者找不到了，现在用 ${folder}。`,
    roles: "原来的职责", rolesNote: "现在没有职责这一层了。要用的话，把下面的字放进伙伴的性子里。", records: "原来的记录", listed: "升级前的，只能看", file: "一个字没动，都在这两个文件里：对话和名单，还有记忆。", readOnly: "这是升级前的对话，只能看", withWords: "你写了没发出去的话会一起带过去", goOn: "开新的接着做",
  },
  remove: { action: "移除", talk: "删除", askTalk: "删掉这段对话？", noteTalk: "说过的都没有了，正在做的也停下。做出来的文件留着。", askRoom: "删掉这间会议室？", noteRoom: "说过的都没有了，另起的话头也一起。在座的伙伴都还在，做出来的文件留着。",
    thread: "另起的话头不能单独删，可以归档。删掉那间会议室，它就一起没有了。", home: (who: string) => `这是${who}一直在的那段，定时的结果都写在这里，不能删。可以归档。`, helpers: "它派出去的帮手还没收工，等做完再删。", busy: "现在删不了，等它停下再试。", ask: (name: string) => `移除“${name}”？`, note: "以后挑不到它了，它记得的也一起没有了。它的文件夹留着。", project: "以后不再列出来。文件夹和里面的文件一个也不动，对话和记得的都还在，再加回来就又看得到。" },
  members: { title: "成员", companions: "伙伴", rests: "歇着", rest: "让它歇着", wake: "别歇了", resting: "没有在做的事", talks: (who: string) => `和${who}的对话`, find: "搜这些对话里说过的", noTalks: "还没有说过话。", notFound: "没有找到。", none: "还没有伙伴。伙伴有自己的名字和性子，记得自己的经历，在哪个项目里都是同一位。" },
  settings: {
    title: "设置", back: "返回",
    general: "常规", generalNote: "语言、外观和提醒，只管你自己的窗口。", look: "语言与外观", language: "语言", theme: "外观", system: "跟随系统", light: "浅色", dark: "深色", density: "疏密", comfortable: "宽松", compact: "紧凑", textSize: "字号", small: "小", medium: "中", large: "大", writing: "写字", reach: "连接", proxy: "代理", proxyNote: "连不上那几家时填。登录、各家的 agent 和读额度都走它，git 照它自己的设置。空着就照系统的。", proxyTroubles: { tooLong: "太长了", invalid: "要写成 http://地址:端口 这样", unsupportedProtocol: "只能是 http、https 或 socks", missingHost: "少了地址" }, away: "你不在的时候", awake: "有人在做事时，电脑不睡", stays: "关上窗口也接着做", staysNote: "窗口收到任务栏右边的小图标里，要停下就在那里退出。关着时，关窗就停，下次打开接着做。", alerts: "提醒", alertsNote: "只在窗口不在眼前时。哪位伙伴、哪段对话不想听，可以单独关。", tellsNeeds: "有事等你决定", tellsDone: "做完了", tryIt: "试一下", tried: "提醒会这样出现",
    work: "做事", may: "默认能做什么", mayNote: "哪一家都照这个。伙伴或一段对话里另选了的，照那里的。正在做的那一轮照原来的做完。",
    arrange: "没点名时谁来做", arrangeNote: "点了名的总是那一位做。会议室里该由谁答，在那一间的“发给”里选，这里定的是他们怎么排。", arrangements: { usual: ["照平常", "该答的都答"], free: ["谁闲谁做", "只有闲着的答，都在忙就都交给"], turns: ["轮着来", "一次一位，挨个接话"] } as Record<string, [string, string]>,
    accounts: "账号", accountsNote: "用你自己的订阅，登录只存在这台电脑上。一个用完了，照这里的先后换下一个，同一段对话接着做。", usage: "费用与限额", usageNote: "在道衍里做事用掉的，和各个账号几点恢复。订阅的额度是另一种计量，和令牌互不换算。",
    companions: "伙伴", companionsNote: "伙伴在哪个项目里、换了哪一家的模型都是同一位，记得自己的经历。", projects: "项目", projectsNote: "一个文件夹就是一个项目，不一定是代码仓库。", noProjects: "还没有项目",
  },
  accounts: {
    others: "别的厂家在“各家的程序”里登录", near: (maker: string, window: string, share: number, at: string) => `${maker} ${window}的额度用了 ${share}%${at && `，${at} 恢复`}，没有别的账号可换`,
    resets: (n: number, what: string) => `还能提前恢复 ${n} 次${what && `（${what}）`}`, resetKinds: { session: "5 小时的", weekly: "一周的", fable: "Fable 的", full: "" }, until: (at: string) => `${at} 前能用`, resetNow: "现在恢复", askReset: "现在就恢复额度？", resetNote: "用掉一次，额度马上回来，停着的事接着做。用掉的拿不回来。", isReset: "额度恢复了",
    notReset: { nothingToReset: "现在没有要恢复的，这一次还留着。", notLimited: "现在没有要恢复的，这一次还留着。", noCredit: "已经没有可用的了。", alreadyUsed: "这一次已经用掉了。", alreadyRedeemed: "这一次已经用掉了。", expired: "这一次过期了。", cooldown: "刚用过，那一家让等一会儿。", other: "没有恢复成，过一会儿再试。" } as Record<string, string>,
    needsSignIn: "要重新登录", usedUp: "额度用完", taken: (share: number) => `用了 ${share}%`, back: (at: string) => `${at} 恢复`, windows: { session: "5 小时", weekly: "一周", monthly: "一个月", fableWeekly: "一周 · Fable" }, refresh: "重读额度", left: "额度", readAt: "读于",
    byPage: "在网页上登录", byCode: "用登录码", byPaste: "贴回登录码", notWhole: "这段码不全，或者是另一次登录的。回网页整段复制，再贴一次。",
    sameAs: (name: string) => `和“${name}”是同一个账号，共用一份额度。`, was: (before: string, now: string) => `登录的人换了：原来是 ${before}，现在是 ${now}。`,
    notYet: "还没有读过额度", reading: "正在读额度", why: { network: "没有读到：连不上那一家", "rate-limited": "没有读到：问得太勤，那一家让等一会儿", server: "没有读到：那一家那边出了错", "no-subscription": "没有读到：这个账号没有订阅", "stale-token": "没有读到：等它下次干活时一起更新", unknown: "没有读到" } as Record<string, string>,
    lapsed: "那一家不再认这次登录。重新登录以后接着用，名字和先后都在。",
    problems: {
      code: () => "那一家不认这段码。再试一次，从网页上整段复制。", here: () => "这个账号已经在这里了，不用再加一次。", other: (who: string) => `登录的是 ${who}，不是这个账号。换成原来的人再登录，或者把 ${who} 另外添加。`, refused: () => "网页上没有同意，所以没有登录。",
      late: () => "等得太久，这次登录已经失效。", silent: () => "那一家的程序一直没有给出登录网页。看看它是不是太旧了，更新以后再试。", program: () => "这台电脑上没有找到那一家的程序，装好以后再试。", held: () => "上一次登录留下的文件还被别的程序占着，过一会儿再试。", failed: () => "没有登录成功。",
    } as Record<"code" | "here" | "other" | "refused" | "late" | "silent" | "program" | "held" | "failed", (who: string) => string>,
  },
  usage: {
    range: "多久", ranges: { "7d": "7 天", "30d": "30 天", "90d": "90 天" }, again: "重新数一遍", counting: "正在数用了多少", failed: "没有数成。", uncounted: (maker: string, before: string | undefined) => before ? `${maker} 的这次没有数成。下面是 ${before} 数到的，之后用的还没有算进来。` : `${maker} 的没有数成，下面不包括它。`, nothing: "这段时间还没有用过", only: "只数得到 Claude 和 Codex",
    total: "令牌", input: "读入", cached: "读缓存", output: "写出", cost: "估计费用", costNote: "照公开标价估的，假如按量付费大约要多少。用订阅不会另外收这笔钱。", about: (cost: string) => `约 ${cost}`, part: "有的模型没有公开标价，没有算进去", noPrice: "没有公开标价", talks: "对话",
    daily: "每天用了多少令牌", models: "哪个模型用的", coming: "接下来几点恢复", comingNote: "用过一些的账号，照那一家自己报的时间。", noComing: "没有读到恢复时间，或者都还没有用。",
  },
  held: { usedUp: (who: string, maker: string) => `${who}停在这里：${maker} 的额度用完了`, any: "有别的账号能用时，自己接着做", goesOn: (at: string) => `${at} 恢复，到点自己接着做`, accounts: "换个账号", again: "现在就再试", stop: "到点别接着做" },
  cast: {
    name: "名字", nature: "性子", natureHelp: "是谁、做什么、说话和做事的样子。写给它自己看，它自己也会改。", maker: "由谁来做", model: "模型", modelDefault: "用那一家默认的", permission: "能做什么", notHere: "这台电脑上没有装", rests: "歇着", restsHelp: "不做定时的事，也不自己四处看看、不整理记忆。你跟它说话，它照样答。", quiet: "不提醒", quietHelp: "它等你、做完了，都不从窗口外面叫你。待办里照样有。", listens: "旁听", listensHelp: "不在场的会议室和别人之间说的话，它也听得到，下次说话时知道。", listensAll: "哪里的都听", rules: "规矩", rulesHelp: "在这个项目里干活都要遵守的。", memory: "学到的存在哪", memories: { daoris: "这台电脑上", documents: "项目自己的文档里", none: "不存" }, memoryHelp: { daoris: "只在道衍里，不动项目的文件。下面是记着的。", documents: "写在项目文件夹的 AGENTS.md 和 docs 里，跟着文件夹走。", none: "什么都不记。原来记着的留着，改回来就又用上。" }, folder: "文件夹", face: "头像", facePick: "选一张图",
    permissions: { ask: ["每次都问", "可以看，改文件、运行命令之前先问"], "accept-edits": ["可以改文件", "改文件不问，运行命令之前先问"], auto: ["自己判断", "多半不问，要不要问由那一家的程序判断"], "full-access": ["完全放行", "哪里的文件都能改，什么命令都能运行，都不问"] } as Record<string, [string, string]>, never: "这一家做事之前从来不问，所以总是完全放行", asEverybody: (what: string) => `照大家的：${what}`,
  },
  find: { placeholder: "搜索对话、说过的话、项目、成员和设置", talks: "对话", said: "说过的", projects: "项目", members: "成员", places: "去往", files: (project: string) => `${project} 里的文件`, lines: (project: string) => `${project} 的文件里写着` },
};

const en: typeof zh = {
  name: "Daoris", me: "You",
  nav: { start: "New chat", home: "Home", inbox: "Inbox", times: "Schedule", members: "Members", settings: "Settings", search: "Search", accounts: "Accounts", hideList: "Hide the sidebar", showList: "Show the sidebar", unread: n => n === 1 ? "1 update" : `${n} updates`, needs: n => `${n} waiting for you`, lapsedOne: maker => `Sign in to ${maker} again`, lapsed: n => `${n} accounts to sign in to again` },
  menu: { all: "Menu", file: "File", edit: "Edit", view: "View", help: "Help", folder: "Open a project folder…", undo: "Undo", redo: "Redo", cut: "Cut", copy: "Copy", paste: "Paste", selectAll: "Select all", back: "Back", forward: "Forward", list: "Show the sidebar", beside: "Show the overview", keys: "Keyboard shortcuts", intro: "How Daoris works" },
  intro: ["Sign in to an account, then say in your own words what you would like done. Just say it, give it to a companion, or have several of them do it together in a room.", "You can speak or stop them at any time. What only you can decide goes to the inbox, and one answer is enough.", "The files and changes they make are in Results & files, beside the conversation."],
  tray: { open: "Open Daoris", leave: "Quit, and go on next time" },
  host: { starting: "Opening…", gone: "The background process has stopped. Everything stands where it was.", closed: "The background process has closed, and everything is kept.", again: "Start it again" },
  start: {
    ask: "What would you like done?", askIn: project => `What would you like done in ${project}?`, withWho: who => `What would you like to say to ${who}?`, withWhoIn: (who, project) => `What would you like done with ${who} in ${project}?`,
    placeholder: "Ask a question or describe a task…", people: "Companions", place: "Choose a project or folder", nowhere: "No project", nowhereNote: "Files go to a folder of Daoris's own", known: "With the project's memory", without: "Without the project's memory", knownNote: "What was learned in this project by whoever worked in it. What a companion remembers of their own always comes along",
    connect: "Sign in to an account to begin", manage: "Manage accounts", needAccount: "Sign in to an account first", active: "Under way", ideas: "What could be done", ideasNote: "What companions thought of as they looked around. Press one to have it in the box, and send it once you have read it.", noIdea: "No need", results: "Results", all: n => `All ${n}`, less: "Show less",
    tries: ["Help me plan the weekend", "Write the neighbours a notice about the water being off", "Tell me how far this project has got"], another: "Another one", firstOne: "Have a companion come, who remembers what you said",
    orUse: "What is installed can also be used as it is", getOne: "The makers' own programs do the work. Install one first", orGet: "Or install one", unread: n => `Only the ${n} not seen`, seen: "All seen",
  },
  unasked: {
    title: "Act without asking", note: "Agents run commands and edit files without asking, and some also bypass their sandbox. Use this only in projects you trust.", on: "A companion or a conversation can have it otherwise at any time.", off: "Off, they ask you every time. A companion or a conversation can have it otherwise at any time.",
  },
  people: { title: "Whom to ask in", search: "Search names, natures, makers or models", alone: "Nobody, just say it", done: "Done", manage: "Manage", none: "Nobody found.", addCompanion: "Add a companion", create: name => `Somebody new, called “${name}”` },
  talk: {
    search: "Find in this conversation", results: "Results", overview: "Overview", files: "Results", beside: "Overview", changes: "Changes", contents: "Folder", closeBeside: "Close", placeholder: "Write a message", everyone: "Everybody here", everyoneToo: ["all"], everyoneSays: { usual: "All of them answer what names nobody", free: "Whoever is free answers what names nobody", turns: "They take turns with what names nobody" }, named: "Whoever is named", namedNote: "Nobody answers what names nobody", unchanged: why => `Who answers here could not be changed: ${why}`, here: "Who is here", writing: "Writing", thinking: "Thinking", waits: until => `Used up. Goes on at ${until}`, failed: "It came to nothing.", helper: "A helper", sentBy: who => `A helper of ${who}'s`, timed: "Done at its set time", room: "A room", cameFrom: who => `Word from ${who}`, came: "Daoris has it go on", inFolder: path => `This is to be done in this folder: ${path}`,
    switched: (from, to) => `Went from ${from} to ${to}`, notes: [], facts: { input: "Tokens read", cached: "Tokens read from cache", output: "Tokens written" }, empty: "Begin here", archive: "Archive", unarchive: "Take out of the archive", anew: "Begin anew with them", branched: title => `${title} (branched)`, quiet: "No alerts", loud: "Alerts again", unread: "Mark as unread", folder: "Open the folder", open: "Open in its own program",
    stays: "Stay as it is", comes: maker => `${maker} takes over with your next words, and is given what was said and done`,
    commands: { compact: "You had what was said before put in short", clear: "You had it begin anew, without what was said before" },
    kept: {
      closed: { quit: "Daoris was closed, and this stopped here", update: "Daoris began anew with a newer version, and this stopped here", crash: "Daoris went down, and this was cut off here", reboot: "The computer began anew, and this was cut off here" },
      and: "; ", due: name => `It is time: ${name}`, time: (name, isNew, next) => `${isNew ? "A time was set" : "A time was changed"}: ${name}${next && `, next at ${next}`}`, waited: { event: name => `It came: ${name}`, deadline: name => `It is time: ${name}`, expired: name => `It did not come in time: ${name}` },
      notBegun: (name, why) => `It was not begun when it was time: ${name}. ${why}`, tool: name => `Gave themselves a tool: ${name}`, came: (name, isDone, what) => `${isDone ? "Done at its time" : "Not done at its time"}: ${name}${what && `. ${what}`}`, tidied: n => n === 1 ? "Tidied up what they remember: 1 change" : `Tidied up what they remember: ${n} changes`,
      short: (before, after) => before && after ? `What was said before is put in short: ${Math.round(before / 1000)}k → ${Math.round(after / 1000)}k tokens` : "What was said before is put in short", took: title => `Took on: ${title}`, changed: title => `Put otherwise: ${title}`, stands: (title, to, note) => `${title}: ${to}${note && `, ${note}`}`, said: (isMe, title, text) => `${isMe ? "You" : "They"} wrote on “${title}”: ${text}`,
    },
    fromNext: mode => `“${mode}” holds from your next words. Said in the middle of this turn, they cut it off there. Stop this turn to have it hold now`, noAuto: maker => `${maker} does not let this account have it judge for itself, so it asks every time`,
  },
  times: {
    title: "At their time", soon: "The next day", add: "Another one", edit: "Change it", none: "Nothing is done at a set time yet", note: "It is done while Daoris is open and the computer is awake. What was missed by less than 12 hours is done once when it is opened. You can also just tell a companion “every morning at nine…”.", waits: "When something comes about", hourly: minute => `Every hour at minute ${minute}`, agentOf: maker => `${maker}, without a companion`,
    nobody: "The companion who did it is not here any more", rests: name => `${name} is resting and will not do it`, gone: "The conversation of that time is not here any more", often: "This often, your limits are used up fast.",
    cannot: { noTime: "Choose a time", noDays: "Choose a day at least", past: "That time has passed", far: "No more than 360 days ahead", minutes: "Several times a day have to share their minute, such as 9:00 and 18:00", hours: "From one full hour to a later one", every: "Every 5, 6, 10, 12, 15, 20 or 30 minutes, or full hours", lastDay: "“The last day” cannot be kept. Choose the 28th" },
  },
  offer: { watches: "Watches", does: "Does", reports: "Tells you", times: "Would keep times", maker: "Whose agent", take: "Have them in", came: name => `${name} is here`, speak: "Say something", look: "Their settings", gone: "They were here, and were removed since", nobody: "Whoever proposed them is not here any more", taken: name => `There is a ${name} already. Give that one another name first` },
  work: {
    states: { planned: "Planned", working: "Under way", waiting: "Waiting for something outside", needs_you: "Waiting for you", done: "Done", canceled: "Called off" },
    title: "What the companions have under way", note: "A companion writes down everything they are to hand over, and how far it has got.", under: "Under way", over: "Done with", none: "Nobody has anything under way. Give a companion something to do, and it is written down by itself.", nobody: "Have a companion come. What they are given to do is written down here.", noneOver: "Nothing is done with yet.", stands: "How it stands", means: "Done means", say: "A word to them", sayHint: "They see it, and go on from there", send: "Send",
    finish: "Count it as done", drop: "Call it off", again: "Go on with it", later: "Later", tomorrow: "Ask me again tomorrow", week: "Ask me again next week", give: "Give it to", talk: "To the conversation", sleeps: until => `asks again at ${until}`,
    made: "wrote it down", now: to => `put it as “${to}”`, changed: "put it otherwise", linked: "linked it to something", passed: "gave it to somebody else", you: "You",
  },
  changes: {
    programs: { terminal: "Open a command line here", code: "Open in VS Code" }, ways: "Open the folder and more", reading: "Looking what was changed…", unread: "The changes could not be read", none: "Nothing was changed", uncommitted: n => n === 1 ? "1 file not committed" : `${n} files not committed`, ahead: (n, into) => n === 1 ? `1 commit that ${into} has not` : `${n} commits that ${into} has not`, taken: into => `${into} has all of it`,
    review: (n, how) => `Pull request #${n} · ${how}`, reviews: { closed: "Closed", merged: "Merged", draft: "Draft" }, checks: { pending: "Being checked", success: "All checks passed", failure: "Checks failed", neutral: "To be looked at" },
    words_: { send: "Note it", draftComment: "Not told yet" }, remarked: "I read the changes. These places are to be put right:", at: (file, lines, isOld) => `\`${file}\`, line ${lines}${isOld ? " (as it was before)" : ""}:`, untold: n => n === 1 ? "1 remark not told yet" : `${n} remarks not told yet`, tell: who => `Tell ${who}`, told: who => `${who} was told`, nobody: "Nobody works here. Your remarks are kept",
    what: "What was changed", words: "Have it put into words, for a little of your limit", commit: n => n === 1 ? "Commit 1 file" : `Commit ${n} files`, send: n => n === 1 ? "Push 1 commit" : `Push ${n} commits`, most: n => `Too much was changed. These are the first ${n} files`,
  },
  copies: {
    title: "Copies", note: "Each helper sent to work in a repository has a copy of its own, so that none is in another's way. Whoever sent them takes it back in. A copy that is all taken in, or was left alone for seven days with nothing uncommitted, goes by itself. All that was said stays.", none: "There are no copies now.", in: project => `A copy of ${project}`, gap: " ", look: "See the changes", busy: who => `${who} is at work in it`, was: who => `${who} worked in it`,
    remove: "Delete this copy", ask: name => `Delete the copy “${name}”?`, stops: who => `${who} is still at work in it, and stops.`, loses: n => n === 1 ? "1 file is not committed and will be gone." : `${n} files are not committed and will be gone.`, keeps: n => n === 1 ? "1 commit that was not taken in stays on the branch." : `${n} commits that were not taken in stay on the branch.`, stays: "All that was said stays.", cleaned: names => `Gone by themselves: ${names}`,
    base: "The branch copies begin from", baseNote: "They are taken back into the same one.", usual: name => name ? `The usual one: ${name}` : "The usual one", gone: "The copy it worked in is gone, and this can only be read",
  },
  habits: {
    looks: "Looks around", looksNote: "Now and then they look what waits for you and what could be done next, and put a few suggestions on the first page. They only look. Each time takes some of your limit, so it is off by itself.", cannot: maker => `Only companions with Claude or Codex can, not with ${maker}.`, when: "How often", days: "On which days", every: { "every-4h": "Every 4 hours, 8 to 20", "every-2h": "Every 2 hours, 8 to 20", "twice-daily": "At 8 and at 13", mornings: "Each morning at 8" }, workdays: "Weekdays", allDays: "Every day", focus: "What to look for", focusHint: "What to look for, such as “whose birthday is near”. Else whatever waits for you", looking: "Looking around…", lastLooked: "Last looked", neverLooked: "Has not looked yet", lookNow: "Look now",
    nights: "Tidies up what they remember", nightsNote: "They go over what was said in the day: what is new is kept, what no longer holds is replaced, and what is there twice is put together. It takes a little of your limit.", nightly: "Each night", weekly: "Once a week", from: "From when on", fromAt: at => `from ${at} on`, tidying: "Tidying up…", tidied: n => n === 1 ? "tidied up, 1 change" : `tidied up, ${n} changes`, undone: "tidied up, and taken back since", neverTidied: "Nothing was tidied up yet", undo: "Take it back", tidyNow: "Tidy up now", notNow: { busy: "They are still at something. Try again once that is done.", running: "They are at it already.", paused: "They are resting. Wake them first." }, turnedOff: "It failed several times and has stopped by itself. Turned on again, it goes on trying.",
    skills: "What they know how to do", skillsNote: "What they wrote down for themselves, and what projects have taught them. What a project teaches comes along when work begins there.", noSkills: "They have written nothing down yet. Tell them to “write this down as a skill”.", skillFolder: "Open the folder", fromProject: name => `What “${name}” teaches`, comma: ", ",
    tools: "Tools from elsewhere", toolsNote: "Maps, calendars, databases and the like. They also add their own when you ask them to, and those stand here.", shared: "Those everybody shares", noShared: "There are none yet. Added once, everybody can use them.", dropTool: name => `Take away ${name}`,
  },
  tools: {
    title: "Tools", note: "Added once, the agents of every maker can use them, and you sign in once.", manage: "Add shared tools", here: "What is here", none: "No tools from elsewhere yet", noneNote: "Such as maps, calendars and documents. Many services give an MCP address or a command in their help.",
    add: "Add one", addNote: "Paste what its help gives you: an address, a command or a piece of configuration. A command runs on this computer, so add only what you trust.", source: "Address, command or configuration", sourceHint: "https://…\nor npx -y …", name: "Name", nameNote: "Its own where this is empty. Letters, digits, - and _ only.", addIt: "Add it",
    whose: "Whose agents have it", everybody: "Every maker", some: "Some makers", where: "In which projects", allProjects: "All projects", someProjects: n => n === 1 ? "1 project" : `${n} projects`, more: "More", test: "Try to reach it", works: "It can be reached", signIn: "Sign in", signOut: "Sign out", signedOut: "Not signed in yet", waiting: "Agree on the page that opened. It goes on here by itself.", keyMissing: "The key it needs is gone. Remove it and add it again.", removes: "Nobody can use it any more, and its sign-in goes too.",
    troubles: { "sign-in": "It wants you to sign in first", failed: "It could not be reached", unconfirmed: "No answer, so it is not certain" }, failures: { unsupported: "Its way of signing in is not supported here yet.", unavailable: "It could not be reached. Check the address.", denied: "The page was not agreed to.", expired: "This took too long and the sign-in has expired.", "no-keyring": "This computer has no safe place for a sign-in.", other: "Nobody was signed in. Try again." },
  },
  programs: {
    title: "Programs", note: "The makers' own programs do the work. They are installed on this computer and do not come with Daoris. Here you sign in to them, bring them up to date and install more.", here: "Installed", away: n => `${n} not installed`, nothing: "None of them is on this computer yet. Install one to begin.", look: "Look for newer ones", newer: (was, now) => `There is a newer one: ${was} → ${now}`, update: "Update", brings: models => `Only the newer one has: ${models}`, comma: ", ",
    signIn: "Sign in", apart: "Done once in a command line. It is for Daoris alone, apart from your own sign-in there. ", shared: "Done once in a command line. It is the same sign-in that you have there yourself. ", then: what => `Once it is open, type ${what}.`, openLine: "Sign in, in a command line", check: "See whether it worked", works: n => n ? `Signed in, with ${n} models` : "Signed in",
    usesComputer: "Use the sign-in this computer has", usesComputerNote: "The one you have in the command line, and the keys in the environment. From the next time it begins.", usesKeysNote: "It gets the keys in the environment too. From the next time it begins.",
    program: "Which program", programNote: "Empty, it is the one that the command line finds.", keep: "Save", get: maker => `Install ${maker}`, install: "Install, in a command line", copy: "Copy the command", inAccounts: "Signed in to under Accounts, to as many as you have.", noLine: names => `These give no command for this system. Their websites say how: ${names}.`,
  },
  folder: { title: "In the folder", none: "This folder is empty.", reveal: "Show it in its folder" },
  fresh: { menu: "Get a repository, or begin a project…", title: "Another project", ways: { web: "From an address", new: "An empty folder", git: "An empty repository" }, url: "Address of the repository", urlNote: "The line that its page gives under “Clone”.", where: "Where to put it", choose: "Choose a folder", there: path => `It will be ${path}`, begin: "Make it and begin", fetching: "Getting it…", leave: "Never mind" },
  box: {
    does: "What it can do", files: project => `Files in ${project}`, noFile: "No such file", commands: { compact: "Puts in short what was said, to make room", clear: "Begins anew, without what was said before" },
    clear: "Begin anew here", askClear: "Begin anew here?", noteClear: "What was said can still be read, but it remembers none of that. What it wrote into its memory and the files it made stay.", sendKey: "What sends", sendKeys: { enter: "Enter", "mod+enter": "Ctrl + Enter" }, sendKeyNote: "The other begins a new line.", reply: "Reply to them", refused: what => `Not let through when it judged for itself: ${what}`, over: "This turn cannot be gone on with. Say what it is to go on with.", once: "Let it this once", allowed: "Let it this once",
  },
  leave: {
    may: { command: "May this command be run?", edit: "May this file be changed?", read: "May this file be read?", tool: "May this tool be used?", plan: "Go by this plan?", page: "You are to open this page in your browser" },
    line: { command: what => `Run ${what}`, edit: what => `Change ${what}`, read: what => `Read ${what}`, tool: what => `Use ${what}`, plan: what => `Go by the plan: ${what}`, page: what => `Open ${what}` },
    answers: {},
  },
  run: {
    label: who => `The model and effort of ${who}`, title: who => `A model for ${who}`, usual: "Default model", reading: "Asking for its models. The first time takes a moment", unread: { unread: "Its models could not be read", notSignedIn: "Its models can be read once you sign in", cliMissing: "Its program was not found", agentCommandNotRunnable: "Its program cannot be run" }, before: why => `${why}. What was read before is there meanwhile`, unlisted: "Not in its maker's list. It is asked for all the same, and may be refused", again: "Read again", next: "The turn under way ends first. From then on this holds.",
    paces: { usual: "Usual", fast: "Faster", fastNote: "The same model answers sooner, and takes more of the limits." }, plan: "Plan", plans: "Plan first, do nothing yet", plansNote: "It looks and thinks, writes down what it would do, and goes about it once you agree.",
    efforts: {}, parts: {}, blind: "This maker's agent is shown no pictures. It is told where the file is", tooLarge: most => `Over ${most} MB, too large to add`,
  },
  waiting: { title: "Waiting for you", none: "Nothing is waiting for you.", unsure: "Which step this is about is not certain. It may be one of these:", all: "What it was given", cut: bytes => `Too long: only this beginning was handed over, of ${bytes} bytes.`, given: {} },
  overview: { title: "Overview", steps: "Steps", tasks: "In the background", silent: "It has not said where its output goes, so there is nothing to see here.", place: "Folder", people: "Who is on it", ownFolder: "Conversation files", made: "Results", under: "Under way", toolCount: n => n === 1 ? "Reached, with 1 tool" : `Reached, with ${n} tools`, reach: { connected: "Reached", pending: "Being reached", "needs-auth": "Wants a sign-in", failed: "Not reached", disabled: "Off", "not-started": "Reached once work begins", unreported: "It does not say" }, sent: "Sent off", helping: { "needs-you": "Waiting for you", running: "At it", waiting: "Waiting", done: "Done", failed: "Not done" }, stop: "Stop", invite: "Ask somebody in", leaves: "Have them leave", nobodys: "They were the one to answer here. Now only whoever is named does. It can be changed under “To”.", git: "Repository", copy: branch => `A copy, ${branch}`, ways: "Open the folder and more", plain: "No repository: nothing to go back to", remembers: "What they remember" },
  learn: {
    menu: "Remember this", title: "Have it remembered", shared: "This project's, for whoever works in it", about: words => `From these words: “${words}”`, own: "Their own, in every project and with every maker", keep: "Remember it", kept: "Remembered. It holds from the next turn", by: { "the person": "You", "they themselves": "They themselves", "a night": "A night", "taken back": "Taken back", "the page": "They themselves" },
  },
  back: {
    menu: "Go back to before this", ask: "Go back to before this?", note: "These words and all that was said and done after them go from the conversation. The words are put in the box again.", action: "Go back", files: "Put the files back too", filesNote: "These would change, with what you changed in them yourself since.", looking: "Looking which files would change…", same: "The files are as they were then.", stay: "The files stay as they are now: how they were then was not kept here.", more: n => `and ${n} more`,
    changes: { overwritten: "Changed back", deleted: "Taken away", "brought back": "Brought back" },
  },
  before: {
    kind: "From before", pageNote: "Daoris runs on something else now. What is otherwise than it was, and where to find what did not come along.", notice: "Daoris runs on something else now, and a few things are otherwise", waits: n => n === 1 ? "Some words you had not sent are kept" : `Words you had not sent are kept, in ${n} places`, look: "Have a look", unsent: "Words not sent", take: "Put in a new chat", drop: "Let go", files: n => n === 1 ? "1 file" : `${n} files`, onlyFiles: n => n === 1 ? "1 file and no words" : `${n} files and no words`, changed: "What is otherwise",
    rooms: n => `The ${n} conversations from before are in the list, to be read. To go on with one, press “Go on in a new one” there.`, kept: (name, mode) => `What ${name} may do is as it was: “${mode}”.`, everybody: (roles, mode) => `You had chosen “${mode}” for ${roles}. There are no roles any more, so everybody goes by “${mode}” now. It can be changed under General.`, renamed: (was, name) => `Two were called ${was}. The later one is ${name} now.`, folder: (name, folder) => `“${name}” had no folder, or it is gone. It has ${folder} now.`,
    roles: "The roles there were", rolesNote: "There are no roles any more. What is of use can go into a companion's nature.", records: "The records from before", listed: "From before, to be read", file: "Not a word of them has changed. They are all in these two files: conversations and names, and memories.", readOnly: "From before, and only to be read", withWords: "What you wrote and had not sent comes along", goOn: "Go on in a new one",
  },
  remove: { action: "Remove", talk: "Delete", askTalk: "Delete this conversation?", noteTalk: "All that was said is gone, and what is under way stops. The files that were made stay.", askRoom: "Delete this room?", noteRoom: "All that was said is gone, also where it was begun anew. The companions stay, and so do the files that were made.",
    thread: "What was begun anew in a room cannot be deleted alone. It can be archived, and goes once the room is deleted.", home: who => `${who} always has this one: what comes of their set times is written here. It cannot be deleted, but archived.`, helpers: "The helpers they sent off are not done yet. Delete it once they are.", busy: "It cannot be deleted now. Try again once it has stopped.", ask: name => `Remove “${name}”?`, note: "They cannot be chosen any more, and what they remember goes with them. Their folder stays.", project: "It is not listed any more. Its folder and the files in it are not touched. The conversations and what was learned stay, and are there again once it is added again." },
  members: { title: "Members", companions: "Companions", rests: "Resting", rest: "Have them rest", wake: "No more rest", resting: "Nothing to do", talks: who => `Conversations with ${who}`, find: "Search what was said in them", noTalks: "Nothing was said yet.", notFound: "Nothing found.", none: "There are no companions yet. A companion has a name and a nature, keeps its own experience and is the same one in every project." },
  settings: {
    title: "Settings", back: "Back",
    general: "General", generalNote: "Language, appearance and alerts, for your own window.", look: "Language and appearance", language: "Language", theme: "Appearance", system: "System", light: "Light", dark: "Dark", density: "Spacing", comfortable: "Comfortable", compact: "Compact", textSize: "Text size", small: "Small", medium: "Medium", large: "Large", writing: "Writing", reach: "Connection", proxy: "Proxy", proxyNote: "Where the makers cannot be reached directly. Signing in, their agents and reading the limits go through it. Git has settings of its own. Empty, it is the system's.", proxyTroubles: { tooLong: "Too long", invalid: "Write it as http://address:port", unsupportedProtocol: "Only http, https or socks", missingHost: "The address is missing" }, away: "While you are away", awake: "The computer stays awake while somebody is at work", stays: "Go on once the window is closed", staysNote: "The window goes to the small icon beside the clock, and it is quit from there. Without this, closing it stops all work, and that goes on when it is opened again.", alerts: "Alerts", alertsNote: "Only while the window is not in front. A companion or a conversation can be kept out of it.", tellsNeeds: "Something waits for you", tellsDone: "Something is done", tryIt: "Try it", tried: "This is how you will be told",
    work: "Work", may: "What everybody may do", mayNote: "The same with every maker. Where a companion or a conversation says otherwise, that holds. A turn under way ends as it began.",
    arrange: "Who does it when nobody is named", arrangeNote: "Whoever is named always does it. Who is to answer in a room is chosen there, under “To”. This is how it goes among them.", arrangements: { usual: ["As usual", "All who are to answer do"], free: ["Whoever is free", "Only those who are free, or all where nobody is"], turns: ["In turns", "One at a time, one after the other"] },
    accounts: "Accounts", accountsNote: "Your own subscriptions. The sign-in stays on this computer. When one is used up the next in this order goes on with the same conversation.", usage: "Usage and limits", usageNote: "What the work in Daoris took, and when each account has room again. A subscription's limit is another measure than tokens: neither is worked out from the other.",
    companions: "Companions", companionsNote: "A companion stays the same one in every project and with every maker's model, and keeps its own experience.", projects: "Projects", projectsNote: "A folder is a project, and need not be a repository.", noProjects: "There are no projects yet",
  },
  accounts: {
    others: "Other makers are signed in to under Programs", near: (maker, window, share, at) => `${maker}, ${window.toLowerCase()}: ${share}% used${at && `, back at ${at}`}. No other account can take over`,
    resets: (n, what) => `${n === 1 ? "1 early reset" : `${n} early resets`} left${what && ` (${what})`}`, resetKinds: { session: "5 hours", weekly: "a week", fable: "Fable", full: "" }, until: at => `until ${at}`, resetNow: "Reset now", askReset: "Have the limit reset now?", resetNote: "This uses up one of them. There is room again at once, and what has stopped goes on. It cannot be taken back.", isReset: "There is room again",
    notReset: { nothingToReset: "There is nothing to reset now, and none was used up.", notLimited: "There is nothing to reset now, and none was used up.", noCredit: "There is none left.", alreadyUsed: "That one was used already.", alreadyRedeemed: "That one was used already.", expired: "That one has expired.", cooldown: "One was used just now, and the maker wants a pause.", other: "It was not reset. Try again in a while." },
    needsSignIn: "Sign in again", usedUp: "Used up", taken: share => `${share}% used`, back: at => `back at ${at}`, windows: { session: "5 hours", weekly: "A week", monthly: "A month", fableWeekly: "A week · Fable" }, refresh: "Read the limits again", left: "Limits", readAt: "Read",
    byPage: "Sign in on the page", byCode: "Use a code", byPaste: "Paste a code back", notWhole: "This code is not whole, or is from another sign-in. Copy all of it from the page and paste it again.",
    sameAs: name => `The same account as “${name}”. They share one limit.`, was: (before, now) => `Somebody else signed in: it was ${before}, and is ${now} now.`,
    notYet: "Limits not read yet", reading: "Reading the limits", why: { network: "Not read: the maker could not be reached", "rate-limited": "Not read: asked too often, the maker wants a pause", server: "Not read: something failed on the maker's side", "no-subscription": "Not read: this account has no subscription", "stale-token": "Not read: brought up to date when it next works", unknown: "Not read" },
    lapsed: "The maker no longer takes this sign-in. Sign in again to go on with it. Its name and place are kept.",
    problems: {
      code: () => "The maker does not take this code. Try again and copy all of it from the page.", here: () => "This account is here already.", other: who => `You signed in as ${who}, not as this account. Sign in as who it was, or add ${who} as an account of its own.`, refused: () => "The page was not agreed to, so nobody was signed in.",
      late: () => "This took too long and the sign-in has expired.", silent: () => "The maker's program gave no page to sign in on. It may be too old: update it and try again.", program: () => "The maker's program was not found on this computer. Install it and try again.", held: () => "Another program is still using what the last sign-in left. Try again in a while.", failed: () => "Nobody was signed in.",
    },
  },
  usage: {
    range: "How long", ranges: { "7d": "7 days", "30d": "30 days", "90d": "90 days" }, again: "Count again", counting: "Counting", failed: "It could not be counted.", uncounted: (maker, before) => before ? `${maker} could not be counted this time. Below is what was counted at ${before}, without what was used since.` : `${maker} could not be counted and is left out below.`, nothing: "Nothing was used in this time", only: "Only Claude and Codex can be counted",
    total: "Tokens", input: "Read", cached: "Read from cache", output: "Written", cost: "Estimated cost", costNote: "Estimated from the published prices: about what this would come to if paid by use. With a subscription it is not charged.", about: cost => `about ${cost}`, part: "Some models have no published price and are left out", noPrice: "No published price", talks: "Conversations",
    daily: "Tokens by day", models: "By model", coming: "When there is room again", comingNote: "For accounts that were used, at the times their makers report.", noComing: "No such time was read, or nothing was used yet.",
  },
  held: { usedUp: (who, maker) => `${who} has stopped here: ${maker} is used up`, any: "Goes on by itself when another account has room", goesOn: at => `Back at ${at}, and goes on by itself then`, accounts: "Another account", again: "Try again now", stop: "Do not go on then" },
  cast: {
    name: "Name", nature: "Nature", natureHelp: "Who they are, what they do, how they speak and go about things. They read this themselves, and change it too.", maker: "Whose agent", model: "Model", modelDefault: "The maker's default", permission: "What it may do", notHere: "Not installed on this computer", rests: "At rest", restsHelp: "They keep no times, look around at nothing and tidy nothing up. Speak to them, and they answer.", quiet: "No alerts", quietHelp: "You are not told outside the window when they wait for you or are done. It is in the inbox all the same.", listens: "Listens in", listensHelp: "They also hear what is said in rooms they are not in and between others, and know of it when you next speak to them.", listensAll: "Everywhere", rules: "Rules", rulesHelp: "What everybody who works in this project keeps to.", memory: "Where what is learned is kept", memories: { daoris: "On this computer", documents: "In the project's documents", none: "Nowhere" }, memoryHelp: { daoris: "In Daoris alone. The project's files are not touched. What is kept stands below.", documents: "In AGENTS.md and docs of the project folder, and it travels with the folder.", none: "Nothing is kept. What was kept before stays, and is used again once this is changed back." }, folder: "Folder", face: "Face", facePick: "Choose a picture",
    permissions: { ask: ["Asks every time", "May look. Asks before it edits a file or runs a command"], "accept-edits": ["May edit files", "Edits files without asking, asks before it runs a command"], auto: ["Judges for itself", "Hardly asks. The maker's program judges when to"], "full-access": ["Full access", "May edit any file and run any command, and never asks"] }, never: "This maker's agent never asks before it acts, so it always has full access", asEverybody: what => `As for everybody: ${what}`,
  },
  find: { placeholder: "Search conversations and what was said, projects, members and settings", talks: "Conversations", said: "What was said", projects: "Projects", members: "Members", places: "Go to", files: project => `Files in ${project}`, lines: project => `Written in the files of ${project}` },
};

const table = defineWords("window", zh, en);
export type Say = typeof zh;
export const useSay = (): Say => useTable(table);
