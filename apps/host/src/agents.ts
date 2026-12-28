// The makers and their agents: which there are, what each is started with, what goes ahead of the words to it, and which models it offers.
import {
  agentChatPermissionModes, agentSessionInstallCommand, agentSessionInstructionsContext, agentSessionSetupFor, agentSessionSignInCommand, agentSessionSignInEnv, buildLaunchProxyEnv, inTalk, isSaidHere, isThePersons, modelName, setHostNeeds, STRUCTURED_AGENT_RUNTIME_METADATA, structuredAgentRuntimeMetadata, TUI_AGENT_AUTO_PICK_ORDER, tuiAgentDisplayName, whoElse, wordsByPhone, BY_ORCA, IN_THEIR_WORDS, WITH_FILES, WITH_OTHERS,
  type HostNeeds, type Model, type SendBody
} from '@daoris/refs/orca'
import { createHash } from 'node:crypto'
import { keepsAccounts, type placeAccounts } from './accounts.ts'
import type { Companions } from './companions.ts'
import { companionIn, conversations, type Orca } from './orca.ts'
import type { Projects } from './projects.ts'
import type { Settings } from './settings.ts'
import type { openTools } from './tools.ts'

export function agentNamed(agent: string): void {
  if (!structuredAgentRuntimeMetadata(agent)) throw new Error(`no agent is called ${agent}`)
}
/** Whether the sign-in this computer has can be used at all. */
export function onComputer(agent: string): void {
  agentNamed(agent)
  if (keepsAccounts(agent)) throw new Error(`${agent} cannot use the sign-in this computer has: Orca would keep Daoris's conversations in the person's own folder then. Sign in with accounts.add instead, to the same subscription if it is to be that one`)
}

/** What an agent alone is told as it begins. A companion is told so among all else. */
const told = (...parts: string[]) => ({ text: parts.join('\n\n'), instructionsKey: createHash('sha256').update(parts.join()).digest('hex').slice(0, 16), given() {} })
/** Those from a phone without all that Orca tells of them. */
const wordsOf = (message: SendBody) => wordsByPhone(message)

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
  /** What a companion is told with the person's words, and with those of others who can write to them, in that conversation and in the context they are in there. `app` is
   *  the application where the person wrote them to the companion alone, and not in the window. */
  brings(bot: Parameters<Companions['brings']>[0], words: string, at: Parameters<Companions['brings']>[2] & { app: string | undefined }): Promise<(string | undefined)[]>
}
/** Has Orca start and tell every agent as it is to be here. Before Orca is started. */
export function prepareAgents({ orca, projects, tools, hasGit, programs, startedWith, begins, brings }: Ahead): void {
  /** What came to a companion with the last words in each conversation. Orca asks for it twice where an agent is started for them, and it is told once. */
  const brought = new Map<string, { message: SendBody; context: string; parts: ReturnType<typeof brings> }>()
  setHostNeeds((theirs) => {
    // What an agent was told holds for as long as this is the same.
    const contextOf = (sessionId: string) => `${agentSessionInstructionsContext(conversations().deps.store.getRecord(sessionId)!)} ${theirs.turnContext.compactionGeneration?.(sessionId) ?? 0}`
    const ahead = (which: 'plan' | 'launchUpdate'): HostNeeds['turnContext']['plan'] => async (sessionId, message, held, ...about) => {
      const recordOf = () => conversations().deps.store.getRecord(sessionId)!
      // It is asked before anything is waited for, as Orca asks it: a maker can make a summary while the words are on their way, and what comes with them is in
      // the context before that then.
      const context = contextOf(sessionId)
      const plan = await theirs.turnContext[which](sessionId, message, held, ...about), { provider, options, location, createdAt } = recordOf()
      begins(sessionId, provider, options?.effort ?? null)
      // Where there is no git, nobody but the person writes over a file. Whoever was sent off by another agent does the work themselves.
      const goes = plan || held !== null || companionIn(orca(), sessionId) ? plan : told(...(message.from ? [] : [BY_ORCA, WITH_OTHERS]), ...(hasGit(location.workspaceId) ? [] : [WITH_FILES]), IN_THEIR_WORDS)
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
      ...(theirs.launchTools && { launchTools: Object.fromEntries(Object.entries(theirs.launchTools).map(([name, ask]) => [name, (sessionId: string) => inTalk(sessionId, () => ask(sessionId))])) as HostNeeds['launchTools'] }),
      turnContext: {
        ...theirs.turnContext,
        plan: ahead('plan'),
        launchUpdate: ahead('launchUpdate'),
        async mentions(sessionId, message) {
          const bot = companionIn(orca(), sessionId), context = contextOf(sessionId), last = brought.get(sessionId), { asker } = message, app = asker && isThePersons({ asker }) && asker.place.kind === 'direct_message' ? asker.source : undefined
          if (bot && !(last?.message === message && last.context === context)) brought.set(sessionId, { message, context, parts: brings(bot, wordsOf(message), { sessionId, context, isTheirs: isSaidHere(message) || app !== undefined, asker: whoElse(message), app }) })
          return [await theirs.turnContext.mentions?.(sessionId, message), ...(bot ? await brought.get(sessionId)!.parts : [])].filter(Boolean).join('\n\n') || null
        }
      }
    }
  })
}

type Placed = { places: ReturnType<typeof placeAccounts>; settings: { readonly now: Settings } }
/** One line that installs a maker's program, that signs the person in to it, or that brings it up to date, as it is written in a command line, and what goes
 *  into its environment, with the proxy the person set. Claude and Codex are signed in to in the window. */
export async function commandFor(orca: Orca, { places, settings }: Placed, { agent, what }: { agent: string; what: 'install' | 'signIn' | 'update' }): Promise<{ line: string; env: Record<string, string> } | undefined> {
  agentNamed(agent)
  const through = buildLaunchProxyEnv(orca.store.getSettings(), undefined)
  if (what === 'install') return lineOf(agentSessionInstallCommand(agent, process.platform), through)
  if (what === 'update') {
    const { updates } = await orca.call('agentCliUpdate.check', { agents: [agent] }), one = (updates as { command: string; message?: string }[])[0]
    return one && !one.message && !/^https?:/.test(one.command) ? lineOf(one.command, through) : undefined
  }
  if (keepsAccounts(agent)) return undefined
  const commandOverride = settings.now.commands[agent], isWindows = process.platform === 'win32'
  // Antigravity has no sign-in but the one that its program has on this computer.
  return lineOf(agentSessionSignInCommand(agent, { remote: false, shell: isWindows ? 'cmd' : 'posix', platform: process.platform, ...(agent === 'antigravity' && { account: 'system' }), ...(commandOverride && { commandOverride }) }), { ...through, ...agentSessionSignInEnv(agent), ...places.signInPlace(agent) })
}
const lineOf = (line: string | null, env: Record<string, string> = {}) => (line ? { line, env } : undefined)

/** How early Orca takes an agent where nobody has chosen one. */
const turnOf = (agent: string) => { const at = TUI_AGENT_AUTO_PICK_ORDER.indexOf(agent); return at < 0 ? Infinity : at }

/** Every maker whose agent can be used here, the one first that Orca would take by itself. `permissions` is empty for one that never asks before it acts, and `pictures` says whether it can be
 *  shown any. `signIn` is there where that is done in a command line: with what its program is to be told then, and whether it is apart from the one that
 *  the person has there. */
export const makers = async (orca: Orca, placed: Placed) =>
  Promise.all(STRUCTURED_AGENT_RUNTIME_METADATA.toSorted((one, other) => (turnOf(one.definition.agent) - turnOf(other.definition.agent)) || 0).map(async ({ definition: { agent } }) => ({
    agent, name: tuiAgentDisplayName(agent) ?? agent, permissions: agentChatPermissionModes(agent)?.modes ?? [], accounts: keepsAccounts(agent), pictures: conversations().deps.agents.capabilities(agent)?.imagePrompts ?? false,
    install: (await commandFor(orca, placed, { agent, what: 'install' }))?.line, program: placed.settings.now.commands[agent], args: placed.settings.now.args[agent], env: placed.settings.now.env[agent],
    signIn: keepsAccounts(agent) ? undefined : { line: (await commandFor(orca, placed, { agent, what: 'signIn' }))?.line, then: agentSessionSetupFor(agent)?.slashCommand, isApart: placed.places.isApart(agent), usesComputer: placed.settings.now.computerSignIn.includes(agent) }
  })))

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
