// Where a companion says what came of something that is on an item. Orca shows its person all that is on one, and has a bot answer there. Here they are
// shown the question alone, so it is said in the conversation. Orca says it in three places, each with a file in ../instead, and all say the same now.
const PLACES = {
  /** Among the rules that every conversation of a bot begins with. */
  rules: { theirs: 'Answer item mail on the item, then `NO_REPLY` unless chat/thread waits;', ours: 'Answer item mail in the conversation it wakes you in, as the last thing you say;' },
  /** Under the mail that wakes one. */
  mail: {
    theirs: /(?<=\n\n\[Orca: if this needs an answer, )give it on the item with `[^`\n]*`, attaching any files with `--file <path>` on that comment\.(?=[^\n]*\]$)/,
    ours: 'give it in this conversation, as the last thing you say, with any files by where they are. Of an item they are shown the question alone.'
  },
  /** In the guide to items that `orca skills get` hands out. */
  guide: {
    theirs: '- Answer where you were asked. A comment on an item (arriving as item mail) gets its answer as a comment on that item; then, unless a chat or thread message still waits on an answer, stay silent with `NO_REPLY`.',
    ours: '- Answer item mail in the conversation it wakes you in, as the last thing you say: of an item your owner is shown the question alone.'
  }
}
export const answersHere = (where: keyof typeof PLACES, text: string): string => text.replace(PLACES[where].theirs, () => PLACES[where].ours)
/** For the build: put another way by Orca, both would be said again, and nobody would see it. */
export function mustSayIt(where: keyof typeof PLACES, text: string): void {
  if (answersHere(where, text) === text) throw new Error(`Orca says where a bot answers in another way than packages/refs/src/answer-here.ts looks for, in its ${where}`)
}
