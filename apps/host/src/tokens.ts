// About how much a text takes up in a model. A window reads this too.

/** About as many as a model counts. A character of Chinese is one, and four of most others are. */
export const tokensIn = (text: string): number => {
  const wide = text.match(/[\u2e80-\uffff]/g)?.length ?? 0
  return Math.ceil(wide + (text.length - wide) / 4)
}
