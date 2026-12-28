// The plugins, as they run here: what one asks goes to Orca, what is said goes to them out of the kernel, and what one of them wants awake in Orca is woken. Which
// there are, and what each of them is, nobody here knows: see packages/plugins.
import type { Kernel } from '@daoris/kernel'
import { openPlugins } from '@daoris/plugins'
import { HERE } from '@daoris/plugins/here'
import { forgetKept, setTelling, wake } from '@daoris/refs/orca'
import type { Notify } from './actions.ts'
import type { Orca } from './orca.ts'
import type { openSettings } from './settings.ts'

export function startPlugins({ orca, kernel, settings, notify }: { orca: Orca; kernel: Kernel; settings: ReturnType<typeof openSettings>; notify: Notify }) {
  const plugins = openPlugins({
    plugins: HERE, opened: settings.now.plugins, keep: (opened) => settings.change({ plugins: opened }),
    ask: (method, params) => orca.call(method, params), wake, forget: forgetKept,
    changed: () => notify('plugins.changed', {}), failed: (error) => console.error('something in a plugin went wrong', error)
  })
  setTelling(plugins.tells)
  const leaves = [
    kernel.listen(plugins.said),
    orca.follow('runtime.clientEvents.subscribe', {}, ({ type, kinds }) => { if (type === 'botsChanged' && (!kinds || kinds.some((one: string) => ['bot', 'settings'].includes(one)))) plugins.changed() })
  ]
  plugins.start()
  return {
    list: plugins.list, open: plugins.open, close: plugins.close, press: plugins.press,
    stop(): void {
      leaves.forEach((leave) => leave())
      plugins.stop()
    }
  }
}
export type PluginsHere = ReturnType<typeof startPlugins>
