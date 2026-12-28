// Daoris's background process. It speaks JSON-RPC over its standard input and output, one line a message,
// with the names Orca gives the same actions.
import { DATA, OUT, STATE } from './environment.ts'
import { JsonRpcLineTransport } from '@daoris/refs/deepseek-harness'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Worker } from 'node:worker_threads'
import type { PageAnswer } from '@daoris/refs/orca'
import type { Asked, Notify } from './actions.ts'
import type { Arranged } from './arranging.ts'
import type { Asks } from './asks.ts'
import type { Orca } from './orca.ts'

/** What it exits with when another host has the folder. */
const IN_USE = 3
/** How long closing may take, as long as Orca gives its own server, and then how long the threads may. */
const SAVING = 15_000
const LEAVING = 2_000

async function main(): Promise<void> {
  // Loaded only now, after ./environment.ts has said where things are kept.
  const { endPrograms, FolderInUse, holdFolder } = await import('./folder.ts')
  const { openOrca } = await import('./orca.ts')
  const { openAccounts, placeAccounts } = await import('./accounts.ts')
  const { accountsBefore, bringAlong, taskOf } = await import('./before.ts')
  const { keepBefore, openMemories } = await import('@daoris/character')
  const { agentNamed, onComputer, prepareAgents } = await import('./agents.ts')
  const { openArranging } = await import('./arranging.ts')
  const { openAsks } = await import('./asks.ts')
  const { openCompanions } = await import('./companions.ts')
  const { openProjects } = await import('./projects.ts')
  const { openSettings } = await import('./settings.ts')
  const { openTools } = await import('./tools.ts')
  const { aroundAsked, botConnectedChatApps, getMainHttpClient, setMainHttpClient, setNetworkProxySettingsSource } = await import('@daoris/refs/orca')
  const { startPlugins } = await import('./plugins.ts')
  const { allBack } = await import('./rewind.ts')
  const { openUsage } = await import('./usage.ts')
  const { actionsOf } = await import('./actions.ts')

  /** What is to be closed, the last that was opened first. */
  const open: (() => unknown)[] = []
  let release = () => {}
  const threads = new Set<Worker>()
  process.on('worker', (thread) => {
    threads.add(thread)
    thread.once('exit', () => threads.delete(thread))
  })
  const window = new JsonRpcLineTransport(process.stdin, OUT)
  const notify: Notify = (name, params) => window.notify(name, params)
  /** Leaving waits for every thread, and nothing ends one that is in the middle of something native. This does not wait. */
  const drop = () => process.kill(process.pid, 'SIGKILL')
  let closing: Promise<void> | undefined
  const close = () => {
    closing ??= end().catch((error) => {
      console.error('closing failed', error)
      drop()
    })
  }
  async function end(): Promise<void> {
    const late = setTimeout(() => {
      console.error(`closing took more than ${SAVING / 1000} seconds, and not all of it may be kept`)
      drop()
    }, SAVING)
    for (const close of open.reverse()) await close()
    clearTimeout(late)
    release()
    setTimeout(() => {
      const left = [...threads].map(({ threadName }) => threadName || 'one without a name')
      console.error(`all is kept, but the host could not leave within ${LEAVING / 1000} seconds and ends itself. Threads that had not ended: ${left.join(', ') || 'none'}`)
      notify('heldUp', { threads: left })
      drop()
    }, LEAVING)
    // The threads are told first, so that none of them starts another program meanwhile.
    await Promise.all([...[...threads].map((thread) => thread.terminate()), endPrograms()])
    process.exit(0)
  }
  try {
    release = holdFolder(DATA, close)
  } catch (error) {
    if (!(error instanceof FolderInUse)) throw error
    console.error(error.message)
    process.exit(IN_USE)
  }

  const settings = openSettings(join(DATA, 'host.json')), { commands, computerSignIn } = settings.now
  Object.keys(commands).forEach(agentNamed)
  computerSignIn.forEach(onComputer)
  const places = placeAccounts({ data: DATA, computer: () => settings.now.computerSignIn, own: () => settings.now.env }), usage = openUsage(STATE)
  const { providerAccountOrder, ...before } = accountsBefore(DATA, STATE, settings.now.before)
  let orca: Orca, arranged: Arranged, asks: Asks
  // Lyntai brings its file up to date as it is opened, and no earlier version can open it then.
  const copy = await keepBefore(join(DATA, 'memory.db')), shut = () => projects.shut()
  // One that was put where another had been can be of an earlier version.
  for (const { file } of Object.values(settings.now.memories)) await keepBefore(file, { isOurs: false }).then((copy) => copy && console.error(`${file} was of an earlier version, and is copied to ${copy} as it was`))
  const memories = openMemories(join(DATA, 'memory.db'), { taskOf: (owner) => taskOf(settings.now.before, owner), placeOf: (owner) => settings.now.memories[owner.replace(/^companion\//, '')], shut })
  open.push(memories.close)
  const projects = openProjects({ data: DATA, orca: () => orca, settings, memories }), companions = openCompanions({ memories, settings, orca: () => orca, workOf: projects.workOf, workAt: projects.workAt, shut }), tools = openTools((sessionId) => [...companions.toolsIn(sessionId), ...projects.toolsIn(sessionId)])
  open.push(tools.close)
  prepareAgents({
    ...places, orca: () => orca, projects, tools, begins: usage.begins,
    // A project's workspace has the project's id ahead of its folder.
    hasGit: (workspaceId) => (orca.store.getRepo(workspaceId.split('::')[0]!)?.kind ?? 'folder') === 'git',
    brings: async (bot, words, at) => [await companions.brings(bot, words, at), arranged.takeOverheard(bot.id), at.app === undefined ? undefined : await asks.waits(bot, at.app)]
  })
  orca = await openOrca({
    data: DATA, state: STATE,
    pages: {
      enable: () => notify('pages.enable', {}),
      async run(asked, signal) {
        const id = randomUUID(), cancel = () => notify('pages.cancel', { id })
        signal.addEventListener('abort', cancel, { once: true })
        try { return await window.request('pages.run' satisfies keyof Asked, { ...asked, id }, signal) as PageAnswer }
        finally { signal.removeEventListener('abort', cancel) }
      },
      forget: async () => void (await window.request('pages.forget' satisfies keyof Asked, {}))
    },
    settle(store) {
      setNetworkProxySettingsSource(() => store.getSettings())
      // Without a window Orca asks the web itself as the environment has it, and not through the proxy the person set.
      const web = getMainHttpClient()
      setMainHttpClient({
        ...web, appliesConfiguredProxy: true,
        fetch(url, init) {
          const { httpProxyUrl } = store.getSettings()
          return httpProxyUrl ? web.fetchThroughProxy!({ httpProxyUrl }, url, init) : web.fetch(url, init)
        }
      })
      const { sourceControlAi, telemetry } = store.getSettings()
      store.updateSettings({
        ...before,
        // Copies of a repository would go into the person's home folder.
        workspaceDir: join(DATA, 'copies'),
        agentDefaultEnv: places.folders(), agentDefaultArgs: settings.now.args, agentCmdOverrides: commands, agentWorkspaceTrustEnabled: true, automaticAccountSwitching: true,
        // A helper is a conversation as any other, and nobody has to look for it in a terminal. What Orca's hooks would tell of agents in terminals they
        // would write into the person's own folders.
        agentDefaultSurface: 'chat', agentStatusHooksEnabled: false,
        // Orca is told nothing of what is done here.
        telemetry: { ...telemetry, optedIn: false },
        // A page of theirs could only be published with an account of Orca's, which nobody has here. An agent told that it may would try in vain.
        artifactSharingEnabled: false,
        // What was said is kept when the copy of a repository goes that it was said in.
        deleteOrcaChatsWithWorkspace: false, deleteAgentTranscriptsWithWorkspace: false,

        // Orca asks for a title in English and does not say in which language it is to be.
        sourceControlAi: { ...sourceControlAi, actions: { ...sourceControlAi?.actions, conversationName: { commandInputTemplate: '{basePrompt}\n\nWrite the title in the language of the first request.' } } }
      })
      // Orca takes an order only of accounts that it knows.
      if (providerAccountOrder) store.updateSettings({ providerAccountOrder })
    }
  })
  open.push(orca.close)
  const accounts = await openAccounts({ orca, programs: places.programs })
  open.push(accounts.close)
  arranged = openArranging({ orca, settings, makers: accounts.signedIn })
  asks = openAsks({ orca, kernel: arranged.kernel, settings, appsOf: botConnectedChatApps, around: aroundAsked })
  open.push(arranged.close, asks.close, tools.answerFor(orca), await companions.welcome())
  // What was written to a companion elsewhere meanwhile comes in as soon as a plugin has it come, and all that a turn asks for is there by now.
  const plugins = startPlugins({ orca, kernel: arranged.kernel, asks, settings, notify })
  open.push(plugins.stop, allBack)

  const own = actionsOf({ orca, places, accounts, companions, projects, arranged, plugins, usage, settings, notify }), actions: Record<string, (params: any) => unknown> = own
  // What cannot be brought along now stays where it is, and is tried again at the next start.
  await bringAlong({ data: DATA, copy, settings, memories, companions, projects, actions: own, save: () => orca.store.flushPendingOrThrowAsync() }).catch((error) => console.error('not all of what was here before could be brought along', error))
  window.onRequest(async (method, params) => {
    const action = actions[method]
    if (!action) throw new Error(`no such method: ${method}`)
    return (await action(params)) ?? {}
  })

  // The window going away closes this too: no second background is left behind.
  process.stdin.on('end', close)
  OUT.on('error', close)
  process.on('SIGTERM', close)
  process.on('SIGINT', close)
  window.start()
  notify('ready', { pid: process.pid })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
