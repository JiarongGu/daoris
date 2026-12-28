// Stands in for where Orca looks for the program that it works a page with: in its own application, or in what was installed to build that. Here it is beside
// this, where ../tools/build.ts puts it.
import { join } from 'node:path'

export * from '../../../refs/orca/src/main/browser/agent-browser/helper-process/agent-browser-binary'

export const resolveAgentBrowserBinary = (): string => join(__dirname, process.platform === 'win32' ? 'agent-browser.exe' : 'agent-browser')
