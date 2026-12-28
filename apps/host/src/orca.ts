// Orca's whole backend in this process: conversations, rooms, companions, the work they hand out, accounts, folders and git. Orca puts it together, as it
// does for its own window, and it is asked here as that window asks, by the names Orca has for it.
import {
  botGroupRoomOfSession,
  computeAgentSessionPayloadFingerprint,
  createNodeServiceEnvironment,
  createStructuredAgentSessionOperationId,
  DEFAULT_RPC_DISPATCH_CONFIG,
  desktopRuntimeDispatchOptions,
  getOrcadCliLauncherPath,
  getStructuredAgentSessionHost,
  handPagesOn,
  installOrcadHostAdapters,
  ORCHESTRATION_CONTRACT_VERSION,
  prepareOrcadCliLauncher,
  prepareOrcadSecretStoreAndMigrate,
  RpcDispatcher,
  setAppEnvironment,
  startBackendCore,
  type Answer,
  type Bot,
  type OrcaRuntime,
  type SettingsStore
} from '@daoris/refs/orca'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const WINDOW = 'daoris'

type Options = {
  data: string
  state: string
  /** Called with Orca's settings once they are read, and before anything goes by them. */
  settle(store: SettingsStore): void | Promise<void>
  /** Whoever has the pages of the web. */
  pages: Parameters<typeof handPagesOn>[0]
}

export async function openOrca({ data, state, settle, pages }: Options) {
  installOrcadHostAdapters()
  handPagesOn(pages)
  const { environment, runQuitHandlers } = createNodeServiceEnvironment({
    // What Orca keeps in the home folder it keeps in Daoris's own, with the folder for work that belongs nowhere else.
    getPath: (name) => (name === 'userData' ? state : name === 'home' ? data : join(state, name)),
    getAppPath: () => fileURLToPath(new URL('.', import.meta.url)),
    getVersion: () => '0.0.0',
    // A packaged Orca fetches rules, policies and updates by itself. This is not one.
    isPackaged: () => false,
    getCliLauncherPath: getOrcadCliLauncherPath
  })
  setAppEnvironment(environment)
  const made = Promise.withResolvers<{ runtime: OrcaRuntime; store: SettingsStore }>()
  const backend = await startBackendCore({
    userDataPath: state,
    supervised: false,
    initializeHomeWorkspace: true,
    desktopProfile: true,
    options: { bind: '127.0.0.1', port: 0, noPairing: true },
    prepareCliLauncher: prepareOrcadCliLauncher,
    prepareSecrets: prepareOrcadSecretStoreAndMigrate,
    prepareFirstRunEducation: settle,
    runQuitHandlers,
    exposeRuntime: (runtime, store) => made.resolve({ runtime, store })
  })
  const { runtime, store } = await made.promise
  await runtime.ensureStructuredAgentSessionHost()
  // Orca tells of the conversations that have a tab in its window. Here none has one: those of set times and of helpers are to be read as well, and so is one
  // whose tab Orca has closed, as it does with all in a copy that goes. Of that it says the same as of one that was deleted, which has no record any more.
  const open = conversations(), { clientDelivery, deps: { store: known } } = open
  clientDelivery.publishSavedStatusGroup((publish) => { for (const one of known.listConversations()) if (!known.isSessionTabVisible(one.sessionId)) publish(one) })
  const tellAgain = async (sessionId: string) => {
    for (let left = 200; left && known.getRecord(sessionId) && open.hasSession(sessionId); left--) await delay(100, undefined, { ref: false })
    const one = known.getConversation(sessionId)
    if (one) clientDelivery.publishSavedStatusGroup((publish) => publish(one))
  }
  clientDelivery.subscribeStatus({ id: `${WINDOW}-closed`, emit: (event) => { if (event.type === 'removed') for (const one of event.sessionIds) setImmediate(() => void tellAgain(one)) } })

  const dispatcher = new RpcDispatcher({ runtime, ...DEFAULT_RPC_DISPATCH_CONFIG })
  const closing = new AbortController()
  const asked = (method: string, params: unknown) => ({ id: randomUUID(), authToken: WINDOW, orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION, method, params })
  const as = (signal: AbortSignal, method: string) => ({ ...desktopRuntimeDispatchOptions(WINDOW, signal, method), windowKey: WINDOW })

  /** One thing its window can ask of it. */
  async function call(method: string, params: unknown = null): Promise<any> {
    const answer = await dispatcher.dispatch(asked(method, params), as(closing.signal, method))
    if (!answer.ok) throw new Error(answer.error.message)
    return answer.result
  }

  return {
    runtime,
    store,
    call,
    /** One that changes a conversation. It carries a mark of what it asks for, so that a repeat is not done twice. */
    async act(method: string, sessionId: string, fields: Record<string, unknown> = {}): Promise<any> {
      const kind = /^agentSession\.respondTo(Approval|Question)$/.exec(method)?.[1]?.toLowerCase()
      const envelope = {
        sessionId,
        clientOperationId: createStructuredAgentSessionOperationId(randomUUID),
        expectedRuntimeFence: conversations().deps.store.getConversation(sessionId)?.currentFence ?? null,
        payloadFingerprint: computeAgentSessionPayloadFingerprint({ method: kind ? `agentSession.respondTo:${kind}` : method, sessionId, fields })
      }
      return value(await call(method, { envelope, ...fields }))
    },
    /** What goes on being told until `leave` is called, which this gives back. */
    follow(method: string, params: unknown, hear: (event: any) => void): () => void {
      const over = new AbortController()
      void dispatcher.dispatchStreamingObjects(asked(method, params), (answer) => {
        if (over.signal.aborted) return
        if (answer.ok) hear(answer.result)
        else hear({ type: 'failed', message: answer.error.message })
      }, as(AbortSignal.any([over.signal, closing.signal]), method)).catch((error) => hear({ type: 'failed', message: (error as Error).message }))
      return () => over.abort()
    },
    /** The agents stop. What was under way goes on at the next start. */
    async close(): Promise<void> {
      closing.abort()
      await backend.stop()
    }
  }
}
export type Orca = Awaited<ReturnType<typeof openOrca>>

/** Every conversation there is, for what Orca's window has no name for. */
export function conversations() {
  const host = getStructuredAgentSessionHost()
  if (!host) throw new Error('the conversations are not open')
  return host
}

/** The workspace of a companion's home. */
export const workspaceOf = ({ folderWorkspaceId }: Pick<Bot, 'folderWorkspaceId'>) => `folder:${folderWorkspaceId}`
/** Whose agent is at work in a conversation, and where. Nothing where there is none of that name. */
export const conversation = (sessionId: string) => getStructuredAgentSessionHost()?.deps.store.getConversation(sessionId)
/** The companion whose conversation that is. */
export function companionIn({ runtime }: Pick<Orca, 'runtime'>, sessionId: string): Bot | undefined {
  const at = conversation(sessionId)?.location.workspaceId
  return at === undefined ? undefined : runtime.parts.bots.bots.list().find((bot) => workspaceOf(bot) === at)
}
/** Whether it is a member's of a room, which can be gone by now. */
export const isInRoom = (sessionId: string): boolean => sessionId.startsWith('bot-group-member-')
/** The room that a conversation is a member's of. */
export const roomOf = ({ runtime }: Pick<Orca, 'runtime'>, sessionId: string): string | undefined => botGroupRoomOfSession(runtime, sessionId)?.group.id

export function value<T>(answer: Answer<T>): T {
  if (answer.ok) return answer.value
  throw new Error(`${answer.refusal.code}: ${answer.refusal.message}`)
}
