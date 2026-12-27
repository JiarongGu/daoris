// The makers and their agents: which there are, what each is started with, what goes ahead of the words to it, and which models it offers.
import {
  agentChatPermissionModes, agentSessionInstructionsContext, modelName, setHostNeeds, STRUCTURED_AGENT_RUNTIME_METADATA, structuredAgentRuntimeMetadata, tuiAgentDisplayName, WITH_FILES,
  type HostNeeds, type Model, type SendBody
} from '@daoris/refs/orca'
import { createHash } from 'node:crypto'
import { keepsAccounts } from './accounts.ts'
import type { Companions } from './companions.ts'
import { companionIn, conversations, type Orca } from './orca.ts'
import type { Projects } from './projects.ts'
import type { openTools } from './tools.ts'

export function agentNamed(agent: string): void {
  if (!structuredAgentRuntimeMetadata(agent)) throw new Error(`no agent is called ${agent}`)
}
/** Whether the sign-in this computer has can be used at all. */
export function onComputer(agent: string): void {
  agentNamed(agent)
  if (keepsAccounts(agent)) throw new Error(`${agent} cannot use the sign-in this computer has: Orca would keep Daoris's conversations in the person's own folder then. Sign in with accounts.add instead, to the same subscription if it is to be that one`)
}

const KEY = createHash('sha256').update(WITH_FILES).digest('hex').slice(0, 16)
const wordsOf = ({ blocks }: SendBody) => blocks.map(({ text }) => text ?? '').join('\n')

type Ahead = {
  orca(): Orca
  projects: Projects
  tools: ReturnType<typeof openTools>
  /** Whether that is a repository, so that git has what was there before. */
  hasGit(workspaceId: string): boolean
  /** Settles once programs are looked for where the person's shell finds them. */
  programs: Promise<void>
  startedWith(agent: string, theirs: Readonly<Record<string, string>>): Record<string, string>
  /** An agent is about to get words. */
  begins(sessionId: string, agent: string, effort: string | null): void
  /** What a companion is told with the person's words. */
  brings(bot: Parameters<Companions['brings']>[0], words: string): Promise<(string | undefined)[]>
}
/** Has Orca start and tell every agent as it is to be here. Before Orca is started. */
export function prepareAgents({ orca, projects, tools, hasGit, programs, startedWith, begins, brings }: Ahead): void {
  setHostNeeds((theirs) => {
    const ahead = (which: 'plan' | 'launchUpdate'): HostNeeds['turnContext']['plan'] => async (sessionId, message, held, ...about) => {
      const recordOf = () => conversations().deps.store.getRecord(sessionId)!
      // What an agent was told holds for as long as this is the same. It is asked before anything is waited for, as Orca asks it: a maker can make a summary
      // while the words are on their way, and what comes with them is in the context before that then.
      const context = `${agentSessionInstructionsContext(recordOf())} ${theirs.turnContext.compactionGeneration?.(sessionId) ?? 0}`
      const plan = await theirs.turnContext[which](sessionId, message, held, ...about), { provider, options, location, createdAt } = recordOf()
      begins(sessionId, provider, options?.effort ?? null)
      // Where there is no git, nobody but the person writes over a file. A companion is told so among all else.
      const goes = plan || held !== null || hasGit(location.workspaceId) || companionIn(orca(), sessionId) ? plan : { text: WITH_FILES, instructionsKey: KEY, given() {} }
      const more = await projects.tells(sessionId, wordsOf(message), { context, began: new Date(createdAt) }).catch((error) => console.error('an agent was told nothing of its project', error))
      if (!more) return goes
      return {
        ...goes, text: [goes?.text, more.text].filter(Boolean).join('\n\n'),
        given(receipt) {
          goes?.given(receipt)
          more.given()
        }
      }
    }
    return {
      ...theirs,
      async resolveEnvironment() {
        await programs
        return process.env
      },
      resolveAgentLaunchEnv: (agent) => startedWith(agent, theirs.resolveAgentLaunchEnv(agent)),
      resolveSessionToolServers: tools.equip(theirs.resolveSessionToolServers),
      turnContext: {
        ...theirs.turnContext,
        plan: ahead('plan'),
        launchUpdate: ahead('launchUpdate'),
        async mentions(sessionId, message) {
          const bot = companionIn(orca(), sessionId)
          return [await theirs.turnContext.mentions?.(sessionId, message), ...(bot ? await brings(bot, wordsOf(message)) : [])].filter(Boolean).join('\n\n') || null
        }
      }
    }
  })
}

/** Every maker whose agent can be used here. `permissions` is empty for one that never asks before it acts, and `pictures` says whether it can be
 *  shown any. */
export const makers = () =>
  STRUCTURED_AGENT_RUNTIME_METADATA.map(({ definition: { agent } }) => ({
    agent, name: tuiAgentDisplayName(agent) ?? agent, permissions: agentChatPermissionModes(agent)?.modes ?? [], accounts: keepsAccounts(agent), pictures: conversations().deps.agents.capabilities(agent)?.imagePrompts ?? false
  }))

/** The models a maker offers under the account its conversations use now, as far as they are known at once, and whether they are being read, or
 *  nothing came of it. How hard `model` can think is asked as well, where its maker says that of one at a time. */
export async function models(orca: Orca, { agent, model, waitForListing = false, relist }: { agent: string; model?: string; waitForListing?: boolean; relist?: true }) {
  const { origin, models: listed = [], listingInProgress, unavailable } = await orca.call('agentSession.modelCatalog', { agent, waitForListing, ...(relist ? { relist } : {}), ...(model ? { selectedModel: model } : {}) })
  return { models: (listed as Model[]).map((one) => offer(agent, one)), listingInProgress: listingInProgress as boolean | undefined, unread: (!listingInProgress && origin === 'unknown') || undefined, unavailable: unavailable?.reason as string | undefined }
}
/** A model as a window lists it. `efforts` is missing where its maker does not say. A name that a maker only spells otherwise, such as with a hyphen, is
 *  spelt as where nothing but its id is known. */
function offer(agent: string, { id, label, description, isDefault, efforts, effortsKnown, defaultEffort, supportsFastMode: fast, serviceTiers }: Model) {
  const name = modelName(agent, id), letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  return {
    id, label: letters(name) === letters(label) ? name : label, description, isDefault, defaultEffort, fast, paces: serviceTiers?.map(({ value: id, label, description }) => ({ id, label, description })),
    efforts: effortsKnown === false ? undefined : efforts?.map(({ value: id, label, description }) => ({ id, label, description }))
  }
}
