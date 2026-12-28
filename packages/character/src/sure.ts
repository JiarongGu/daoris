// Whether something that was found has to do with what is spoken of. What comes to somebody unasked is in their way where it does not, so in doubt it stays away:
// whoever remembers it can still look.
import type { MemoryItem } from 'lyntai'

/** Words that stand in any sentence. */
const PLAIN = new Set('the and for you are was with that this have has had not but can what when where who how why will would should could from about into our your their them they then than there here just like one two all any some more please make made let get got does did done doing want need needs now new may might been being its his her him she says said also only very much many'.split(' '))
const SMALL = /^[的了吗呢吧啊呀嘛哦是在我你他她它们这那有没不也都就还要会能可以和跟把被给让对到从个一二两些什么怎样为因所但而且很太再又先后上下里外中来去说看做想用好吧请帮时候天事情点种次回起过得着于之其此如若则与及或样么几多少已经现今明昨早晚午]+$/
/** The words of a text, and of writing without spaces every two characters that stand side by side, without those that say nothing. */
function termsOf(text: string): Set<string> {
  const words = [...text.toLowerCase().matchAll(/[\p{Script=Latin}\p{M}\d][\p{Script=Latin}\p{M}\d'-]{2,}|\d{2}/gu)].map(([word]) => word.replace(/'s$/, '')).filter((word) => !PLAIN.has(word)).map((word) => (/^[a-z]{4,}s$/.test(word) ? word.slice(0, -1) : word))
  const pairs = [...text.matchAll(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]{2,}/gu)].flatMap(([run]) => Array.from({ length: run.length - 1 }, (_, at) => run.slice(at, at + 2))).filter((pair) => !SMALL.test(pair))
  return new Set([...words, ...pairs])
}
const shared = (one: ReadonlySet<string>, other: ReadonlySet<string>) => [...one].filter((term) => other.has(term))

/** Two ways of saying one thing, near enough to take the place of one another. */
export function alike(one: string, other: string): boolean {
  const [mine, theirs] = [termsOf(one), termsOf(other)]
  return shared(mine, theirs).length >= Math.max(1, Math.min(mine.size, theirs.size) * 0.4)
}

/** So much the words have to have in common with one, where they are few and where they are many: in a long message there is a word for everything. */
const LEAST = { few: 0.3, many: 1.6, at: 60 }
/** Those of what was found that have to do with these words, the surest first. A word counts for more the fewer of its sort hold it. */
export function sureOf<Item extends Pick<MemoryItem, 'content' | 'foundBy' | 'kind'>>(words: string, found: readonly Item[]): Item[] {
  const asked = termsOf(words), all = found.map((one) => ({ one, both: shared(asked, termsOf([one.content, ...(one.foundBy ?? [])].join('\n'))) }))
  const holders = new Map<string, number>(), sortOf = ({ kind }: Item, term: string) => `${kind === 'said'} ${term}`
  for (const { one, both } of all) for (const term of both) holders.set(sortOf(one, term), (holders.get(sortOf(one, term)) ?? 0) + 1)
  const least = LEAST.few + (LEAST.many - LEAST.few) * Math.min(1, asked.size / LEAST.at)
  const sums = all.map(({ one, both }) => ({ one, both, sum: both.reduce((sum, term) => sum + 1 / holders.get(sortOf(one, term))!, 0) })), best = Math.max(0, ...sums.map(({ sum }) => sum))
  // Beside one that is meant, those that only have a word of it are not. And of a whole conversation some words are always the same.
  return sums.filter(({ one, both, sum }) => sum >= best / 2 && (one.kind === 'said' ? both.length >= 3 && sum >= least * 2 : both.length > 0 && sum >= least)).sort((one, other) => other.sum - one.sum).map(({ one }) => one)
}
