// What a plugin is, and how one is opened and closed. A plugin and Daoris know nothing of each other but what is here: it says what it is, asks the backend by
// name, shows how it stands, and hears what happens. All that goes either way is plain data, so that one can run in a process of its own some day, and be somebody
// else's. The window draws what it shows without knowing which plugin that is.
//
// Nothing here knows Orca, nor any plugin. Those that come with Daoris are in ./here.ts.
import { read, type Said } from './said.ts'
export { apart, both, read, type Said } from './said.ts'

/** What a plugin says of itself before anything of it runs. */
export type Manifest = {
  id: string
  name: Said
  /** What it is good for. */
  does: Said
  /** What the person has to have for it, or to do once. */
  wants: Said
  /** One of the library's, by its name there. */
  icon: string
  /** What sleeps in the backend until it is open, by the names it has there. It sleeps again as soon as no open plugin wants it, and what it kept goes. */
  wakes?: readonly string[]
  /** All that it asks the backend. A name that ends in `*` is all that begin so. */
  asks?: readonly string[]
  /** What it hears of all that is said here, by the kinds the kernel has for it. */
  hears?: readonly string[]
  /** The applications in which a companion can be spoken to through it, by the name that words from there are marked with. */
  chats?: readonly string[]
  /** What the window has a place for beside a conversation, and has it there as long as this is open: `pages`, those of the web that somebody there has open. */
  shows?: readonly 'pages'[]
  /** What a companion is told while it is open: everybody, or with `chats` those who can be spoken to through it. */
  tells?: string
}

/** Something that can be pressed. `does` is told to the plugin, `opens` is a page for the person's browser, and `goes` a place in the window. */
export type Press = {
  label: Said
  does?: string
  /** On what, where there are several. */
  on?: string
  opens?: string
  goes?: 'proxy' | 'companions'
  icon?: string
  /** The icon alone, with the label for whoever asks what it is. */
  small?: boolean
  /** What the person came for. It takes along what they wrote, and cannot be pressed before all of that is there. */
  main?: boolean
  /** Not now. */
  off?: boolean
  /** Asked first. */
  sure?: { title: Said; text: Said; label: Said; grave?: boolean }
}

/** One piece of what is shown, top to bottom. */
export type Part =
  | { is: 'text'; text: Said; tone?: 'quiet' | 'warning' | 'danger' }
  /** To be sent or put in somewhere, letter by letter as it is. */
  | { is: 'copy'; text: string; shown?: Said }
  | { is: 'field'; id: string; label: Said; hint?: string; value?: string; secret?: boolean; fixed?: boolean }
  /** Told as `chose`, with which one under its `id`, as soon as another is chosen. */
  | { is: 'choice'; id: string; label: Said; value: string; options: readonly { value: string; label: Said }[] }
  /** To be scanned with a phone. */
  | { is: 'code'; url: string; label: Said }
  | { is: 'waits'; text: Said }
  | { is: 'steps'; steps: readonly (readonly Part[])[] }
  | { is: 'press'; press: Press }
  /** That it only works while Daoris runs. The window puts its own switch for that beside it. */
  | { is: 'runs'; text: Said }

/** One thing it has set up, or could. */
export type Row = {
  id: string
  name: Said
  /** Whose it is. It is shown in their settings as well. */
  companion?: string
  detail?: Said
  /** What the person can do about it. */
  help?: Said
  isWrong?: boolean
  presses?: readonly Press[]
  /** What belongs to it. */
  below?: { title: Said; note?: Said; rows: readonly Row[]; presses?: readonly Press[] }
}

/** What it takes the person through, one step at a time. The person can leave it at any, which is told as `leave`. */
export type Sheet = { /** Another one is another step, and what was written is let go of. */ id: string; companion?: string; title: Said; parts: readonly Part[]; presses: readonly Press[] }

/** How a plugin stands just now. */
export type Standing = {
  /** In a few words, beside its name. */
  short?: Said
  rows: readonly Row[]
  below?: readonly Part[]
  sheet?: Sheet | undefined
  /** What does not work until the person does something about it. */
  broken?: readonly Said[]
  /** The companions that reach the person through it, wherever they are. */
  reaches?: readonly string[]
  /** What somebody is at through it just now, to be seen in the conversation it comes out of. */
  at?: readonly { session: string; text: Said }[]
  /** What goes when it is closed, where that is worth asking about. */
  ends?: Said
}

/** Something that was said here, as the kernel has it. `reached` is the application in which another plugin has brought it to the person already. */
export type Heard = { kind: string; id?: string | undefined; place: string; from: string; to: readonly string[]; text: string; reached?: string | undefined }

/** What happens, one at a time as it does. */
export type Event =
  /** The person opened it just now. After a start of Daoris it is only there again. */
  | { is: 'opened' }
  | { is: 'pressed'; does: string; on?: string | undefined; with: Readonly<Record<string, string>> }
  /** Answered with the application in which it was brought to the person, by a plugin that does that. */
  | { is: 'said'; said: Heard }
  /** Something about the companions is another now, or about what it woke. */
  | { is: 'changed' }
  /** Somebody is at something of the person's with what it woke: at what, as the person calls it, and out of which conversation. */
  | { is: 'used'; on: string; session: string | undefined }
  /** The person closes it: all that it has set up is to go, with what is still on its way there. Where that fails it stays open. Nothing is pressed meanwhile. */
  | { is: 'closed' }
  /** It is about to end, and nothing it does is heard any more. */
  | { is: 'ends' }

/** All that a plugin has of Daoris. */
export type Host = {
  /** Asks the backend something, of what it said that it asks. */
  ask<T = unknown>(method: string, params?: object): Promise<T>
  show(standing: Standing): void
}
export type Hears = (event: Event) => Promise<string | void> | string | void
export type Plugin = { manifest: Manifest; start(host: Host): Promise<Hears> | Hears }

type Needs = {
  plugins: readonly Plugin[]
  /** Those the person has open, and how that is kept. */
  opened: readonly string[]
  keep(opened: readonly string[]): void
  ask(method: string, params?: object): Promise<any>
  /** Has something in the backend run, or sleep. What it kept goes with `forget`, once it sleeps. `why` is what an agent is told that reaches for it then. */
  wake(name: string, on: boolean, why?: string): void
  forget(name: string): Promise<void>
  /** Something is to be seen of one that was not there before. */
  changed(): void
  failed(error: unknown): void
}
type One = Plugin & {
  isOpen: boolean
  isClosing?: boolean
  hears?: Hears | undefined
  standing?: Standing | undefined
  error?: string | undefined
  /** Why something of what it kept is still there though it is closed. */
  left?: string | undefined
  leave?: (() => void) | undefined
  line: Promise<unknown>
}

const isIn = (names: readonly string[], name: string) => names.some((one) => (one.endsWith('*') ? name.startsWith(one.slice(0, -1)) : one === name))
/** Told while it is closed. Whoever used it before in the same conversation would think that something is broken, and tell the person so. */
const whileClosed = ({ name }: Manifest) => `Nothing is broken on this computer. The plugin for this is closed in Daoris: “${read(name, 'zh-CN')}”, or “${read(name, 'en')}” where the window is in English. Only the person can open it, under 设置 → 插件 (Settings → Plugins), and then it works at once, in this conversation as well. Do not try again before that. If it is what they need, tell them so in their words, and where you get there another way, say that you did.`
const why = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** None of them runs before `start`. One that fails is told of where the person sees to it, and holds up nobody. */
export function openPlugins({ plugins, opened, keep, ask, wake, forget, changed, failed }: Needs) {
  const all = new Map(plugins.map((plugin): [string, One] => [plugin.manifest.id, { ...plugin, isOpen: opened.includes(plugin.manifest.id), line: Promise.resolve() }]))
  const open = () => [...all.values()].filter(({ isOpen }) => isOpen)
  const named = (id: string): One => {
    const one = all.get(id)
    if (!one) throw new Error(`there is no plugin called ${id}`)
    return one
  }
  /** Opening and closing one is done in the order it was asked for. */
  const inLine = <T>(one: One, act: () => Promise<T>): Promise<T> => {
    const done = one.line.then(act)
    one.line = done.catch(() => {})
    return done
  }
  /** What is kept is said first. Where that fails nothing is another yet, and what is shown is so. */
  function turn(one: One, isOpen: boolean): void {
    keep([...all.values()].filter((other) => (other === one ? isOpen : other.isOpen)).map(({ manifest }) => manifest.id))
    one.isOpen = isOpen
  }

  async function begin(one: One): Promise<void> {
    const { id, asks = [], wakes = [] } = one.manifest
    let isOver = false
    one.leave = () => { isOver = true }
    one.error = one.standing = undefined
    try {
      for (const name of wakes) wake(name, true)
      one.hears = await one.start({
        async ask(method, params) {
          if (isOver) throw new Error(`${id} is closed`)
          if (!isIn(asks, method)) throw new Error(`${id} does not say that it asks ${method}`)
          return ask(method, params)
        },
        show(standing) {
          if (isOver) return
          one.standing = standing
          changed()
        }
      })
    } catch (error) {
      // It can be tried again, and what is left of this time has no say then.
      isOver = true
      failed(error)
      one.error = why(error)
    }
    changed()
  }
  function end(one: One): void {
    try {
      // It may have nothing to wait for any more, and nobody waits for it.
      void Promise.resolve(one.hears?.({ is: 'ends' })).catch(failed)
    } catch (error) {
      failed(error)
    }
    one.leave?.()
    one.hears = one.standing = one.error = one.leave = undefined
  }
  /** Has what a closed one had woken sleep, and all that this kept go. Where that fails it is said for as long as it is so, and can be tried again. */
  async function clear(one: One): Promise<void> {
    one.left = undefined
    try {
      for (const name of one.manifest.wakes ?? []) {
        if (open().some(({ manifest }) => manifest.wakes?.includes(name))) continue
        wake(name, false, whileClosed(one.manifest))
        await forget(name)
      }
    } catch (error) {
      one.left = why(error)
      throw error
    } finally {
      changed()
    }
  }
  const hear = (one: One, event: Event) => void Promise.resolve().then(() => one.hears?.(event)).catch(failed)

  return {
    /** Has those that the person has open begin, and takes away what one that is closed could not be rid of last time. It does not wait for them. */
    start: (): void => { for (const one of all.values()) void inLine(one, () => (one.isOpen ? begin(one) : clear(one))).catch(failed) },
    /** All there are, each as it says it is, and those that are open as they stand. */
    list: () =>
      [...all.values()].map(({ manifest: { id, name, does, wants, icon, chats = [], shows = [] }, isOpen, isClosing = false, error, left, standing }) => ({ id, name, does, wants, icon, chats, shows, isOpen, isClosing, error, left, ...(isOpen ? (standing ?? { rows: [] }) : { rows: [] }) as Standing })),
    async open({ plugin }: { plugin: string }): Promise<void> {
      const one = named(plugin)
      await inLine(one, async () => {
        if (one.isOpen && one.error === undefined) return
        // It would go on with what is left there from before.
        if (one.left !== undefined) await clear(one)
        if (!one.isOpen) turn(one, true)
        await begin(one)
        hear(one, { is: 'opened' })
      })
    },
    /** Nothing of it is left once this is done. Where it could not take back what it had set up it stays open, and where something of what it kept is still there
     *  that is said and this can be asked again. */
    async close({ plugin }: { plugin: string }): Promise<void> {
      const one = named(plugin)
      await inLine(one, async () => {
        if (one.isOpen) {
          one.isClosing = true
          changed()
          try {
            await one.hears?.({ is: 'closed' })
            turn(one, false)
          } finally {
            one.isClosing = false
            changed()
          }
          end(one)
        } else if (one.left === undefined) return
        await clear(one)
      })
    },
    /** The person pressed something of it. What goes wrong with that is theirs to read. */
    async press({ plugin, does, on, with: written = {} }: { plugin: string; does: string; on?: string | undefined; with?: Readonly<Record<string, string>> }): Promise<void> {
      const { isClosing, hears } = named(plugin)
      if (!isClosing) await hears?.({ is: 'pressed', does, on, with: written })
    },
    /** Something happened that any of them may want to know. */
    changed: (): void => { for (const one of open()) hear(one, { is: 'changed' }) },
    /** Somebody is at something with what sleeps under that name otherwise. */
    used: ({ name, on, session }: { name: string; on: string; session: string | undefined }): void => { for (const one of open()) if (one.manifest.wakes?.includes(name)) hear(one, { is: 'used', on, session }) },
    /** Tells it to those that want to hear of such, one after the other. Gives back in which application one of them brought it to the person, if one did, and throws
     *  where none did because it failed. */
    async said(said: Heard): Promise<string | undefined> {
      let reached: string | undefined
      const errors: unknown[] = []
      for (const one of open()) {
        if (!one.manifest.hears?.includes(said.kind)) continue
        try {
          const its = await one.hears?.({ is: 'said', said: { ...said, reached } })
          reached ??= its || undefined
        } catch (error) {
          errors.push(error)
        }
      }
      errors.forEach(failed)
      if (reached === undefined && errors.length) throw errors[0]
      return reached
    },
    /** What companions are told by those that are open, and in which applications they have to be for that, where it is not for everybody. */
    tells: () => open().flatMap(({ manifest: { tells, chats } }) => (tells ? [{ text: tells, chats }] : [])),
    stop: (): void => { for (const one of open()) end(one) }
  }
}
export type Plugins = ReturnType<typeof openPlugins>
export type Listed = ReturnType<Plugins['list']>[number]
