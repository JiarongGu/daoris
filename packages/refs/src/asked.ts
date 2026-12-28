// What a bot wants decided, taken apart. Orca keeps all of it as one text, with the decisions and what can be chosen at its end, and those apart beside it.
import { botItemAskText } from '../../../refs/orca/src/shared/bots/items/bot-item-ask'

type Asked = { text: string; decisions?: readonly { question: string; replies: readonly { label: string; detail?: string; recommended: boolean }[]; multi?: true }[] }

/** What it says before the decisions, or all of it where there are none. */
export function aroundAsked({ text, decisions = [] }: Asked): string {
  if (!decisions.length) return text.trim()
  const its = botItemAskText({ questions: decisions.map(({ question: prompt, replies }) => ({ prompt, options: replies.map(({ label, detail }) => ({ label, detail })), recommended: replies.findIndex(({ recommended }) => recommended) })) })
  return (text.endsWith(its) ? text.slice(0, -its.length) : text).trim()
}
