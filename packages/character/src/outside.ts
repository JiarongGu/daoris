import type { Id } from '@daoris/kernel'
import type { RunsOn } from './cast.ts'

/** Runs one turn on an agent of the maker the turn names, and gives back its last words.
 *  When `turn.signal` aborts, the reason says which: with `Stopped`, stop the agent and give back what it had written;
 *  with anything else Daoris is closing, so reject, and the turn is taken up again at the next start. */
export type RunTurn = (turn: Turn, hands: Hands) => Promise<Reply>

export class Stopped extends Error {
  override readonly name = 'Stopped'
}

export interface Turn {
  readonly seat: Id
  readonly room: Id
  /** The project's folder, where it has one. */
  readonly folder?: string | undefined
  /** As the person has it at the moment this is asked. They can change it for as long as the words have reached nobody, and what one may
   *  do at any time, so it is asked where it is needed and never kept. */
  readonly runsOn: () => RunsOn
  /** The session to go on with, as `hands.session` named it, also where another maker's agent did the work in it until now. None
   *  before one has taken any words in. */
  readonly session?: string | undefined
  /** Who it is and what holds for all it does here, as that is now. For an agent that has not been told, or was told otherwise. */
  readonly instructions: string
  /** For an agent of another maker that takes over, and has none of this. */
  readonly before: () => Before
  readonly remembered: readonly Remembered[]
  readonly colleagues: readonly Colleague[]
  /** What was said and has not reached the agent yet, or all of it where there is no session to go on with. */
  readonly lines: readonly Line[]
  /** What the turn is to answer. With options, `Reply.choice` names one, or the question goes on to the next. */
  readonly question?: Asked & { readonly from: string } | undefined
  /** What the maker's side calls work that the agent went into by itself. It is at it already, so it is told nothing: the turn is
   *  there to see to it, and what comes of it is the reply. Resumed, it has to be told to go on. It runs on what its session runs
   *  on: the maker, the model and what it may do are for the words that come next. */
  readonly begun?: string | undefined
  /** This turn began before a restart. The answers it had been waiting for are among the lines. */
  readonly resumed: boolean
  /** Of the lines, those that came after what the agent has. Left out where it has not even what the turn begins with. */
  readonly unheard?: readonly Line[] | undefined
  readonly signal: AbortSignal
}

/** What the one before had, and nothing it was never told. */
export interface Before {
  /** All that was said in the room, and what the two asked one another, in order. */
  readonly lines: readonly (Line & { readonly at: number })[]
  /** What was asked and is not answered yet. The answer comes by itself. */
  readonly out: readonly Line[]
}

export interface Reply {
  /** Left out where the agent had gone to work by itself and nothing came of it, so that the room hears nothing. */
  readonly text?: string | undefined
  readonly choice?: string | undefined
}

/** What an agent can do through Daoris while its turn runs. */
export interface Hands {
  /** This maker's agent has what the turn told it, in this session. Until this is said, all of it will be told again, to whomever the
   *  person wants then. */
  session(id: string, maker: string): void
  /** The agent did or wrote something. `busy` while a command of its own still runs, or it waits for its account to have room. */
  sign(busy: boolean): void
  /** How the person's words reach the agent in the middle of its turn. `take` resolves once the agent has them, and in any
   *  case settles before the turn is over. What it refuses waits for the next turn, and so do words for another maker's agent. */
  listen(take: (lines: readonly Line[]) => Promise<void>): void
  /** The agent has dealt with all it had so far, and goes on with words it is only now getting. The text is its answer, or
   *  says why there is none, or is left out as in a `Reply`. To be said before `take` resolves for those words. */
  answered(text: string | undefined, failed?: true): void
  /** What it had gone into by itself came to this, before it has the words it was called on with. Or, with `goesOn`, it had answered
   *  this when more words came into its turn. Its turn is not over with either. */
  says(text: string, goesOn?: true): void
  /** A colleague's view or help. The same words to the same one are one question for as long as its answer has not been given back.
   *  None is given back once `patience` aborts. What is still out as the turn ends stays asked, and the answer calls on the seat. */
  ask(colleague: Id, text: string, patience?: AbortSignal): Promise<Answer | undefined>
  /** What the maker's side wants decided. It goes to whomever the role says, then to the person. */
  raise(question: Asked, signal?: AbortSignal): Promise<Answer>
  /** An agent of that maker is given what came before, to take over in the session. Once it has its words the room is told so, with what
   *  the maker's side has to say of it. */
  handing(to: string, what: unknown): void
  remember(note: Pick<Note, 'text' | 'replaces'> & { whose: 'mine' | 'project'; always?: boolean | undefined }): Promise<Kept>
}

export interface Colleague {
  readonly id: Id
  readonly name: string
  readonly role: string
}

export interface Line {
  readonly from: string
  readonly text: string
  readonly to?: readonly string[] | undefined
  /** What came with the words, by its path. */
  readonly files?: readonly string[] | undefined
}

export interface Option {
  readonly id: string
  readonly label: string
  /** It holds beyond this once, so only the person can pick it. */
  readonly lasting?: true | undefined
}

export interface Asked {
  readonly text: string
  readonly options?: readonly Option[] | undefined
  /** Whatever the window needs to show it, such as the command. */
  readonly detail?: unknown
  /** What the maker's side calls this very question. Asked again after a restart it is another one there, and the same one here. */
  readonly mark?: string | undefined
  readonly personOnly?: true | undefined
}

export interface Answer {
  readonly choice?: string | undefined
  readonly text?: string | undefined
}

export type Owner = { readonly companion: Id } | { readonly project: Id }

export interface Remembered {
  readonly id: number
  readonly text: string
  /** It held when the agent was last told, and does not any more. */
  readonly gone?: true | undefined
}

/** Kept under its number. Or not yet: these hold now and may be what it replaces, for whoever says it to tell. */
export type Kept = { readonly kept: number } | { readonly mayReplace: readonly Remembered[] }

export interface Note {
  readonly owner: Owner
  readonly text: string
  /** To be told every time, and not only when it comes up. */
  readonly always: boolean
  /** Who had it kept, whose words it came from, and the message those words are. */
  readonly by: string
  readonly heardFrom: string
  readonly source: number
  /** Left out, nobody has said yet whether it replaces anything. */
  readonly replaces?: readonly number[] | undefined
}

/** A companion's memories are found by that companion alone, wherever it works. A project's are found by whoever works there. */
export interface Memory {
  keep(note: Note): Promise<Kept>
  /** With `since`, what has been taken back or replaced after that time too. */
  find(owner: Owner, about: string, since?: number): Promise<readonly Remembered[]>
}
