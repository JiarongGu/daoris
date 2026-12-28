// The plugins that come with Daoris. This list is all that names one: to add another, write it beside these and put it in here.
import { browser } from './browser.ts'
import { computer } from './computer.ts'
import { feishu } from './feishu.ts'
import type { Plugin } from './index.ts'
import { telegram } from './telegram.ts'

export const HERE: readonly Plugin[] = [browser, computer, telegram, feishu]
