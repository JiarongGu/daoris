// What the window itself says. What a component says is in the component library.
import { defineWords, useTable } from "@daoris/ui/foundation";

const zh = {
  name: "道衍", me: "你",
  nav: { start: "新对话", home: "首页", inbox: "待办", members: "成员", settings: "设置", search: "搜索", accounts: "账号", hideList: "收起侧栏", showList: "展开侧栏", unread: (n: number) => `${n} 项有更新`, needs: (n: number) => `${n} 件事等你`, lapsedOne: (maker: string) => `${maker} 要重新登录`, lapsed: (n: number) => `${n} 个账号要重新登录` },
  menu: { all: "菜单", file: "文件", edit: "编辑", view: "视图", help: "帮助", folder: "打开项目文件夹…", undo: "撤销", redo: "重做", cut: "剪切", copy: "复制", paste: "粘贴", selectAll: "全选", back: "后退", forward: "前进", list: "显示侧栏", beside: "显示概览", keys: "快捷键", intro: "怎么用道衍" },
  intro: ["登录一个账号，然后用自己的话说想做什么。没有指定交给谁时，由团队里的一位做，另一位检查。", "做的过程里可以随时插话或者停下。只有你能决定的事会放进待办，答一次就够。", "做出来的文件和改动，在对话旁边的“产物与文件”里。"],
  host: { starting: "正在打开…", gone: "后台停了，正在做的事都停在原处。", closed: "后台自己关了，东西都存好了。", again: "重新打开" },
  start: {
    ask: "今天想一起做什么？", askIn: (project: string) => `在 ${project} 里做什么？`, withWho: (who: string) => `想和${who}聊什么？`, withWhoIn: (who: string, project: string) => `想和${who}在 ${project} 里做什么？`,
    placeholder: "想聊点什么，或交代一件事…", people: "伙伴与角色", place: "选择项目或文件夹", nowhere: "不归项目", nowhereNote: "文件放在道衍自己的目录里", newProject: (name: string) => `新建项目“${name}”`, projectName: "搜索，或者写一个新项目的名字",
    connect: "登录一个账号就可以开始", manage: "管理账号", needAccount: "先登录一个账号", active: "进行中", results: "结果", all: (n: number) => `全部 ${n} 个`, less: "收起",
    tries: ["帮我把周末要做的事排一下", "写一份给邻居的停水通知", "看看这个项目现在做到哪一步了"], another: "换一个",
  },
  /** That agents act without asking: at the first opening, and once for somebody who was here before that was so. */
  unasked: {
    title: "做事不先问你", note: "它们改文件、运行命令都不先问，有几家还不进沙箱。只在信得过的项目里这样用。", on: "哪个角色、哪段对话要另定，随时能改。", off: "关着就每次都先问你。哪个角色、哪段对话要另定，随时能改。",
    now: "默认改了：做事不再先问你", nowNote: "你还没有定过大家默认能做什么。原来这样是每次都问，现在是完全放行：它们改文件、运行命令都不先问，有几家还不进沙箱。", of: (role: string, may: string) => `${role}（${may}）`, kept: (what: string) => `另外写过的角色照旧：${what}。`, later: "以后在设置的“常规”里改。", fine: "知道了", ask: "改回每次都问",
  },
  people: { title: "伙伴与角色", search: "搜索名字、职责、厂家或模型", all: "全部", companions: "伙伴", roles: "角色", team: "交给团队", done: "完成", manage: "管理", none: "没有找到。", companion: "伙伴", addCompanion: "添加伙伴", addRole: "新建角色", create: (name: string) => `新来一位，叫“${name}”` },
  talk: {
    search: "在对话里查找", results: "产出", overview: "概览", files: "产物与文件", beside: "概览", closeBeside: "关上", placeholder: "输入消息", bring: "请一位进来", everyone: "所有人", writing: "正在写", thinking: "正在想", remembered: (what: string) => `记下了：${what}`, waits: (until: string) => `额度用完了，${until} 接着做`, waitsAny: "额度用完了，有别的账号可用时接着做",
    unheard: (n: number) => `停下之前说的 ${n} 句它还没听到，下次说话时一起告诉它。`, leftToYou: "留给你决定。", switched: (from: string, to: string) => `从 ${from} 换成 ${to}`,
    /** What Orca writes into a conversation about the accounts. What is not here is shown as it came. */
    notes: [
      [/^Moved to (.+?)\.?$/, to => `额度用完了，换到“${to}”接着做`], [/^(.+) isn't signed in\. Switched to (.+)\.$/, (from, to) => `“${from}”要重新登录，换到“${to}”接着做`], [/^All saved .+ accounts are out of/, () => "几个账号都用完了，有一个恢复就接着做"],
      [/You only have one .+ account saved/, () => "额度用完了，没有别的账号可换"], [/your other accounts are paused/, () => "额度用完了，别的账号都关着"], [/Your other accounts need signing in again/, () => "额度用完了，别的账号要重新登录"], [/^(.+) isn't signed in, and no other/, who => `“${who}”要重新登录，别的账号也接不了`],
    ] as [says: RegExp, told: (...names: string[]) => string][], facts: { input: "读入的令牌", cached: "从缓存读的令牌", output: "写出的令牌" }, empty: "从这里开始", archive: "归档", unarchive: "取消归档", unread: "标为未读", folder: "打开文件夹", open: "用它自己的程序打开",
    movesAfter: (what: string[], maker: string) => `等 ${what.join("、")} 结束，就换成 ${maker}`, moves: (maker: string) => `正在换成 ${maker}`, stays: "不换了", comes: (maker: string, along: string[], asks: boolean) => `下一句起换成 ${maker}${along.length ? `，${along.join("、")}一起带过去` : ""}${asks ? "。它没有现在这一档，所以每次都问" : ""}`,
    cannot: (next: string, maker: string) => `${next} 做事之前从来不问，而这段对话还要先问你，所以还由 ${maker} 做`, letGo: "完全放行，换过去", fromNext: (mode: string) => `从你的下一句起用“${mode}”。现在就插进去说，手上这一轮会断在那里。想马上换，先停下这一轮`, noAuto: (maker: string) => `${maker} 的这个账号没有“自己判断”这一档，所以改成每次都问`,
    /** What the host says of a turn that came to nothing. What is not here is shown as it came. */
    why: { "The agent before could not be ended, so the next one has not begun. Say something again to try once more.": "原来那家的程序收不掉，所以还没有换过去。再说一句就会重试。",
      "There is more here than this model holds, also with what came before cut as short as it can be. Say less at once, or choose a model that holds more.": "这个模型装不下：前面的已经截到最短，还是太长。一次少说一点，或者换一个装得多的模型。" } as Record<string, string>,
  },
  /** What another maker's agent was given as it took over, and what it would be given. */
  moved: {
    said: (n: number) => `说过的 ${n} 句话`, steps: (n: number) => `做过的 ${n} 步，连同结果`, out: (n: number) => `问出去的 ${n} 件还没有答复，答了直接交给接手的`, unknown: (n: number) => `${n} 步说不准做没做成，要先看了再说`,
    shortened: (cut: number, left: number) => [cut && `${cut} 处只带了开头`, left && `最早的 ${left} 条没有带`].filter(Boolean).join("，"), lost: (n: number) => `${n} 步的结果太长，只留下了开头和结尾`, file: "换的时候那一份记录",
    along: (tokens: number, holds?: number) => `带过去约 ${tokens.toLocaleString()} 个词元${holds ? `，它装得下 ${holds.toLocaleString()}` : ""}`,
  },
  leave: {
    may: { command: "可以运行这条命令吗？", edit: "可以改这个文件吗？", read: "可以读这个文件吗？", tool: "可以用这个工具吗？" },
    line: { command: (what: string) => `运行 ${what}`, edit: (what: string) => `改 ${what}`, read: (what: string) => `读 ${what}`, tool: (what: string) => `用 ${what}` },
    /** What the makers' programs call the ways to answer. What is not here is shown as it came. */
    answers: { Allow: "允许", "Allow for this session": "这段对话里都允许", Deny: "拒绝", Reject: "拒绝", Stop: "停下", "Approve plan": "照这份计划做", Accept: "同意", Decline: "不同意", Yes: "是", No: "不" } as Record<string, string>,
  },
  run: {
    label: (who: string) => `${who}用的模型和力度`, title: (who: string) => `${who}用哪个模型`, usual: "默认模型", reading: "正在问有哪些模型，头一次要等一会儿", unread: { unread: "没有读到有哪些模型", notSignedIn: "登录以后才读得到有哪些模型", cliMissing: "没有找到它的程序", agentCommandNotRunnable: "它的程序运行不了" }, before: (why: string) => `${why}，先用上次读到的`, unlisted: "它的单子里没有列出来，仍照它去做，那一家可能不收", again: "重新读取", next: "手上这一轮做完再换，之后都用它。",
    efforts: { minimal: "最低", low: "低", medium: "中", high: "高", xhigh: "很高", max: "最高", none: "不想" } as Record<string, string>,
    /** What the makers call the parts of what a model holds. What is not here is shown as it came. */
    parts: { messages: "对话", "system prompt": "系统提示", "system tools": "自带工具", "mcp tools": "外接工具", "memory files": "说明文件", "custom agents": "下手", skills: "技能", "mcp tools (deferred)": "外接工具", "system tools (deferred)": "自带工具" } as Record<string, string>,
    blind: "这一家不看图，会告诉它文件在哪", tooLarge: (most: number) => `超过 ${most} MB，放不进来`,
  },
  waiting: { title: "等你决定", none: "没有等你决定的事。", said: (who: string) => `${who} 的意见`, unsure: "说不准是哪一步，可能是下面这几件：", all: "内容", cut: (bytes: number) => `太长了，那一家只交来开头这一段，全的有 ${bytes} 字节。`,
    /** What the makers' programs call what they give a step. What is not here is shown as it came. */
    given: { tool: "工具", description: "说明", timeout: "时限（毫秒）", run_in_background: "放到后台", replace_all: "全部替换", dangerouslyDisableSandbox: "不进沙箱" } as Record<string, string>,
  },
  overview: { title: "概览", steps: "步骤", tasks: "后台", silent: "它没有说输出写在哪里，这里看不到内容。", place: "文件夹", people: "谁在做", asked: "问过谁", ownFolder: "会话文件", made: "产出", bring: "请一位进来", noFolder: "它自己的目录", hands: "手上有什么", become: "起个名字留下来" },
  become: { title: "起个名字，留下这一位", note: "从现在起它是一位伙伴，这段对话接着算它的。以后在别的项目、别的角色里，用的都是同一位。", go: "留下" },
  hands: {
    title: (who: string) => `${who}手上有什么`, parts: { role: "做什么", project: "这个项目的规矩", self: "它自己", own: "它自己记得的", shared: "这个项目的惯例", later: "说到时才带上的", talk: "这段对话" } as Record<string, string>,
    setting: "每一轮都照它做，改了从下一轮起算", own: "每一轮都带着，换项目、换厂家也在", shared: "每一轮都带着", later: "说到相关的事才带上", talk: "换一家接手时，这些一起交过去",
  },
  learn: {
    menu: "记下由此学到的", title: "让它记住", about: (words: string) => `由这句话来的：“${words}”`, own: "它自己的，换项目、换厂家都带着", shared: "在这个项目里干活的都知道", keep: "记住", kept: "记住了，从下一轮起算数", byHand: "你直接写的", somebody: "有人",
    elsewhere: "这个项目把惯例写在自己的文档里", nowhere: "这个项目选了不存",
  },
  remove: { action: "移除", ask: (name: string) => `移除“${name}”？`, note: "以后挑不到它了。已经在的对话照旧，说过的话还在它名下。", project: "以后不再列出来。文件夹和里面的文件一个也不动，对话都还在。" },
  members: { title: "成员", companions: "伙伴", roles: "角色", resting: "没有在做的事", none: "还没有伙伴。伙伴有自己的名字和性子，记得自己的经历，在哪个项目里都是同一位。" },
  settings: {
    title: "设置", back: "返回",
    general: "常规", generalNote: "语言、外观和提醒，只管你自己的窗口。", look: "语言与外观", language: "语言", theme: "外观", system: "跟随系统", light: "浅色", dark: "深色", density: "疏密", comfortable: "宽松", compact: "紧凑", textSize: "字号", small: "小", medium: "中", large: "大", alerts: "提醒", remind: "有事等你、而窗口不在眼前时提醒",
    work: "做事", may: "默认能做什么", mayNote: "哪一家都照这个。角色或一段对话里另选了的，照那里的。正在做的那一轮照原来的做完。",
    accounts: "账号", accountsNote: "用你自己的订阅，登录只存在这台电脑上。一个用完了，照这里的先后换下一个，同一段对话接着做。", usage: "费用与限额", usageNote: "在道衍里做事用掉的，和各个账号几点恢复。订阅的额度是另一种计量，和令牌互不换算。",
    companions: "伙伴", companionsNote: "伙伴在哪个角色、哪个项目里都是同一位，记得自己的经历。", roles: "角色", rolesNote: "角色写明做什么、由哪一家来做、能做什么。", projects: "项目", projectsNote: "项目有自己的规矩和文件夹。学到的惯例大家都用得上。",
  },
  accounts: {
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
    name: "名字", nature: "性子", natureHelp: "说话和做事的样子。写给它自己看。", work: "做什么", workHelp: "写清它负责什么、做到什么样算好。", maker: "由谁来做", model: "模型", modelDefault: "用那一家默认的", permission: "能做什么", askFirst: "要许可时先问", askFirstHelp: "先由这一位决定，只批这一次。它拿不准的才来问你。", nobody: "直接问你", rules: "规矩", rulesHelp: "在这个项目里干活都要遵守的。", folder: "文件夹", pick: "选择…", noFolder: "没有文件夹", memory: "学到的惯例存在哪", usual: "常来的伙伴", usualNone: "没有", face: "头像", facePick: "选一张图", faceDrop: "不用图",
    permissions: { ask: ["每次都问", "可以看，改文件、运行命令之前先问"], "accept-edits": ["可以改文件", "改文件不问，运行命令之前先问"], auto: ["自己判断", "多半不问，要不要问由那一家的程序判断"], "full-access": ["完全放行", "哪里的文件都能改，什么命令都能运行，都不问"] } as Record<string, [string, string]>, never: "这一家做事之前从来不问，所以总是完全放行", asEverybody: (what: string) => `照大家的：${what}`,
    memories: { daoris: "这台电脑上", none: "不存", documents: "项目自己的文档里" }, documentsHelp: "写在项目文件夹的 AGENTS.md 和 docs 里，跟着文件夹走。",
  },
  team: {
    lead: "主笔", leadWork: "把这个人交代的事做完，直接给出结果。能自己定的就自己定，只有这个人才能定的才问，一次问清。\n\n做完以后，用 ask_colleague 请审阅检查：写明这个人原来怎么说的、你做了什么、结果的全文或者文件在哪里。它指出的问题改好以后再请它看一遍。通过了才算做完，最后告诉这个人结果是什么，审阅查过了什么。",
    check: "审阅", checkWork: "检查同事交来的活。对照这个人原来的话和项目的规矩，看结果对不对、全不全，有没有没根据的说法。自己去看文件和依据，不只听转述，也不替人改。第一句说通过还是不通过，再逐条写要改什么。\n\n同事为某一步要许可时：和交代的事有关、改得回来的就同意；拿不准的、改不回来的、会发到外面去的，留给这个人决定。",
  },
  find: { placeholder: "搜索对话、项目、成员和设置", talks: "对话", projects: "项目", members: "成员", places: "去往" },
};

const en: typeof zh = {
  name: "Daoris", me: "You",
  nav: { start: "New chat", home: "Home", inbox: "Inbox", members: "Members", settings: "Settings", search: "Search", accounts: "Accounts", hideList: "Hide the sidebar", showList: "Show the sidebar", unread: n => n === 1 ? "1 update" : `${n} updates`, needs: n => `${n} waiting for you`, lapsedOne: maker => `Sign in to ${maker} again`, lapsed: n => `${n} accounts to sign in to again` },
  menu: { all: "Menu", file: "File", edit: "Edit", view: "View", help: "Help", folder: "Open a project folder…", undo: "Undo", redo: "Redo", cut: "Cut", copy: "Copy", paste: "Paste", selectAll: "Select all", back: "Back", forward: "Forward", list: "Show the sidebar", beside: "Show the overview", keys: "Keyboard shortcuts", intro: "How Daoris works" },
  intro: ["Sign in to an account, then say in your own words what you would like done. When you name nobody, one of the team does it and another checks it.", "You can speak or stop them at any time. What only you can decide goes to the inbox, and one answer is enough.", "The files and changes they make are in Results & files, beside the conversation."],
  host: { starting: "Opening…", gone: "The background process has stopped. Everything stands where it was.", closed: "The background process has closed, and everything is kept.", again: "Start it again" },
  start: {
    ask: "What would you like done?", askIn: project => `What would you like done in ${project}?`, withWho: who => `What would you like to say to ${who}?`, withWhoIn: (who, project) => `What would you like done with ${who} in ${project}?`,
    placeholder: "Ask a question or describe a task…", people: "Companions and roles", place: "Choose a project or folder", nowhere: "No project", nowhereNote: "Files go to a folder of Daoris's own", newProject: name => `New project “${name}”`, projectName: "Search, or name a new project",
    connect: "Sign in to an account to begin", manage: "Manage accounts", needAccount: "Sign in to an account first", active: "Under way", results: "Results", all: n => `All ${n}`, less: "Show less",
    tries: ["Help me plan the weekend", "Write the neighbours a notice about the water being off", "Tell me how far this project has got"], another: "Another one",
  },
  unasked: {
    title: "Act without asking", note: "Agents run commands and edit files without asking, and some also bypass their sandbox. Use this only in projects you trust.", on: "A role or a conversation can have it otherwise at any time.", off: "Off, they ask you every time. A role or a conversation can have it otherwise at any time.",
    now: "The default has changed: they no longer ask first", nowNote: "You have not said yet what everybody may do. That used to mean that they ask every time. Now it is full access: agents run commands and edit files without asking, and some also bypass their sandbox.", of: (role, may) => `${role} (${may})`, kept: what => `Roles that say otherwise stay as they are: ${what}.`, later: "You can change it later in Settings, under General.", fine: "All right", ask: "Ask every time again",
  },
  people: { title: "Companions and roles", search: "Search names, duties, makers or models", all: "All", companions: "Companions", roles: "Roles", team: "Give it to the team", done: "Done", manage: "Manage", none: "Nobody found.", companion: "Companion", addCompanion: "Add a companion", addRole: "New role", create: name => `Somebody new, called “${name}”` },
  talk: {
    search: "Find in this conversation", results: "Results", overview: "Overview", files: "Results & files", beside: "Overview", closeBeside: "Close", placeholder: "Write a message", bring: "Ask someone in", everyone: "Everyone", writing: "Writing", thinking: "Thinking", remembered: what => `Noted: ${what}`, waits: until => `Used up. Goes on at ${until}`, waitsAny: "Used up. Goes on when another account has room",
    unheard: n => `It had not heard ${n === 1 ? "the last thing" : `the last ${n} things`} you said before it was stopped. It will with your next words.`, leftToYou: "Left to you.", switched: (from, to) => `Went from ${from} to ${to}`, notes: [], facts: { input: "Tokens read", cached: "Tokens read from cache", output: "Tokens written" }, empty: "Begin here", archive: "Archive", unarchive: "Take out of the archive", unread: "Mark as unread", folder: "Open the folder", open: "Open in its own program",
    movesAfter: (what, maker) => `${maker} takes over once this is over: ${what.join(", ")}`, moves: maker => `${maker} is taking over`, stays: "Stay as it is", comes: (maker, along, asks) => `${maker} takes over with your next words${along.length ? `, and is given ${along.join(" and ")}` : ""}${asks ? ". It has no such mode as now, so it asks every time" : ""}`,
    cannot: (next, maker) => `${next} never asks before it acts, and this conversation still has to ask you, so ${maker} goes on with it`, letGo: "Full access, and go over", fromNext: mode => `“${mode}” holds from your next words. Said in the middle of this turn, they cut it off there. Stop this turn to have it hold now`, noAuto: maker => `${maker} does not let this account have it judge for itself, so it asks every time`, why: {},
  },
  moved: {
    said: n => `${n} things that were said`, steps: n => `${n} steps, with what came of them`, out: n => `${n} asked and not answered yet. The answer goes to whoever took over`, unknown: n => `${n} steps nobody knows the end of. They are looked at first`,
    shortened: (cut, left) => [cut && `${cut} cut to their beginning`, left && `the oldest ${left} left out`].filter(Boolean).join(", "), lost: n => `${n} steps gave back so much that only the beginning and the end were kept`, file: "The record of it, as it was at that moment",
    along: (tokens, holds) => `About ${tokens.toLocaleString()} tokens went along${holds ? `, and it holds ${holds.toLocaleString()}` : ""}`,
  },
  leave: {
    may: { command: "May this command be run?", edit: "May this file be changed?", read: "May this file be read?", tool: "May this tool be used?" },
    line: { command: what => `Run ${what}`, edit: what => `Change ${what}`, read: what => `Read ${what}`, tool: what => `Use ${what}` },
    answers: {},
  },
  run: {
    label: who => `The model and effort of ${who}`, title: who => `A model for ${who}`, usual: "Default model", reading: "Asking for its models. The first time takes a moment", unread: { unread: "Its models could not be read", notSignedIn: "Its models can be read once you sign in", cliMissing: "Its program was not found", agentCommandNotRunnable: "Its program cannot be run" }, before: why => `${why}. What was read before is there meanwhile`, unlisted: "Not in its maker's list. It is asked for all the same, and may be refused", again: "Read again", next: "The turn under way ends first. From then on this holds.",
    efforts: {}, parts: {}, blind: "This maker's agent is shown no pictures. It is told where the file is", tooLarge: most => `Over ${most} MB, too large to add`,
  },
  waiting: { title: "Waiting for you", none: "Nothing is waiting for you.", said: who => `What ${who} thinks`, unsure: "Which step this is about is not certain. It may be one of these:", all: "What it was given", cut: bytes => `Too long: only this beginning was handed over, of ${bytes} bytes.`, given: {} },
  overview: { title: "Overview", steps: "Steps", tasks: "In the background", silent: "It has not said where its output goes, so there is nothing to see here.", place: "Folder", people: "Who is on it", asked: "Asked", ownFolder: "Conversation files", made: "Results", bring: "Ask someone in", noFolder: "A folder of its own", hands: "What they have at hand", become: "Name them and keep them" },
  become: { title: "Give them a name and keep them", note: "From now on they are a companion, and this conversation is theirs. In other projects and roles they are the same one.", go: "Keep them" },
  hands: {
    title: who => `What ${who} has at hand`, parts: { role: "What it does", project: "The rules of this project", self: "Who they are", own: "What they remember", shared: "What is known in this project", later: "Brought along when it comes up", talk: "This conversation" },
    setting: "Holds for every turn. A change holds from the next turn", own: "With every turn, in every project and with every maker", shared: "With every turn", later: "When it comes up", talk: "Goes along when another maker takes over",
  },
  learn: {
    menu: "Note what is learned from this", title: "Have it remembered", about: words => `From these words: “${words}”`, own: "Their own, in every project and with every maker", shared: "Known to everybody who works in this project", keep: "Remember it", kept: "Remembered. It holds from the next turn", byHand: "Written by you", somebody: "Somebody",
    elsewhere: "This project keeps what it learns in its own documents", nowhere: "This project keeps nothing",
  },
  remove: { action: "Remove", ask: name => `Remove “${name}”?`, note: "They cannot be chosen any more. Conversations they are in go on, and what they said stays theirs.", project: "It is not listed any more. Its folder and the files in it are not touched, and the conversations stay." },
  members: { title: "Members", companions: "Companions", roles: "Roles", resting: "At rest", none: "There are no companions yet. A companion has a name and a nature, keeps its own experience and is the same one in every project." },
  settings: {
    title: "Settings", back: "Back",
    general: "General", generalNote: "Language, appearance and alerts, for your own window.", look: "Language and appearance", language: "Language", theme: "Appearance", system: "System", light: "Light", dark: "Dark", density: "Spacing", comfortable: "Comfortable", compact: "Compact", textSize: "Text size", small: "Small", medium: "Medium", large: "Large", alerts: "Alerts", remind: "A reminder when something waits for you and the window is not in front",
    work: "Work", may: "What everybody may do", mayNote: "The same with every maker. Where a role or a conversation says otherwise, that holds. A turn under way ends as it began.",
    accounts: "Accounts", accountsNote: "Your own subscriptions. The sign-in stays on this computer. When one is used up the next in this order goes on with the same conversation.", usage: "Usage and limits", usageNote: "What the work in Daoris took, and when each account has room again. A subscription's limit is another measure than tokens: neither is worked out from the other.",
    companions: "Companions", companionsNote: "A companion stays the same one in every role and project, and keeps its own experience.", roles: "Roles", rolesNote: "A role says what the work is, whose agent does it and what it may do.", projects: "Projects", projectsNote: "A project has rules and a folder of its own. What is learned there serves everyone in it.",
  },
  accounts: {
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
    name: "Name", nature: "Nature", natureHelp: "How they speak and go about things. They read this themselves.", work: "What it does", workHelp: "Say what it is responsible for and what good work looks like.", maker: "Whose agent", model: "Model", modelDefault: "The maker's default", permission: "What it may do", askFirst: "Whom it asks first", askFirstHelp: "They decide first, for this once. What they are not sure of comes to you.", nobody: "You, right away", rules: "Rules", rulesHelp: "What everybody who works in this project keeps to.", folder: "Folder", pick: "Choose…", noFolder: "No folder", memory: "Where what is learned is kept", usual: "Usual companions", usualNone: "None", face: "Face", facePick: "Choose a picture", faceDrop: "No picture",
    permissions: { ask: ["Asks every time", "May look. Asks before it edits a file or runs a command"], "accept-edits": ["May edit files", "Edits files without asking, asks before it runs a command"], auto: ["Judges for itself", "Hardly asks. The maker's program judges when to"], "full-access": ["Full access", "May edit any file and run any command, and never asks"] }, never: "This maker's agent never asks before it acts, so it always has full access", asEverybody: what => `As for everybody: ${what}`,
    memories: { daoris: "On this computer", none: "Nowhere", documents: "In the project's own documents" }, documentsHelp: "In AGENTS.md and docs of the project folder, and it travels with the folder.",
  },
  team: {
    lead: "Writer", leadWork: "Do what the person asked and give them the result. Decide what you can by yourself. Ask only what they alone can decide, and ask it once.\n\nWhen it is done, ask the reviewer with ask_colleague to check it: say what the person asked in their words, what you did, and the whole result or where its files are. Put right what the reviewer finds and have it checked again. It is done once it passes. Then tell the person the result and what was checked.",
    check: "Reviewer", checkWork: "Check a colleague's work. Hold it against what the person asked and the rules of the project: whether it is right, whether it is whole, whether anything is said without grounds. Look at the files and the grounds yourself, and change nothing for them. Say first whether it passes, then what has to change, one by one.\n\nWhen a colleague asks leave for a step: agree to what belongs to the work and can be undone. Leave to the person what you are not sure of, what cannot be undone and what would be sent out.",
  },
  find: { placeholder: "Search conversations, projects, members and settings", talks: "Conversations", projects: "Projects", members: "Members", places: "Go to" },
};

const table = defineWords("window", zh, en);
export type Say = typeof zh;
export const useSay = (): Say => useTable(table);
