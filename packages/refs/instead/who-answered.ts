// Stands in for how an answer that was given on a phone goes to the agent. Those the person let in can give one too, and Orca writes down of all of them only that
// it came through this conversation. Here it says who it was, where that was not the person.
import type { AnswerMeta } from '../../../refs/orca/src/main/external-conversations/external-conversation-answer'
import * as theirs from '../../../refs/orca/src/main/external-conversations/external-conversation-chat-prompts'
import { answeredAs } from '../src/answered-by'

export * from '../../../refs/orca/src/main/external-conversations/external-conversation-chat-prompts'

export const answerChatPrompt: typeof theirs.answerChatPrompt = (chat, link, answer, ...more) => {
  const { asker } = answer as typeof answer & AnswerMeta
  if (!chat || !asker || asker.role === 'owner') return theirs.answerChatPrompt(chat, link, answer, ...more)
  const respondToPrompt: typeof chat.mutations.respondToPrompt = (caller, params) => chat.mutations.respondToPrompt({ ...caller, callerKey: answeredAs(caller.callerKey, asker.name ?? asker.userId) }, params)
  const mutations = { ...chat.mutations, respondToPrompt }
  return theirs.answerChatPrompt(Object.create(chat, { mutations: { value: mutations } }) as typeof chat, link, answer, ...more)
}
