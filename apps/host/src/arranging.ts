// The kernel in Orca's place: who does something and when is asked of it wherever Orca would say, and whoever listens hears what is said there.
// Everything else here is only who there is to choose from, and which arrangement the person wants.
import { ARRANGEMENTS, openKernel, type ArrangementName, type Heard, type Kernel, type Who } from '@daoris/kernel'
import { setArranging, setHelpers, tuiAgentDisplayName } from '@daoris/refs/orca'
import { companionIn, conversation, roomOf, workspaceOf, type Orca } from './orca.ts'
import type { openSettings } from './settings.ts'

/** So much of what a companion overheard is told with the next words to them, the newest. */
const OVERHEARD = { lines: 40, characters: 600 }

/** Before Orca is started. What was written on a phone meanwhile comes in the moment it is up, and waits until all that a turn asks for is there. */
const there = Promise.withResolvers<Kernel>()
export const holdTurns = (): void => setArranging({ choose: (_, usual) => usual, tell() {}, begin: async (turn) => (await there.promise).begin(turn) })

/** `makers` are those whose agents can be used, for a helper that nobody chose one for. */
export function openArranging({ orca, settings, makers }: { orca: Orca; settings: ReturnType<typeof openSettings>; makers(): readonly string[] }) {
  const kernel = openKernel((error) => console.error('something in the arrangement went wrong, and it went as usual', error))
  const bots = () => orca.runtime.parts.bots.bots.list()

  /** The workspaces of whoever is at work, by the conversation it is in. */
  const working = new Map<string, string>()
  const leave = orca.follow('agentSession.subscribeStatus', null, (event) => {
    if (event.type === 'removed') for (const id of event.sessionIds) working.delete(id)
    for (const { sessionId, status, workspaceId } of event.type === 'snapshot' ? event.sessions : event.type === 'status' ? [event.session] : []) {
      if (status === 'working') working.set(sessionId, workspaceId)
      else working.delete(sessionId)
    }
  })
  function who(id: string): Who {
    const bot = bots().find((one) => one.id === id)
    return bot ? { id, name: bot.name, maker: bot.agent, busy: [...working.values()].includes(workspaceOf(bot)) } : { id, name: tuiAgentDisplayName(id) ?? id, maker: id, busy: false }
  }
  setHelpers(makers)
  /** Whose conversation that is, where it is a companion's. Anybody else goes by the conversation they are in. */
  const inIt = (session: string): string => companionIn(orca, session)?.id ?? session
  setArranging({
    choose: (said, usual) => kernel.choose({ ...said, among: said.among.map(who) }, usual),
    tell(said, to) {
      if (said.kind === 'words') return kernel.tell({ ...said, among: [] }, to.map(inIt))
      if (said.kind !== 'mail') return kernel.tell({ ...said, from: inIt(said.from), among: [] }, to)
      const [place = said.place] = to
      // Two members of a room can ask one another by mail. That is said there as well.
      kernel.tell({ ...said, place: roomOf(orca, said.from) ?? roomOf(orca, place) ?? place, from: inIt(said.from), among: [] }, to.map(inIt))
    },
    begin: (turn) => kernel.begin(turn)
  })
  const arrange = (name: ArrangementName) => kernel.arrange(ARRANGEMENTS[name]())
  arrange(settings.now.arrangement)

  /** What each has overheard and not been told of yet, by companion. */
  const overheard = new Map<string, Heard[]>()
  kernel.listen((heard) => {
    for (const [id, places] of Object.entries(settings.now.listens)) {
      // Whoever it is for or who is there has it already, and nobody is told of their own words.
      if (heard.from === id || heard.to.includes(id) || heard.there?.includes(id) || !(places === 'all' || places.includes(heard.place))) continue
      overheard.set(id, [...(overheard.get(id) ?? []), heard].slice(-OVERHEARD.lines))
    }
  })
  function nameOf(id: string): string {
    if (id === 'person') return 'The person'
    // Somebody else, on their phone.
    if (id.startsWith('somebody/')) return id.slice('somebody/'.length)
    const provider = conversation(id)?.provider
    return bots().find((one) => one.id === id)?.name ?? tuiAgentDisplayName(provider ?? id) ?? 'a helper'
  }

  return {
    kernel,
    /** All is there, and whoever was held may begin. */
    ready: () => there.resolve(kernel),
    now: () => settings.now.arrangement,
    choose(name: ArrangementName): void {
      if (!Object.hasOwn(ARRANGEMENTS, name)) throw new Error(`no arrangement is called ${name}`)
      arrange(name)
      settings.change({ arrangement: name })
    },
    /** The person said this to somebody alone, in that conversation. */
    said: (session: string, text: string): void => kernel.tell({ kind: 'words', place: session, from: 'person', text, named: true, among: [] }, [inIt(session)]),
    /** Has a companion hear what is said where they are not: in these rooms or conversations, or everywhere. */
    listen({ companion, to }: { companion: string; to: 'all' | string[] }): void {
      const { [companion]: _, ...others } = settings.now.listens
      settings.change({ listens: to === 'all' || to.length ? { ...others, [companion]: to } : others })
    },
    /** What somebody overheard since they were last told, in words. It is told once. */
    takeOverheard(companion: string): string | undefined {
      const lines = overheard.get(companion)
      overheard.delete(companion)
      return lines && `You listen in on others. This was said there since, and none of it to you, so nobody waits for you to answer it:\n${lines.map(({ from, to, text }) => `${nameOf(from)}${to.length ? ` to ${to.map(nameOf).join(', ')}` : ''}: ${text.slice(0, OVERHEARD.characters)}`).join('\n')}`
    },
    close(): void {
      leave()
      kernel.close()
    }
  }
}
export type Arranged = ReturnType<typeof openArranging>
