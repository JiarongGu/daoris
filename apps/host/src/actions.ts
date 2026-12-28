// All a window can ask of the host, by name, and all the host says by itself. A window takes its types from here, so both sides have one way to say a
// thing. What Orca has a name for goes through to it as it is: see orca.call, orca.act and orca.follow.
import { AGENT_SESSION_ATTACHMENT_MAX_BYTES as READABLE, agentSessionAttachmentStoreRoot, getAgentSessionAttachmentStore, getProfileUserDataPath, inTalk, normalizeProxyUrl, openLocalRegularFile, readFileHandleRange, readLocalFileBounded, sendTo, structuredAgentConfiguredArgs, type PageAnswer, type PageAsked, type PermissionMode, type Room } from '@daoris/refs/orca'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { Accounts, placeAccounts } from './accounts.ts'
import { agentNamed, commandFor, makers, models, onComputer } from './agents.ts'
import type { Arranged } from './arranging.ts'
import { changedIn, committedIn, madeAtHome } from './changed.ts'
import { openCommits } from './commits.ts'
import type { Companions } from './companions.ts'
import { conversations, type Orca } from './orca.ts'
import type { PluginsHere } from './plugins.ts'
import { folderKey, type Projects, type ProjectSays } from './projects.ts'
import { finishRewind, halves, previewRewind, rewind, wentBack } from './rewind.ts'
import { searchSaid } from './search.ts'
import type { openSettings } from './settings.ts'
import { stopRun } from './times.ts'
import type { openUsage } from './usage.ts'

/** So much of a file that is still being written is read at once. */
const LATELY = 512 * 1024

/** What the host says by itself. */
export type Notices = {
  ready: { pid: number }
  /** The last it says, where it could not leave by itself and has to be ended: all is kept, and these threads would not end. */
  heldUp: { threads: string[] }
  /** What Orca tells whoever follows, under the name they gave it. */
  'orca.told': { id: string; event: any }
  'accounts.event': { makers: Awaited<ReturnType<Accounts['list']>> }
  /** One of them stands in another way than it did, or was opened or closed. */
  'plugins.changed': Record<string, never>
  'pages.enable': Record<string, never>
  'pages.cancel': { id: string }
}
/** What the host asks of the window: it has the pages of the web that somebody here works in. */
export type Asked = {
  /** Something is to be done with one, by Orca's name for it. */
  'pages.run': (asked: PageAsked) => PageAnswer
  /** All are to be closed, and nothing kept of them. Also asked at each start as long as nobody is to have any. */
  'pages.forget': () => void
}
export type Notify = <Name extends keyof Notices>(name: Name, params: Notices[Name]) => void

type Parts = {
  orca: Orca
  places: ReturnType<typeof placeAccounts>
  accounts: Accounts
  companions: Companions
  projects: Projects
  arranged: Arranged
  plugins: PluginsHere
  usage: ReturnType<typeof openUsage>
  settings: ReturnType<typeof openSettings>
  notify: Notify
}

export function actionsOf({ orca, places, accounts, companions, projects, arranged, plugins, usage, settings, notify }: Parts) {
  const following = new Map<string, () => void>()
  const leave = (id: string) => {
    following.get(id)?.()
    following.delete(id)
  }
  let accountsFollowed = () => {}
  const commits = openCommits(orca)
  return {
    /** Something Orca's own window can ask, by the name it has there. */
    async 'orca.call'({ method, params }: { method: string; params?: unknown }): Promise<any> {
      const answer = await inTalk((params as { sessionId?: string } | null)?.sessionId, () => orca.call(method, params))
      if (method === 'bots.create') await companions.welcomed()
      return answer
    },
    /** Something that changes a conversation. */
    'orca.act'({ method, sessionId, fields }: { method: string; sessionId: string; fields?: Record<string, unknown> }): Promise<any> {
      const said = method === 'agentSession.send' ? (fields?.body as { blocks: { text?: string }[] }).blocks.map(({ text }) => text ?? '').join('\n') : undefined
      const done = orca.act(method, sessionId, fields)
      if (said) void done.then(() => arranged.said(sessionId, said), () => {})
      return done
    },
    /** Says something in a room of several, to those of `to` and to those who were `picked` by name in it, or to whomever it goes to where that is nobody. */
    'room.say': ({ to, picked, ...said }: { groupId: string; /** One that was begun anew there. */ threadId?: string; text: string; to: readonly string[]; picked?: readonly string[]; images?: readonly string[]; followUps?: 'steer' | 'queue' }): Promise<any> =>
      sendTo({ to, picked }, async () => {
        const { groups } = await orca.call('bots.groups.list'), { revision } = (groups as Room[]).find(({ id }) => id === said.groupId)!
        return orca.call('bots.groups.send', { ...said, revision, messageId: randomUUID() })
      }),
    /** Tells what Orca does of it, as \`orca.told\` under \`id\`, until \`orca.leave\`. */
    'orca.follow'({ id, method, params = null }: { id: string; method: string; params?: unknown }): void {
      leave(id)
      following.set(id, orca.follow(method, params, (event) => notify('orca.told', { id, event })))
    },
    'orca.leave': ({ id }: { id: string }) => leave(id),

    /** Has a folder of the person's to work in, a repository or not, and says which it is there. One that is there already is found again. */
    async 'project.open'({ path }: { path: string }): Promise<{ project: string; workspace: string }> {
      const add = async (kind: 'git' | 'folder') => (await orca.call('repo.add', { path, kind })).repo
      const { rootPath } = await orca.call('repo.enclosingGitRepo', { parentPath: path }), { id: project } = await add(rootPath && relative(rootPath, path) === '' ? 'git' : 'folder')
      // Orca saves it within a second. A conversation that was begun there meanwhile would not find its folder again.
      await orca.store.flushPendingOrThrowAsync()
      const { worktrees } = await orca.call('worktree.list', { repo: `id:${project}` })
      return { project, workspace: worktrees.find((one: { isMainWorktree: boolean }) => one.isMainWorktree).id }
    },

    /** The folders there are to work in, and the one for what belongs to none. */
    async 'project.list'() {
      const { worktrees } = await orca.call('worktree.list', {}), all = orca.store.getRepos().map(({ id, path, displayName: name, kind, worktreeBaseRef }) => ({
        id, name, folder: path, kind: kind ?? 'git', isHome: projects.isHome(path), memory: 'daoris' as const, ...projects.saysOf(path),
        /** The branch that copies begin from and go back to, where the person chose one. */
        base: worktreeBaseRef,
        workspaces: (worktrees as { id: string; repoId: string; path: string; branch: string; displayName: string; isMainWorktree: boolean; baseRef?: string; createdAt?: number }[]).filter(({ repoId }) => repoId === id).map(({ id, path: folder, branch, displayName: name, isMainWorktree: isMain, baseRef: base, createdAt: at }) => ({ id, folder, branch, name, isMain, base, at }))
      }))
      return { projects: all.filter(({ isHome }) => !isHome), home: all.find(({ isHome }) => isHome), /** Where the copies are. */ copies: orca.store.getSettings().workspaceDir, /** Where the files are kept that come with words. */ files: agentSessionAttachmentStoreRoot(getProfileUserDataPath()) }
    },
    /** It is not listed any more. The folder and what is in it stay. */
    'project.remove': async ({ project }: { project: string }): Promise<void> => void (await orca.call('repo.rm', { repo: `id:${project}` })),

    /** What the person calls it, what they want of all work there, where what is learned there is kept, and which branch copies begin from. */
    async 'project.change'({ project, name, base, ...says }: { project: string; name?: string; /** Null for the usual one. */ base?: string | null } & ProjectSays): Promise<void> {
      const folder = projects.folderOf(project), repo = orca.store.getRepo(project)!
      await (says.memory === undefined ? projects.say(folder, says) : companions.around(() => projects.say(folder, says), { folder: folderKey(folder), project: name || repo.displayName }))
      // Asked by its name for it, Orca only ever sets a branch, and never goes back to the usual one.
      if (base !== undefined) orca.store.updateRepo(repo, { worktreeBaseRef: base ?? undefined })

      // This one also tells whoever has the projects open.
      await orca.call('repo.update', { repo: `id:${project}`, updates: { displayName: name || repo.displayName } })
    },
    'tree.see': commits.see,
    'tree.commit': commits.commit,
    'tree.send': commits.send,
    'tree.sign': commits.sign,
    'project.remembers': projects.remembers,
    'project.keep': projects.keep,
    'project.takeBack': projects.takeBack,
    'project.about': (what: Parameters<typeof projects.about>[0]): Promise<void> => companions.around(() => projects.about(what)),

    /** What has come into the folder of a conversation or changed there since then: its project's, or the copy of it that it works in, and the homes of the
     *  companions in it. */
    async 'talk.changed'({ project, workspace, companions: whose = [], since }: { project?: string | undefined; workspace?: string | undefined; companions?: readonly string[]; since: number }): Promise<{ path: string; at: number }[]> {
      const { path: main, kind } = (project !== undefined && orca.store.getRepo(project)) || {}, path = main !== undefined && workspace?.startsWith(`${project}::`) ? workspace.slice(`${project}::`.length) : main
      const atHome = (await Promise.all(whose.map(async (one) => { const home = companions.homeOf(one); return (await madeAtHome(home, since)).map(({ path, at }) => ({ path: join(home, path), at })) }))).flat()
      if (path === undefined) return atHome
      const known = kind === 'folder' ? undefined : (await orca.call('git.status', { worktree: `id:${project}::${path}` })).entries.flatMap((one: { path: string; status: string }) => (one.status === 'deleted' ? [] : one.path))
      return [...(await changedIn(path, since, known && [...new Set<string>([...known, ...(await committedIn(path, since))])])), ...atHome]
    },

    'time.stop': (which: Parameters<typeof stopRun>[1]) => stopRun(orca, which),
    'makers.list': () => makers(orca, { places, settings }),
    /** What is to be run in a command line for a maker's program, and with what. */
    'makers.command': (asked: Parameters<typeof commandFor>[2]) => commandFor(orca, { places, settings }, asked),
    /** Which program is a maker's, where it is not simply on PATH, what it is started with besides, and whether the sign-in that it has on this computer may be
     *  used. It holds from the next time that its program is started. */
    async 'makers.change'({ agent, program, args, env, usesComputer }: { agent: string; program?: string | null; args?: string; env?: Record<string, string>; usesComputer?: boolean }): Promise<void> {
      agentNamed(agent)
      if (usesComputer !== undefined) {
        onComputer(agent)
        const others = settings.now.computerSignIn.filter((one) => one !== agent)
        settings.change({ computerSignIn: usesComputer ? [...others, agent] : others })
      }
      // One that cannot be read would keep its agent from being started at all.
      if (args) structuredAgentConfiguredArgs(agent, { agentDefaultArgs: { [agent]: args } })
      const put = <Value>(all: Readonly<Record<string, Value>>, value: Value | null | undefined, isAny: boolean) => { const { [agent]: _, ...others } = all; return isAny ? { ...others, [agent]: value as Value } : others }
      if (program !== undefined) settings.change({ commands: put(settings.now.commands, program, !!program) })
      if (args !== undefined) settings.change({ args: put(settings.now.args, args.trim(), !!args.trim()) })
      if (env) settings.change({ env: put(settings.now.env, env, Object.keys(env).length > 0) })
      orca.store.updateSettings({ agentCmdOverrides: settings.now.commands, agentDefaultArgs: settings.now.args, agentDefaultEnv: places.folders() }, { notifyListeners: true })
      await orca.store.flushPendingOrThrowAsync()
    },
    'makers.models': (asked: Parameters<typeof models>[1]) => models(orca, asked),
    /** All of a file that an agent made, for a window to show. */
    async 'file.read'({ path }: { path: string }) {
      const { handle, stats } = await openLocalRegularFile(path)
      try {
        return { base64: (await readLocalFileBounded(handle, READABLE, stats.size)).toString('base64') }
      } finally {
        await handle.close()
      }
    },
    /** What was added to a file since it was read up to `from`. The last of it where that is too much, or the file begins anew. */
    async 'file.readOn'({ path, from }: { path: string; from?: number }) {
      const { handle, stats: { size } } = await openLocalRegularFile(path)
      try {
        const at = from !== undefined && from <= size && size - from <= LATELY ? from : Math.max(0, size - LATELY)
        const { contentBase64: base64, bytesRead } = await readFileHandleRange(handle, size, at, LATELY)
        return { base64, from: at, to: at + bytesRead, size }
      } finally {
        await handle.close()
      }
    },
    /** Keeps a file that is to come with somebody's words: what is in it, or what is in the one at `from` now. */
    'file.keep': async ({ name, from, base64 = '' }: { name: string; from?: string; base64?: string }) => ({ path: await getAgentSessionAttachmentStore()!.storeFile(name, from ? await readFile(from) : Buffer.from(base64, 'base64')) }),

    /** The conversations in which all of these words were said, by the last that has them: of all there are, or `among` these. */
    'talk.search': (what: Parameters<typeof searchSaid>[1]) => searchSaid(orca, what),
    'talk.rewindCheckpoint': previewRewind,
    'talk.rewind': (what: Parameters<typeof rewind>[1]) => rewind(orca, what),
    'talk.wentBack': wentBack,
    /** Those that were left half way: the conversation went back, and the files did not. */
    'talk.halves': async () => ({ halves: await halves() }),
    'talk.finishRewind': finishRewind,
    /** Whose agent and which model gave each reply in a conversation, how hard it thought and how many tokens that took. */
    'talk.spent': async ({ sessionId }: { sessionId: string }) => ({ replies: await usage.spent(sessionId, conversations().deps.store.getRecord(sessionId)) }),
    'usage.read': usage.read,

    'companion.list': companions.list,
    'companion.add': companions.add,
    'companion.change': companions.change,
    'companion.remembers': companions.remembers,
    'companion.keep': companions.keep,
    'companion.takeBack': companions.takeBack,
    'companion.restore': companions.restore,
    'companion.confirm': companions.confirm,
    'companion.lines': companions.lines,
    'companion.nights': companions.nights,
    'companion.undoNight': companions.undoNight,
    'companion.memoryNames': companions.memoryNames,
    'companion.haveMemory': companions.haveMemory,
    'companion.listens': arranged.listen,
    /** Whoever is removed takes along what they remember. */
    async 'companion.remove'({ companion: botId }: { companion: string }) {
      await orca.call('bots.delete', { botId })
      arranged.listen({ companion: botId, to: [] })
      await companions.forget(botId)
    },
    /** The plugins there are, and how those that are open stand. What one shows is for the window to draw, and what is pressed there goes back to it. */
    'plugin.list': plugins.list,
    'plugin.open': plugins.open,
    'plugin.close': plugins.close,
    'plugin.press': plugins.press,
    'settings.read'() {
      const { nativeChatPermissionMode: permissions = 'full-access', httpProxyUrl: proxy = '', nativeChatInlineVisuals: visuals = true } = orca.store.getSettings()
      const { listens, about, before: { left } } = settings.now
      return { permissions, arrangement: arranged.now(), listens, about, left, proxy, visuals }
    },
    /** What everybody may do, of whatever maker, where nothing else is said of a conversation or a companion, how it is said who does what, and through which
     *  proxy the makers are reached. An empty one is the system's. `visuals` is whether an agent that is started from now on may draw pages into its answers. */
    async 'settings.change'({ permissions, arrangement, proxy, visuals }: { permissions?: PermissionMode; arrangement?: ReturnType<Arranged['now']>; proxy?: string; visuals?: boolean }): Promise<void> {
      if (arrangement) arranged.choose(arrangement)
      const through = proxy === undefined ? undefined : normalizeProxyUrl(proxy)
      if (through && !through.ok) throw new Error(through.message)
      if (!permissions && !through && visuals === undefined) return
      orca.store.updateSettings({ ...(visuals !== undefined && { nativeChatInlineVisuals: visuals }), ...(permissions && { nativeChatPermissionMode: permissions, agentPermissionDefault: permissions }), ...(through && { httpProxyUrl: through.value }) }, { notifyListeners: true })
      await orca.store.flushPendingOrThrowAsync()
    },

    'accounts.list': accounts.list,
    'accounts.refresh': accounts.refresh,
    'accounts.add': accounts.add,
    'accounts.signIn': accounts.signIn,
    'accounts.signInBy': accounts.signInBy,
    'accounts.pasteCode': accounts.pasteCode,
    'accounts.cancelSignIn': accounts.cancelSignIn,
    'accounts.rename': accounts.rename,
    'accounts.order': accounts.order,
    'accounts.enable': accounts.enable,
    'accounts.select': accounts.select,
    'accounts.remove': accounts.remove,
    'accounts.reset': accounts.reset,
    'accounts.subscribe'() {
      accountsFollowed()
      accountsFollowed = accounts.subscribe((makers) => notify('accounts.event', { makers }))
      return accounts.list()
    },
    'accounts.unsubscribe': () => accountsFollowed()
  }
}

export type Actions = ReturnType<typeof actionsOf>
