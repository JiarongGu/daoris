// Orca keeps to itself whether anything came of it when it last had a maker's program list its models: it answers with the list from before, as if that
// were new. It is heard here, in the one store that every listing goes through. Orca's own code does what it did.
import { agentModelCatalogStore as store } from '../../../refs/orca/src/main/native-chat/agent-model-catalog/agent-model-catalog-store'

type List = { fetchedAt: number } | null

/** The lists that are only still there, since nothing came of it when they were last to be read. By what Orca keeps each under. */
const left = new Map<string, List>()

/** To be called before Orca reads any. */
export function followModelListings(): void {
  const refresh = store.refresh
  store.refresh = function (under: string, agent: string, ...how: unknown[]) {
    const listing: Promise<List> = refresh.call(store, under, agent, ...how), revision = store.retirementRevision(agent)
    void listing.then((list) => {
      if (list) left.delete(under)
      // It was called off, as when another account is chosen: that says nothing of the list.
      else if (store.retirementRevision(agent) === revision) left.set(under, store.observation(under))
    })
    return listing
  }
}

export const isLeftOver = (fetchedAt: number): boolean => [...left.values()].some((list) => list?.fetchedAt === fetchedAt)
