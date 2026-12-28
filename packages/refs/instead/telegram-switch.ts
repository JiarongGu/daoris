// Stands in for whether Orca has Telegram on. There it is on for everybody, and its cloud can turn it off. Here it sleeps until a plugin wants it.
import { isAwake, onWoken } from '../src/asleep'

export * from '../../../refs/orca/src/main/telegram/telegram-switch'

export const isTelegramConnectorEnabled = (): boolean => isAwake('telegram')
export const telegramConnectorOn = (): boolean => isAwake('telegram')
export const onTelegramConnectorSwitched = (hear: (on: boolean) => void): (() => void) => onWoken('telegram', hear)
