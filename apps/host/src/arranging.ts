// The kernel in Orca's place: who does something and when is asked of it wherever Orca would say, and whoever listens hears what is said there.
// Everything else here is only who there is to choose from, and which arrangement the person wants.
import { ARRANGEMENTS, openKernel, type ArrangementName, type Heard, type Who } from '@daoris/kernel'
import { setArranging, setHelpers, tuiAgentDisplayName, type Bot } from '@daoris/refs/orca'
import type { Orca } from './orca.ts'
import type { openSettings } from './settings.ts'

/** So much of what a companion overheard is told with the next words to them, the newest. */
const OVERHEARD = { lines: 40, characters: 600 }

export const workspaceOf = ({ folderWorkspaceId }: Pick<Bot, 'folderWorkspaceId'>) => `folder:${folderWorkspaceId}`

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
  setArranging({ pass: (said, usual) => kernel.pass({ ...said, among: said.among.map(who) }, usual), begin: (turn) => kernel.begin(turn) })
  const arrange = (name: ArrangementName) => kernel.arrange(ARRANGEMENTS[name]())
  arrange(settings.now.arrangement)

  /** What each has overheard and not been told of yet, by companion. */
  const overheard = new Map<string, Heard[]>()
  kernel.listen((heard) => {
    for (const [id, places] of Object.entries(settings.now.listens)) {
      // Whoever is there is told of it by Orca, and nobody of their own words.
      if (heard.from === id || heard.to.includes(id) || heard.among.some((one) => one.id === id) || !(places === 'all' || places.includes(heard.place))) continue
      overheard.set(id, [...(overheard.get(id) ?? []), heard].slice(-OVERHEARD.lines))
    }
  })
  const nameOf = (id: string) => (id === 'person' ? 'The person' : (bots().find((one) => one.id === id || id.includes(one.id))?.name ?? id))

  return {
    kernel,
    now: () => settings.now.arrangement,
    choose(name: ArrangementName): void {
      if (!Object.hasOwn(ARRANGEMENTS, name)) throw new Error(`no arrangement is called ${name}`)
      arrange(name)
      settings.change({ arrangement: name })
    },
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
