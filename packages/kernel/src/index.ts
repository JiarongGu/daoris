// One thing is decided here: who does something, and when. Everything that is said comes by once, a person's words and an agent's alike, with whom
// it would go to if nobody thought about it. What comes back is whom it goes to. Whoever listens hears it too, named or not.
//
// It knows nothing of Orca, nor of any agent. How it is asked, and where, is in packages/refs/src/arranging.ts.

/** Somebody who could take it. */
export type Who = {
  id: string
  name: string
  /** Whose agent they run on. */
  maker?: string | undefined
  /** At work on something just now. */
  busy: boolean
}

/** Something that is said. */
export type Said = {
  /** `post`: words in a room. `answer`: what a member of it said in the end. `mail`: one agent's words to another. `work`: something that a helper
   *  is started for. `words`: the person's, to somebody alone. */
  kind: 'post' | 'answer' | 'mail' | 'work' | 'words'
  /** The room, or the conversation. */
  place: string
  /** `person`, or whoever says it. */
  from: string
  text: string
  /** It names whom it is for. */
  named: boolean
  /** Who could take it. Empty where that is settled, and then the answer changes nothing. */
  among: readonly Who[]
  /** Who is there, by their ids, and has it anyhow. */
  there?: readonly string[] | undefined
}

/** A turn that somebody is about to begin. */
export type Turn = { session: string; from: string }

/** How things are arranged. Each part may be left out, and is as it would be without it then. */
export type Arrangement = {
  /** Whom it goes to, by their ids. `usual` is whom it would go to. */
  who?(said: Said, usual: readonly string[]): readonly string[]
  /** Settles once that turn may begin. */
  when?(turn: Turn, signal: AbortSignal): Promise<void> | void
}

/** Who wants to hear, and of what. Left out, it is all. */
export type Listening = { place?: string; from?: string; kinds?: readonly Said['kind'][] }
/** `to` is whom it went to. */
export type Heard = Said & { to: readonly string[]; at: number }

export type Kernel = ReturnType<typeof openKernel>

/** `failed` is told of an arrangement or a listener that threw. Neither keeps anybody from being heard. */
export function openKernel(failed: (error: unknown) => void = console.error) {
  let arrangement: Arrangement = {}
  const listeners = new Map<(heard: Heard) => void, Listening>()
  const closing = new AbortController()
  /** What was changed while something waited to begin lets it go. */
  let changed = new AbortController()

  function choose(said: Said, usual: readonly string[]): readonly string[] {
    if (!said.among.length || !arrangement.who) return usual
    try {
      const could = new Set(said.among.map(({ id }) => id)), to = [...new Set(arrangement.who(said, usual))]
      const unknown = to.filter((id) => !could.has(id))
      if (unknown.length) throw new Error(`nobody there is called ${unknown.join(', ')}`)
      return to
    } catch (error) {
      failed(error)
      return usual
    }
  }

  function tell(said: Said, to: readonly string[]): void {
    const heard = { ...said, to, at: Date.now() }
    for (const [hear, { place = said.place, from = said.from, kinds = [said.kind] }] of listeners) {
      if (place !== said.place || from !== said.from || !kinds.includes(said.kind)) continue
      try {
        hear(heard)
      } catch (error) {
        failed(error)
      }
    }
  }

  return {
    /** Has things arranged this way from now on. */
    arrange(next: Arrangement): void {
      arrangement = next
      changed.abort()
      changed = new AbortController()
    },
    /** Something is said. Asked once for each, and answers whom it goes to. */
    pass(said: Said, usual: readonly string[]): readonly string[] {
      const to = choose(said, usual)
      tell(said, to)
      return to
    },
    /** Both of that by themselves: whom it is to go to, and later, once it was said, that it went to these. */
    choose,
    tell,
    /** Settles once a turn may begin. */
    async begin(turn: Turn): Promise<void> {
      const signal = AbortSignal.any([changed.signal, closing.signal])
      const over = new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }))
      try {
        await Promise.race([arrangement.when?.(turn, signal), over])
      } catch (error) {
        failed(error)
      }
    },
    /** Hears what is said there, whether named or not. Gives back how to hear no more. */
    listen(hear: (heard: Heard) => void, what: Listening = {}): () => void {
      listeners.set(hear, what)
      return () => void listeners.delete(hear)
    },
    /** Nothing waits any longer. */
    close: () => closing.abort()
  }
}

/** The arrangements there are to choose from, by name. Only what names nobody is arranged: whoever is named does it. */
export const ARRANGEMENTS = {
  /** As Orca has it. */
  usual: (): Arrangement => ({}),
  /** One who is at nothing just now, if whoever it would go to is busy. What goes to nobody goes to nobody. */
  free: (): Arrangement => ({
    who(said, usual) {
      const isBusy = (id: string) => said.among.find((one) => one.id === id)?.busy
      if (said.named || !usual.length || !usual.every(isBusy)) return usual
      const [free] = said.among.filter(({ busy }) => !busy)
      return free ? [free.id] : usual
    }
  }),
  /** One after the other, each time somebody else of the room. */
  turns: (): Arrangement => {
    const last = new Map<string, string>()
    return {
      who(said, usual) {
        if (said.kind !== 'post' || said.named) return usual
        const at = said.among.findIndex(({ id }) => id === last.get(said.place)), next = said.among[(at + 1) % said.among.length]!
        last.set(said.place, next.id)
        return [next.id]
      }
    }
  }
} satisfies Record<string, () => Arrangement>
export type ArrangementName = keyof typeof ARRANGEMENTS
