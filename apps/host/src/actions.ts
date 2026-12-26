// All a window can ask of the host, by name, and all the host says by itself. A window takes its types from here, so both sides
// have one way to say a thing.
import type { Waiting } from '@daoris/character'
import { AGENT_SESSION_ATTACHMENT_MAX_BYTES as READABLE, openLocalRegularFile, readFileHandleRange, readLocalFileBounded, type ConversationEvent, type ConversationStatus } from '@daoris/refs/orca'
import { writeFileSync } from 'node:fs'
import type { Accounts } from './accounts.ts'
import { modeWith, onComputer, type Conversations } from './conversations.ts'
import type { Asking } from './questions.ts'
import type { Line, openRooms, RoomInList } from './rooms.ts'
import type { Waiting as Waits, Writing } from './turns.ts'

/** So much of a file that is still being written is read at once. */
const LATELY = 512 * 1024

/** What the host says by itself. */
export type Notices = {
  ready: { pid: number }
  /** The last it says, where it could not leave by itself and has to be ended: all is kept, and these threads would not end. */
  heldUp: { threads: string[] }
  'agentSession.event': { sessionId: string; event: ConversationEvent } & Asking
  'agentSession.status': ConversationStatus & { accountId: string | null }
  'accounts.event': { makers: Awaited<ReturnType<Accounts['list']>> }
  /** What `makers.list` says is another. */
  'makers.changed': { makers: ReturnType<Conversations['makers']> }
  'room.said': { room: number; message: Line }
  'room.writing': Writing
  'room.waits': Waits
  'room.changed': RoomInList
  'person.waiting': { waiting: Waiting[] }
}
export type Notify = <Name extends keyof Notices>(name: Name, params: Notices[Name]) => void

type Parts = {
  conversations: Conversations
  rooms: ReturnType<typeof openRooms>
  notify: Notify
  /** What `host.json` says, and where that is. */
  file: string
  commands: Readonly<Record<string, string>>
  computer: string[]
}

export function actionsOf({ conversations, rooms, notify, file, commands, computer }: Parts) {
  const { accounts } = conversations
  const following = new Map<string, () => void>()
  let accountsFollowed = () => {}
  return {
    ...rooms.actions,
    'makers.list': conversations.makers,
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
    'file.keep': conversations.keepFile,
    'agentSession.create': (input: Parameters<Conversations['create']>[0]) => conversations.create({ ...input, permission: input.permission ?? modeWith(input.agent, rooms.everybodyMay()) }),
    'agentSession.modelCatalog': async (params: { agent: string; workspace?: string }) => ({ models: await conversations.models(params) }),
    async 'agentSession.send'(words: Parameters<Conversations['send']>[0]) {
      await conversations.ready(words.sessionId)
      return conversations.send(words)
    },
    'agentSession.cancel': conversations.cancel,
    'agentSession.stopTask': conversations.stopTask,
    'agentSession.options': conversations.options,
    'agentSession.respondToApproval': (params: Parameters<Conversations['respond']>[1]) => conversations.respond('approval', params),
    'agentSession.respondToQuestion': (params: Parameters<Conversations['respond']>[1]) => conversations.respond('question', params),
    'agentSession.history': conversations.history,
    'agentSession.list': conversations.list,
    async 'agentSession.subscribe'({ sessionId }: { sessionId: string }) {
      const end = await conversations.subscribe(sessionId, (event, asking) => notify('agentSession.event', { sessionId, event, ...asking }))
      following.get(sessionId)?.()
      following.set(sessionId, end)
    },
    'agentSession.unsubscribe'({ sessionId }: { sessionId: string }) {
      following.get(sessionId)?.()
      following.delete(sessionId)
    },
    'agentSession.rewindCheckpoint': conversations.previewRewind,
    'agentSession.rewind': conversations.rewind,
    'agentSession.delete': conversations.remove,
    'agentSession.keepWaiting': conversations.keepWaiting,
    'agentSession.spent': conversations.spent,
    'usage.read': async (params: Parameters<Conversations['usage']>[0]) => ({ makers: await conversations.usage(params) }),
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
      const others = computer.filter((one) => one !== agent)
      computer = use ? [...others, agent] : others
      writeFileSync(file, `${JSON.stringify({ commands, computerSignIn: computer }, null, 2)}\n`)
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
