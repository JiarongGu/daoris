// A page in a WebContentsView has no Orca renderer to receive the activity event.
// Report the session with the page Orca actually resolved, including an implicit target.
import * as theirs from '../../../refs/orca/src/main/browser/guest-lifecycle/page-activity/browser-agent-activity'
import { getActiveRpcAgentSessionId } from '../../../refs/orca/src/main/runtime/rpc/callers/active-call'
import { pageViews } from './page-in-view'

export * from '../../../refs/orca/src/main/browser/guest-lifecycle/page-activity/browser-agent-activity'

export class BrowserAgentActivity extends theirs.BrowserAgentActivity {
  override beginCommand(page: string): theirs.AgentCommandLease {
    const lease = super.beginCommand(page)
    if (!lease.agent) return lease
    const session = getActiveRpcAgentSessionId()
    return { ...lease, run: (execute) => lease.run(() => {
      pageViews()?.active(page, session)
      return execute()
    }) }
  }
  override end(page: string): void {
    super.end(page)
    pageViews()?.active(page, undefined)
  }
}
