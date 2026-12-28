// Something the person reads, in the languages there are.

type Language = 'zh-CN' | 'en'
/** In each language, or the same in all. */
export type Said = string | Readonly<Record<Language, string>>
export const read = (said: Said, language: Language): string => (typeof said === 'string' ? said : said[language])
/** The same thing out of the words of each language. `its` is something else that is said, in that language. */
export const both = <Words>(words: Readonly<Record<Language, Words>>) => (say: (words: Words, its: (said: Said) => string) => string): Said => {
  const inIt = (language: Language) => say(words[language], (said) => read(said, language))
  return { 'zh-CN': inIt('zh-CN'), en: inIt('en') }
}
/** A name in letters keeps a space from the Chinese around it, and one in Chinese has none. */
export const apart = (name: string, after = ''): string => `${/^[\x21-\x7e]/.test(name) ? ' ' : ''}${name}${after && /[\x21-\x7e]$/.test(name) ? ' ' : ''}${after}`
