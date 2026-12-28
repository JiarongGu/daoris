// Stands in for whether Orca has Feishu and Lark on, as ./telegram-switch.ts does for Telegram.
import { isAwake, onWoken } from '../src/asleep'

export * from '../../../refs/orca/src/main/lark/lark-switch'

export const larkConnectorOn = (): boolean => isAwake('lark')
export const onLarkConnectorSwitched = (hear: (on: boolean) => void): (() => void) => onWoken('lark', hear)
