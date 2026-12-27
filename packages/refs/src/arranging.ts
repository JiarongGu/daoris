// Where Orca asks who does something, and when. The files of ../instead that stand at these places ask here, and the host answers with the kernel.
// Without an answer it is as Orca has it.
import { AsyncLocalStorage } from 'node:async_hooks'

/** Something that is said, as the kernel takes it: see packages/kernel. `among` are the ids of those who could take it, and `there` of those who
 *  have it anyhow. In a mail `from` and `to` are the conversations it goes between, as Orca names them, and work comes from a conversation as well. `words`
 *  are somebody's to one alone from their phone: `person`, or `somebody/` with the name of whoever else can speak to that one there. */
export type Passing = { kind: 'post' | 'answer' | 'mail' | 'work' | 'words'; place: string; from: string; text: string; named: boolean; among: readonly string[]; there?: readonly string[] }
export type Arranging = {
  /** Asked whom it goes to. Nobody hears of it by that. */
  choose(said: Passing, usual: readonly string[]): readonly string[]
  /** It was said, and went to these. Told once for all that is said between agents and in rooms. */
  tell(said: Passing, to: readonly string[]): void
  /** Settles once somebody may begin a turn. `from` is whoever has them begin it, as Orca names that. */
  begin(turn: { session: string; from: string }): Promise<void>
}

let ours: Arranging = { choose: (_, usual) => usual, tell() {}, begin: async () => {} }
export function setArranging(how: Arranging): void {
  ours = how
}
export const arranging: Arranging = {
  choose: (said, usual) => ours.choose(said, usual),
  tell: (said, to) => ours.tell(said, to),
  begin: (turn) => ours.begin(turn)
}

/** Whom the person chose for what is being sent, by their ids: `to` before it was written, and `picked` by name in the middle of it. Orca only takes
 *  words, so it goes along beside them. */
export type Chosen = { to: readonly string[]; picked?: readonly string[] | undefined }
const chosen = new AsyncLocalStorage<Chosen>()
export const chosenHere = (): Chosen => chosen.getStore() ?? { to: [] }
export const sendTo = <T>(whom: Chosen, send: () => T): T => chosen.run(whom, send)
