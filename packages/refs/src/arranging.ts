// Where Orca asks who does something, and when. The files of ../instead that stand at these places ask here, and the host answers with the kernel.
// Without an answer it is as Orca has it.
import { AsyncLocalStorage } from 'node:async_hooks'

/** Something that is said, as the kernel takes it: see packages/kernel. `among` are the ids of those who could take it. */
type Passing = { kind: 'post' | 'answer' | 'mail' | 'work'; place: string; from: string; text: string; named: boolean; among: readonly string[] }
export type Arranging = {
  /** Asked once for all that is said between agents and in rooms. Answers whom it goes to. */
  pass(said: Passing, usual: readonly string[]): readonly string[]
  /** Settles once somebody may begin a turn. `from` is whoever has them begin it, as Orca names that. */
  begin(turn: { session: string; from: string }): Promise<void>
}

let ours: Arranging = { pass: (_, usual) => usual, begin: async () => {} }
export function setArranging(how: Arranging): void {
  ours = how
}

/** Mail that was passed on its way to somebody is written down later, and does not pass again there. */
const passed = new AsyncLocalStorage<true>()
export const passing = <T>(then: () => T): T => passed.run(true, then)

export const arranging: Arranging = {
  pass: (said, usual) => (passed.getStore() ? usual : ours.pass(said, usual)),
  begin: (turn) => ours.begin(turn)
}
