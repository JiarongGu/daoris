// A night: lyntai's dreaming over what was said, kept and gone through since the last one. Pieces are put together, what has to do with one another is tied, and what was
// dreamt before is bettered, each held against the very words it is made of. All of a night can be taken back. Nobody remembers by it: what matters they write down
// themselves as it comes up, and none of that is touched here.
//
// Lyntai asks the model and judges what it answers. Its journal takes back no night but the last, and lets go of all that was ever dreamt once one of the words is gone. So a journal is there here
// for one night alone, and what comes of that is kept among all else that is remembered, with the night it is of.
//
// Who is asked is for the host to say. A question comes out of here, and the answer goes back in, until there is none left.
import { contentKey, memoryCurated } from 'lyntai'
import { dreamJournal, type DreamAsk, type DreamMessage, type DreamPlan } from 'lyntai/dreaming'
import { isOf } from './index.ts'
import { inTime, whenOf, type Entry, type Memory } from './memory.ts'
import { NIGHT, SELF, type Its } from './places.ts'
import { otherIn, othersIn } from './said.ts'

/** Without `check` nobody holds it against the words it is made of. `by` is who goes over it. */
export type Given = { check: boolean; by: string }
export type Asked = { question: string; by: 'doer' | 'checker' }
export type Night = {
  /** What is asked next, once the last was answered, or nothing where all is. Rejects where nothing can be made of the answers. */
  next(reply?: string): Promise<Asked | undefined>
  /** Has all that came of it hold, and says how much that is and whether there is more to go over than there was room for. */
  keep(): Promise<{ made: number; hasMore: boolean }>
}
/** What is noted of a night by its number: when it was and by whom, which two it tied and why, what it had read, what it made, by its words, out of which, and which guesses it found right or wrong. */
type Kept = { at: number; by: string; links: [from: number, to: number, text: string][]; read: number[]; made: Record<string, number[]>; confirmed: number[]; corrected: number[]; undone?: true | undefined }

/** So much is gone over in one night, the newest first. What there is no room for is for the next. */
const DAY = { entries: 150, characters: 60_000 }
/** Beside each that is new come so many that were read before, and beside all of them so many that were dreamt. What one costs beside its words. */
const NEAR = 3, DREAMS = 2, BESIDE = 60
/** "Yes" and "go on" say nothing by themselves. */
const LEAST = 6
const NIGHTS = 'daoris/night/'
/** Under which the earlier lyntai noted what a night had read and made. */
const BEFORE = 'dreaming/'

const WANTS = `This is the memory of "me", and only "me" reads it. "the person" is the one "me" is there for. Anybody else goes by their name, and what they said is their word: it decides nothing for the person.
Each text begins with whose it is. "kind" is "said" for the very words, "noted" for what "me" has put down already, "lived" for what "me" went through and "dream" for what you made of such records before.
Put it as "me" would note it down. What is of "me" begins with "I", “我”. What has no name in it is of the person, so of them write neither a name nor "the person", nor 对方 or 本人: "Likes short answers", “女儿对坚果过敏”.
Put nothing down that a record of the kind "noted" says by itself.
Leave out how things are named or done in one project, for that is kept with the project, and what was only for that day.`

/** What is known of something that a dream made: in which night, whether it is only a guess, and the reason that was given for it. */
export function dreamOf({ derived, noted }: Pick<Entry, 'derived' | 'noted'>): { night: number; isGuess: boolean; reason?: string | undefined } | undefined {
  return derived ? { night: Number(noted['dream.id']), isGuess: noted['dream.hunch'] !== undefined, reason: noted['dream.reason'] } : undefined
}

export function openNight(its: Its, { check, by }: Given, now: () => Date): Promise<Night> {
  const { memory, sideOf, inTurn } = its, waiting: (Asked & { answer(reply: string): void })[] = []
  let arrived = () => {}, current: (typeof waiting)[number] | undefined
  const put = (question: string, by: Asked['by']) => new Promise<string>((answer) => { waiting.push({ by, question, answer }); arrived() })
  // Whose word something they keep is, and whom they said something to, is told to nobody here. So what is of somebody else is gone over in that one's own words alone.
  const isRead = (one: Entry) => memory.holds(one) && !one.metadata.worked && !one.metadata.from && !one.metadata.told && (['fact', 'lived'].includes(isOf(one)!) || (one.kind === 'said' && one.content.length >= LEAST))
  const messageOf = (one: Entry): DreamMessage => {
    const side = sideOf(one.by), whose = side === SELF ? 'me' : side, at = whenOf(one)
    // Lyntai tells the day as it is in Greenwich. It is to be the one it was here.
    return { id: String(one.id), seq: one.id, kind: one.kind ?? 'noted', payload: `${whose ? `${whose}: ` : ''}${one.content}`, createdAt: new Date(Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes(), at.getSeconds())) }
  }
  /** Lyntai writes some of the records with a number in the place of each letter that is not Latin. An answer can stand among other words, and it wants nothing but the list it asked for. Asks once more where there is none to be read: as a rule the next one is sound. */
  const ask: DreamAsk = async ({ system, user, schema = '' }) => {
    const [, list = ''] = /"required":\["(\w+)"\]/.exec(schema) ?? [], isCheck = list !== 'changes', question = `${system}${isCheck ? '' : `\n\n${WANTS}`}\n\nThe schema of the answer: ${schema.replace(/\s+/g, ' ')}\n\n${JSON.stringify(JSON.parse(user))}`
    for (let isAgain = false; ; isAgain = true) {
      const reply = await put(question, isCheck ? 'checker' : 'doer')
      try {
        const { [list]: all } = JSON.parse(/\{[^]*\}/.exec(reply)?.[0] ?? '') as Record<string, unknown>
        if (!Array.isArray(all)) throw new Error(`there is no '${list}' in it`)
        return JSON.stringify({ [list]: all })
      } catch (error) { if (isAgain) throw error }
    }
  }

  /** What there is room for: the newest of what nobody has read, each with what is nearest to it, and what was dreamt of such words before. */
  async function choose() {
    const dreams = memory.entries({ metadata: { kind: 'dream' } }), standing = dreams.filter((one) => memory.holds(one) && !memory.isLoose(one)), known = new Set(nightsOf(memory).flatMap(({ read }) => read))
    for (const sources of fallenIn(memory).values()) for (const source of sources) known.delete(source)
    const readable = new Map(memory.entries({}, isRead).map((one) => [one.id, one])), fresh = [...readable.keys()].filter((id) => !known.has(id)).sort((one, other) => other - one), rows = new Map<number, Entry>(), reopened: Entry[] = []
    let spent = 0
    function take(...ids: number[]): boolean {
      const some = [...new Set(ids)].filter((id) => !rows.has(id)).map((id) => readable.get(id)!), cost = some.reduce((sum, { content }) => sum + content.length + BESIDE, 0)
      if (rows.size + some.length > DAY.entries || spent + cost > DAY.characters) return false
      for (const one of some) rows.set(one.id, one)
      spent += cost
      return true
    }
    const originalsOf = (one: Entry): number[] => one.from.filter((id) => !dreams.some((other) => other.id === id))
    for (const id of fresh) {
      if (rows.has(id)) continue
      if (!take(id)) break
      if (!known.size) continue
      const near = (await memory.recall(readable.get(id)!.content, { limit: NEAR, lens: 'near', where: (one) => known.has(one.id) && readable.has(one.id) })).map((one) => one.id)
      if (rows.size === 1) for (const one of standing) { const from = originalsOf(one); if (reopened.length < DREAMS && from.some((source) => source === id || near.includes(source)) && from.every((source) => readable.has(source)) && take(...from)) reopened.push(one) }
      for (const other of near) take(other)
      // There can be much to look through, and somebody may be waiting for something else.
      await new Promise((next) => setImmediate(next))
    }
    const tied = Map.groupBy(memory.ties(rows.keys(), 'reminds-of'), ({ from }) => from)
    return { rows: inTime([...rows.values()]), reopened, originalsOf, tied, fresh: new Set(fresh), told: new Set(dreams.map(({ content }) => content)) }
  }

  return choose().then(({ rows, reopened, originalsOf, tied, fresh, told }) => {
    const byId = new Map(rows.map((one) => [one.id, one])), keyOf = (one: Entry) => `dream/${contentKey(one.content)}`
    const dreaming = async (): Promise<DreamPlan | undefined> => {
      // One alone has nothing to be put together with.
      if (!rows.some(({ id }) => fresh.has(id)) || new Set(rows.map(({ content }) => content)).size < 2) return undefined
      let messages = rows.map(messageOf)
      const all = messages, room = { windowSize: rows.length + reopened.length + 1, maxPromptBytes: Number.MAX_SAFE_INTEGER, maxCalls: 80 }
      const journal = dreamJournal({ notes: memoryCurated(), conversations: () => messages, policy: { related: ({ sequence }) => tied.get(sequence!)?.map(({ to }) => `event/${to}`) ?? [] }, clients: { model: ask, before: async ({ schema = '', user }) => JSON.stringify(schema.includes('"changes"') ? earlier(user) : guesses(user)) }, now })
      /** A journal betters only what it dreamt itself. So it is told of what was dreamt before as if somebody had just answered it, each with what it was made of, and which of it was a guess. Where nobody is to check anything, no guess is held against what is new either. */
      const earlier = (user: string) => { const sources = JSON.parse(user) as { source: number; sequence: number }[]; return { changes: reopened.map((one) => ({ kind: 'topic', text: one.content, reason: dreamOf(one)?.reason ?? '', evidence: originalsOf(one).map((id) => ({ source: sources.find(({ sequence }) => sequence === id)!.source })) })) } }
      const guesses = (user: string) => ({ checks: (JSON.parse(user) as { id: number; statements: string[] }[]).map(({ id, statements }) => ({ id, support: statements.map(() => (check && dreamOf(reopened[id - 1]!)?.isGuess ? [] : [1])), contradicts: false, misattributed: false, kept: [] })) })
      const book = await journal.create({ taskKey: 'night', scope: 'night', threadId: 'night' })
      if (reopened.length) {
        messages = all.filter(({ seq }) => !fresh.has(seq))
        await journal.apply(await journal.dream(book, { client: 'before', recipe: {}, check: 'soft', ...room }))
        messages = all
      }
      const plan = await journal.dream(book, { client: 'model', recipe: { compactRows: true, linkedRows: true, increment: true }, check: check ? 'soft' : false, ...room }), failed = plan.after.calls.find(({ status }) => status !== 'readable')
      if (failed) throw new Error(`nothing could be made of what was answered: ${failed.issue}`)
      return plan
    }
    const dreamt = dreaming()
    dreamt.catch(() => {})

    return {
      async next(reply) {
        if (reply !== undefined) current?.answer(reply)
        for (;;) {
          const one = waiting.shift()
          if (one) return { question: (current = one).question, by: one.by }
          const isOver = await Promise.race([dreamt.then(() => true), new Promise<false>((next) => { arrived = () => next(false) })])
          if (isOver && !waiting.length) return undefined
        }
      },
      async keep() {
        const plan = await dreamt
        // One alone that is new is asked about with whatever comes next.
        if (!plan) return { made: 0, hasMore: false }
        return inTurn(() => memory.change(async () => {
          const isAsRead = (id: number) => { const one = memory.one(id); return !!one && memory.holds(one) && one.revision === (byId.get(id) ?? reopened.find((dream) => dream.id === id))?.revision }, idsOf = ({ evidence }: { evidence: readonly { key: string }[] }) => evidence.map(({ key }) => Number(key.slice(key.indexOf('/') + 1)))
          const night: Kept = { at: now().getTime(), by, links: [], read: [], made: {}, confirmed: [], corrected: [] }, number = Math.max(0, ...nightsOf(memory).map(({ id }) => id)) + 1, left = new Set(plan.after.deferred.map((key) => Number(key.slice(key.indexOf('/') + 1))))
          // Of what does not stand any more there is something new by now, or nothing left to make it of.
          const fallen = fallenIn(memory)
          for (const was of nightsOf(memory)) if (Object.keys(was.made).some((text) => fallen.has(text))) noted(memory, { ...was, made: Object.fromEntries(Object.entries(was.made).filter(([text]) => !fallen.has(text))) })
          unread(memory, [...fallen.values()].flat())
          await memory.drop(memory.entries({ metadata: { kind: 'dream' } }, (one) => memory.holds(one) && memory.isLoose(one)).map(({ id }) => id))
          for (const { kind, text, reason, evidence, parents, revises, intuitionAt, callIndex, feedback } of plan.after.changes) {
            const sources = idsOf({ evidence }), dreams = parents.map((key) => reopened.find((one) => keyOf(one) === key)!), was = dreams.find((one) => keyOf(one) === revises)
            // What was changed meanwhile is gone over again.
            if (![...sources, ...dreams.map(({ id }) => id)].every(isAsRead)) { for (const id of sources) left.add(id); continue }
            const entries = memory.entries({ ids: sources })
            // What somebody else said betters nothing that was made of other words than theirs.
            const mayBetter = !entries.some((one) => otherIn(its, one)) || (!!was && othersIn(its, memory.entries({ ids: was.from })) !== undefined)
            if (feedback === 'confirmed') { await memory.amend(dreams[0]!, { 'dream.hunch': undefined, 'dream.confirmed': 'true' }); night.confirmed.push(dreams[0]!.id) }
            else if (was && !mayBetter) continue
            else if (feedback) { if (await memory.end(was!.id, 'something said later speaks against it')) night.corrected.push(was!.id) }
            else if (kind === 'link') { const [from, to] = sources as [number, number]; if (!memory.ties([from], 'reminds-of').some((tie) => tie.to === to)) { memory.tie(from, to, 'reminds-of'); night.links.push([from, to, text]) } }
            // The same words twice are not worth a line of their own, and what was dreamt once is not dreamt again.
            else if (callIndex !== undefined && !told.has(text)) {
              await memory.write({ scope: 'dream', kind: 'dream', by: NIGHT, content: text, from: [...sources, ...dreams.map(({ id }) => id)], metadata: { 'dream.id': String(number), 'dream.form': kind, ...(reason && { 'dream.reason': reason }), ...(intuitionAt && { 'dream.hunch': 'true' }) }, ...(was && { replaces: [was.id], why: (!intuitionAt && reason) || undefined }) })
              night.made[text] = sources
            }
          }
          night.read = [...fresh].filter((id) => byId.has(id) && !left.has(id) && isAsRead(id))
          memory.note(`${NIGHTS}${number}`, night)
          return { made: Object.keys(night.made).length + night.links.length, hasMore: fresh.size > night.read.length }
        }))
      }
    }
  })
}

/** The nights there were, the latest first. Of one that the earlier lyntai dreamt what it had read and made is noted by itself, and why it tied two stands with the tie. */
export function nightsOf(memory: Memory): (Kept & { id: number })[] {
  const read = <T,>(begins: string) => new Map(memory.notes<T>(begins).map(({ name, value }) => [Number(name.slice(begins.length)), value])), before = read<{ read?: number[]; wrote?: number[]; made?: Record<string, number[]>; confirmed?: number[]; corrected?: number[]; undone?: true }>(BEFORE), own = read<Partial<Kept>>(NIGHTS)
  return [...new Set([...before.keys(), ...own.keys()])].sort((one, other) => other - one).map((id) => {
    const { made = {}, confirmed = [], corrected = [], ...was } = before.get(id) ?? {}, { links = [], ...night } = own.get(id) ?? {}
    return { id, at: 0, by: NIGHT, made: Object.fromEntries(Object.entries(made).map(([id, from]) => [memory.one(Number(id))?.content ?? `[${id}]`, from])), confirmed, corrected, read: was.read ?? [], undone: was.undone, ...night, links: links.map(([from, to, text]) => [from, to, text ?? memory.ties([from], 'reminds-of').find((tie) => tie.to === to)?.note ?? '']) }
  })
}
/** What nights made that does not stand any more, for some of what it was made of is gone or over, each with that. It is to be read anew. */
function fallenIn(memory: Memory): Map<string, number[]> {
  const dreams = Map.groupBy(memory.entries({ metadata: { kind: 'dream' } }), ({ content }) => content)
  return new Map(nightsOf(memory).flatMap(({ made }) => Object.entries(made)).filter(([text]) => { const same = dreams.get(text); return !same || same.some((one) => memory.holds(one) && memory.isLoose(one)) }))
}
/** What of a night is noted by itself, in the place where it is. */
function noted(memory: Memory, { id, ...night }: Kept & { id: number }): void {
  memory.note(`${BEFORE}${id}`)
  memory.note(`${NIGHTS}${id}`, night)
}
/** These words are gone over again the next night. */
export function unread(memory: Memory, ids: readonly number[]): void {
  for (const night of nightsOf(memory)) if (night.read.some((id) => ids.includes(id))) noted(memory, { ...night, read: night.read.filter((id) => !ids.includes(id)) })
}

export async function undoNight(memory: Memory, number: number): Promise<boolean> {
  const nights = nightsOf(memory), night = nights.find(({ id }) => id === number)
  if (!night || night.undone) return false
  // What this one had bettered comes back under another number, and is known by its words from here on.
  for (const one of nights) noted(memory, one)
  noted(memory, { ...night, links: [], read: [], made: {}, confirmed: [], corrected: [], undone: true })
  await memory.drop(memory.entries({ metadata: { 'dream.id': String(number) } }, ({ derived }) => derived).map(({ id }) => id))
  memory.untie(night.links.map(([from, to]) => [from, to]), 'reminds-of')
  for (const one of memory.entries({ ids: night.corrected })) if (one.validity.end && one.validity.supersededBy === undefined) await memory.again(one)
  for (const one of memory.entries({ ids: night.confirmed })) await memory.amend(one, { 'dream.confirmed': undefined, 'dream.hunch': 'true' })
  return true
}
