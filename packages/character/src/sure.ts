// Whether something that was found has to do with what is spoken of. What comes to somebody unasked is in their way where it does not, so in doubt it stays away:
// whoever remembers it can still look.
import type { MemoryItem } from 'lyntai'

/** Words that stand in any sentence. */
const PLAIN = new Set('the and for you are was with that this have has had not but can what when where who how why will would should could from about into our your their them they then than there here just like one two all any some more please make made let get got does did done doing want need needs now new may might been being its his her him she says said also only very much many'.split(' '))
const SMALL = /^[的了吗呢吧啊呀嘛哦是在我你他她它们这那有没不也都就还要会能可以和跟把被给让对到从个一二两些什么怎样为因所但而且很太再又先后上下里外中来去说看做想用好吧请帮时候天事情点种次回起过得着于之其此如若则与及或样么几多少已经现今明昨早晚午]+$/
/** Two characters that stand together in any sentence as well, though each by itself says something. */
const USUAL = new Set('直接 最后 以后 自己 告诉 东西 问题 然后 就是 如果 知道 觉得 需要 应该 一起 开始 继续 几句 几个 几条 这样 那样 一样 比较 非常 特别 一份 一段 一张 一条 一句 一遍 一半 一次 第一 第二 文件 内容 部分 方面 情况 办法 进度 接着 别人 大家 今天 明天 昨天 下周 这周 上次 下次 这次 每次 回来 出来 起来 下来 过来 写好 做好 弄好 改好 写成 写完 做完 改成 整理 处理 安排 准备 有不 不对 对的 的话 不清 清楚 简单 重新 一直 可能 不能 不要 不用 没有 还是 或者 以及 关于 根据 按照 通过 进行 其他 其它 别的 多少'.split(' '))
/** The words of a text, and of writing without spaces every two characters that stand side by side, without those that say nothing. */
function termsOf(text: string): Set<string> {
  // Two letters say something where one of them is a number, such as A4, or both are large, such as HR.
  const short = [...text.matchAll(/(?<![\p{Script=Latin}\d'-])(?:[A-Za-z]\d|\d[A-Za-z]|[A-Z]{2})(?![\p{Script=Latin}\d'-])/gu)].flatMap(([word]) => (/^(OK|AM|PM|NO)$/.test(word) ? [] : word.toLowerCase()))
  const words = [...text.toLowerCase().matchAll(/[\p{Script=Latin}\p{M}\d][\p{Script=Latin}\p{M}\d'-]{2,}|\d{2}/gu)].map(([word]) => word.replace(/'s$/, '')).filter((word) => !PLAIN.has(word)).map((word) => (/^[a-z]{4,}s$/.test(word) ? word.slice(0, -1) : word))
  const pairs = [...text.matchAll(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]{2,}/gu)].flatMap(([run]) => Array.from({ length: run.length - 1 }, (_, at) => run.slice(at, at + 2))).filter((pair) => !SMALL.test(pair) && !USUAL.has(pair) && !/[一二三四五六七八九十]月|月[初中底份]/.test(pair))
  return new Set([...words, ...short, ...pairs])
}
const shared = (one: ReadonlySet<string>, other: ReadonlySet<string>) => [...one].filter((term) => other.has(term))

/** Two ways of saying one thing, near enough to take the place of one another. */
export function alike(one: string, other: string): boolean {
  const [mine, theirs] = [termsOf(one), termsOf(other)]
  return shared(mine, theirs).length >= Math.max(1, Math.min(mine.size, theirs.size) * 0.4)
}

/** Whether a line says nearly all that this does. */
export function says(line: string, text: string): boolean {
  const mine = termsOf(text)
  return mine.size > 0 && shared(mine, termsOf(line)).length >= mine.size * 0.6
}

/** What the words have in common with one of them. Of the other wordings it can be found by there may be many, and two characters that stand together in one by chance are nothing:
 *  it takes more of the same one, or all of it. */
const inBoth = (asked: ReadonlySet<string>, { content = '', foundBy = [] }: Pick<MemoryItem, 'content' | 'foundBy'>): string[] =>
  [...new Set([...shared(asked, termsOf(content)), ...foundBy.flatMap((text) => { const its = termsOf(text), both = shared(asked, its); return both.length > 1 || both.length === its.size ? both : [] })])]

/** So much the words have to have in common with one, where they are few and where they are many: in a long message there is a word for everything. */
const LEAST = { few: 0.3, many: 1.6, at: 60 }
/** Those of what was found that have to do with these words, the surest first: what somebody keeps ahead of what was only said, and each held against its own sort
 *  alone. A word counts for more the fewer of its sort hold it. */
export function sureOf<Item extends Pick<MemoryItem, 'content' | 'foundBy' | 'kind'>>(words: string, found: readonly Item[]): Item[] {
  const asked = termsOf(words), all = found.map((one) => ({ one, both: inBoth(asked, one) }))
  const holders = new Map<string, number>(), sortOf = ({ kind }: Item, term: string) => `${kind === 'said'} ${term}`
  for (const { one, both } of all) for (const term of both) holders.set(sortOf(one, term), (holders.get(sortOf(one, term)) ?? 0) + 1)
  const least = LEAST.few + (LEAST.many - LEAST.few) * Math.min(1, asked.size / LEAST.at)
  const sums = all.map(({ one, both }) => ({ one, both, sum: both.reduce((sum, term) => sum + 1 / holders.get(sortOf(one, term))!, 0) })), bestOf = (isSaid: boolean) => Math.max(0, ...sums.flatMap(({ one, sum }) => ((one.kind === 'said') === isSaid ? sum : []))), best = [bestOf(false), bestOf(true)] as const
  // Beside one that is meant, those that only have a word of it are not. And of a whole conversation some words are always the same.
  return sums.filter(({ one, both, sum }) => sum >= best[Number(one.kind === 'said') as 0 | 1] / 2 && (one.kind === 'said' ? both.length >= 3 && sum >= least * 2 : both.length > 0 && sum >= least)).sort((one, other) => Number(one.one.kind === 'said') - Number(other.one.kind === 'said') || other.sum - one.sum).map(({ one }) => one)
}
