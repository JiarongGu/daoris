# 引用 Orca 和 DeepSeek harness

两个 MIT 项目以 git 子模块的形式放在仓库根目录的 `refs/` 下，各锁定在一个提交上。道衍直接使用它们的源码：不复制，不 fork，也不改。

整个仓库里只有这个包能伸手进 `refs/`。别的代码从这里拿，写 `import … from '@daoris/refs/orca'`。换一家的实现，也只改这里和用到它的那一处。

| 在哪 | 是什么 |
| --- | --- |
| `src/orca.ts`、`src/deepseek-harness.ts` | 引用文件，一家一个：开头是它的许可声明，接着一样一行，写明是什么、来自它的哪个文件 |
| `src/orca-tools.ts` | Orca 里窗口的页面要用的几样，不碰 Node。页面从 `@daoris/refs/orca-tools` 拿 |
| `src/orca-window.ts` | 窗口的主进程要用的：回答里画的那一页，不让它转到别处去。从 `@daoris/refs/orca-window` 拿 |
| `types/` | 道衍依赖的那一小部分类型，手写。类型检查只看这里，不读 `refs/` |
| `deps/orca`、`deps/deepseek-harness` | 它们的代码要用的第三方包，版本范围照它们的 `package.json` 写。两家要的版本不同，所以各一份。Orca 自带的 xterm 要先编才能用，这里从 npm 取同一个版本，名单在 `tools/repos.ts` |
| `tools/refs.ts`、`tools/restore.ts` | 下面的几条命令，和按锁定的提交取回子模块 |
| `tools/build.ts` | 打包：照引用文件去它们的源码里取，用它们自己的别名和 Orca 自己的打包配方 |
| `tools/build.ts` 里的 `stageSearch` | 把 Orca 搜文件用的 `rg` 放到它找的地方，只带这台电脑的系统那一份 |
| `tools/native.ts` | 编 Orca 在 Windows 上要的、不是脚本的几样：两个原生模块，和 agent 用的 `orca` 命令。它自己的那个命令要 Rust 才编得出来，这里用 C++ 写了一个做同一件事的（`launcher/orca.cc`） |
| `instead/` | 打包时顶替 Orca 的文件，一份一个，[`list.ts`](instead/list.ts) 是全部，写明各顶替哪一个、为什么 |
| `src/arranging.ts` | 顶替的文件从这里去问内核 |
| `src/tool-server.ts` | 给一段对话多带一个 MCP 服务。Orca 只有给所有对话的名单和给一位 bot 的名单，没有这个口子 |
| [`systems.md`](systems.md) | 对照表：道衍的每个系统用哪一家的 |

## 取回

```sh
npm run refs                # 取回锁定的那一版，再核对
npm run refs -- check       # 只核对：提交对不对、有没有被改过、第三方版本跟没跟上
```

`npm run check` 和打包都会先核对，不对就说出该运行哪条命令。

共约 180 MB，只取锁定的那一个提交。本机别处已经有这个提交时从那里拷，不下载：先看主检出的 `refs/`，再看主检出的 `local/refs/orca` 和 `local/refs/deepseek-harness`（可以放完整的副本）。

## 引用一样新东西

1. 在引用文件里加一行 `export`，路径写到对方仓库里的那个文件，上面一行写它是什么。
2. 在 `types/` 里写上道衍会用到的那部分类型。
3. 运行 `npm run build -w @daoris/host`。缺第三方包时，构建会说出包名和它要的版本，照着加进 `deps/`，再运行 `npm install`。

只引用产品代码，不引用它们的测试代码：那部分随时会被清理掉。

每引用一个新项目，在 `src/` 里加一个这样的文件，声明照现有的写：项目名、仓库地址、版权人、哪种许可、许可全文在哪、按 `refs/` 锁定的提交引用，不复制也不改。用 `/*!` 开头，打包后会留在成品的末尾。提交号不写在这里，只在子模块一处。然后加上子模块（`.gitmodules`）、`tools/repos.ts` 里的一行和 `deps/` 里的一份。

类型是手写的，所以对方改了形状，类型检查看不出来，要靠 `apps/host` 的测试。名字没了或挪了地方，构建会直接指到引用文件的那一行。

## 换版本

```sh
npm run refs -- use orca <完整的提交号>
```

依次做完：取那一版，把 `deps/` 里的版本改成它现在要的，安装，打包，跑测试。哪一步不过就停在哪一步。都过了再提交。

## 换掉它们的某个文件

默认照它们的来。理由充分时，可以在打包时用道衍自己的文件顶替那一个，`refs/` 里的仍然不改。先确认换设置、换接法都解决不了。

写法：在 `instead/` 里放一个文件，第一句 `export * from` 原来那一个，只写要换的那几样，别的都还是 Orca 的。要换的那几样也先调原来的，再改它答的：照抄一份再改，会把它没提到的规矩一起省掉；再在 [`list.ts`](instead/list.ts) 加一行，写明理由。现在有二十四个，分四类：

- **问内核的八个。** Orca 定“谁来做、什么时候做”的几处，各改成先问一声，见[后台的说明](../../apps/host/README.md#谁来做什么时候做)。
- **伙伴的十个。** 开头的话前面加上它是谁、活不只是代码，Orca 的那段跟在后面，只拿掉叫它提议去接 Slack、Linear、GitHub 和 Google 的几句；它的那一页一改就告诉灵台；夜里问的换成道衍的，答案交回 Orca 自己的草稿那一步去核对和写；共用的外接工具按这段对话做的项目给，不按它的家；人选的文件夹也告诉 Claude，看那里的东西不必再问。
- **别碰这个人自己的东西的五个。** 主目录换成道衍自己的；Codex 在 Windows 上登录不开命令行窗口；agent 的环境变量由后台给；`orca` 命令叫对名字；不留常驻的终端进程。
- **提交说明的一个。** 照人看到的全部改动写，不先替人暂存。

换了 Orca 的版本，靠两道检查看出哪里要跟着改：打包时，哪一行没有顶替上、Orca 自己还有谁在用原来的、要换的名字没了，都报错；`npm run typecheck` 对着 Orca 的源码核对，收进来和交出去的都得和原来的一样。

## 不带进来的

`posthog-node` 只管上报数据，打包时换成一个一加载就报错的空壳。名单是 `tools/build.ts` 里的 `LEFT_OUT`。
