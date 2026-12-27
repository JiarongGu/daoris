/*!
 * Orca, https://github.com/stablyai/orca
 * Copyright (c) 2026 Lovecast Inc.
 * MIT License, in full in refs/orca/LICENSE, and in licenses/orca.txt of every build.
 * Used by reference at the commit pinned in refs/: nothing of it is copied or changed.
 */

/** Orca's own stand-ins for Telegram's server and Feishu's, for our tests alone. No build has them. */
export { FakeTelegramServer } from '../../../refs/orca/src/main/telegram/__tests__/fake-telegram-server'
export { FakeLarkServer } from '../../../refs/orca/src/main/lark/__tests__/fake-lark-server'
