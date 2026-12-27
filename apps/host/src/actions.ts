// All a window can ask of the host, by name, and all the host says by itself. A window takes its types from here, so both sides have one way to say a
// thing. What Orca has a name for goes through to it as it is: see orca.call, orca.act and orca.follow.
import { AGENT_SESSION_ATTACHMENT_MAX_BYTES as READABLE, getAgentSessionAttachmentStore, openLocalRegularFile, readFileHandleRange, readLocalFileBounded } from '@daoris/refs/orca'
import { readFile } from 'node:fs/promises'
import { relative } from 'node:path'
import type { Accounts } from './accounts.ts'
import { makers, models, onComputer } from './agents.ts'
import type { Arranged } from './arranging.ts'
import type { Companions } from './companions.ts'
import { conversations, type Orca } from './orca.ts'
import { previewRewind, rewind } from './rewind.ts'
import type { openSettings } from './settings.ts'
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
}
export type Notify = <Name extends keyof Notices>(name: Name, params: Notices[Name]) => void

type Parts = {
  orca: Orca
  accounts: Accounts
  companions: Companions
  arranged: Arranged
  usage: ReturnType<typeof openUsage>
  settings: ReturnType<typeof openSettings>
  notify: Notify
}

export function actionsOf({ orca, accounts, companions, arranged, usage, settings, notify }: Parts) {
  const following = new Map<string, () => void>()
  const leave = (id: string) => {
    following.get(id)?.()
    following.delete(id)
  }
  let accountsFollowed = () => {}
  return {
    /** Something Orca's own window can ask, by the name it has there. */
    'orca.call': ({ method, params }: { method: string; params?: unknown }): Promise<any> => orca.call(method, params),
    /** Something that changes a conversation. */
    'orca.act'({ method, sessionId, fields }: { method: string; sessionId: string; fields?: Record<string, unknown> }): Promise<any> {
      const said = method === 'agentSession.send' ? (fields?.body as { blocks: { text?: string }[] }).blocks.map(({ text }) => text ?? '').join('\n') : undefined
      // The person's words to somebody alone. It is settled whom they go to, and whoever listens hears them.
      if (said) arranged.kernel.pass({ kind: 'words', place: sessionId, from: 'person', text: said, named: true, among: [] }, [sessionId])
      return orca.act(method, sessionId, fields)
    },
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

    'makers.list': makers,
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

    'talk.rewindCheckpoint': previewRewind,
    'talk.rewind': (what: Parameters<typeof rewind>[1]) => rewind(orca, what),
    /** Whose agent and which model gave each reply in a conversation, how hard it thought and how many tokens that took. */
    'talk.spent': async ({ sessionId }: { sessionId: string }) => ({ replies: await usage.spent(sessionId, conversations().deps.store.getRecord(sessionId)) }),
    'usage.read': usage.read,

    'companion.remembers': companions.remembers,
    'companion.listens': arranged.listen,
    /** Whoever is removed takes along what they remember. */
    async 'companion.remove'({ companion: botId }: { companion: string }) {
      await orca.call('bots.delete', { botId })
      arranged.listen({ companion: botId, to: [] })
      await companions.forget(botId)
    },
    'arrangement.read': () => ({ arrangement: arranged.now(), listens: settings.now.listens }),
    'arrangement.choose': ({ name }: { name: ReturnType<Arranged['now']> }) => arranged.choose(name),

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
    // It holds from the next start.
    'accounts.useComputer'({ agent, use }: { agent: string; use: boolean }) {
      onComputer(agent)
      const others = settings.now.computerSignIn.filter((one) => one !== agent)
      settings.change({ computerSignIn: use ? [...others, agent] : others })
      return { restart: true }
    },
    'accounts.subscribe'() {
      accountsFollowed()
      accountsFollowed = accounts.subscribe((makers) => notify('accounts.event', { makers }))
      return accounts.list()
    },
    'accounts.unsubscribe': () => accountsFollowed()
  }
}

export type Actions = ReturnType<typeof actionsOf>
