// Stands in for what the `orca` command says of who runs it. It names the conversation for a page of the web, so that the page is shown there, and does not for another
// program, of which nobody would know then who is at it. It is named in the same way.
import * as theirs from '../../../refs/orca/src/cli/orchestration/identity/orchestration-compatibility-envelope'
import { currentPictures } from '../src/pictures'

export * from '../../../refs/orca/src/cli/orchestration/identity/orchestration-compatibility-envelope'

export class OrchestrationRequestEvidence extends theirs.OrchestrationRequestEvidence {
  override envelopeFor(...[method, request]: Parameters<theirs.OrchestrationRequestEvidence['envelopeFor']>): ReturnType<theirs.OrchestrationRequestEvidence['envelopeFor']> {
    const name = method.split('.')[0]
    if (name === 'browser' || name === 'computer') {
      const folder = currentPictures(name)
      if (folder) process.env[name === 'browser' ? 'ORCA_BROWSER_SCREENSHOT_TMPDIR' : 'ORCA_COMPUTER_SCREENSHOT_TMPDIR'] = folder
    }
    return super.envelopeFor(method.startsWith('computer.') ? 'browser.tabList' : method, request)
  }
}
