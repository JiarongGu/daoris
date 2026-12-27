// Orca keeps to itself whether anything came of it when it last had a maker's program list its models: it answers with the list from before, as if that
// were new. It is heard here, in the one store that every listing goes through. Orca's own code does what it did.
import { AsyncLocalStorage } from 'node:async_hooks'
import { agentModelCatalogStore as store } from '../../../refs/orca/src/main/native-chat/agent-model-catalog/agent-model-catalog-store'

/** By what Orca keeps each list under: those that are only still there, since they could not be read when they were last to be. */
const left = new Set<string>()
/** Those whose program runs now to say how hard one model can think. What comes of that says nothing of the list. */
const forLevels = new Set<string>()
/** Which list each question is being answered with. */
const questions = new AsyncLocalStorage<{ under?: string }>()

/** To be called before Orca reads any. */
export function followModelListings(): void {
  const { refresh, relistScope, recordSuccess, observation } = store
  store.refresh = function (under: string, agent: string, ...how: unknown[]) {
    const isJoined = store.isListing(under)
    if (!isJoined && !store.probeDue(under)) forLevels.add(under)
    const listing: Promise<object | null> = refresh.call(store, under, agent, ...how)
    if (!isJoined) {
      void listing.then((list) => {
        const isForLevels = forLevels.delete(under)
        if (list) left.delete(under)
        // One that was only called off, as when another account is chosen, Orca does not put down as failed.
        else if (!isForLevels && store.hasActiveFailure(under)) left.add(under)
      })
    }
    return listing
  }
  // The person wants the list itself read, and Orca lets what runs already stand for that.
  store.relistScope = (under: string) => {
    forLevels.delete(under)
    relistScope(under)
  }
  // A conversation of the maker's has listed them.
  store.recordSuccess = function (under: string, ...what: unknown[]) {
    const list = recordSuccess.call(store, under, ...what)
    if (list) left.delete(under)
    return list
  }
  store.observation = function (under: string) {
    const list = observation.call(store, under), question = questions.getStore()
    if (list && question) question.under = under
    return list
  }
}

/** Asks Orca for a list, and says of the very one it answered with whether that is only still there. */
export async function readModelList<List>(ask: () => Promise<List>): Promise<{ list: List; isLeftOver: boolean }> {
  const question: { under?: string } = {}, list = await questions.run(question, ask)
  return { list, isLeftOver: question.under !== undefined && left.has(question.under) }
}
