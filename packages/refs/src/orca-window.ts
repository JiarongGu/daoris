/*!
 * Orca, https://github.com/stablyai/orca
 * Copyright (c) 2026 Lovecast Inc.
 * MIT License, in full in refs/orca/LICENSE, and in licenses/orca.txt of every build.
 * Used by reference at the commit pinned in refs/: nothing of it is copied or changed.
 */

// Only what runs in Electron's main process, beside a window.

/** Keeps a page that an agent drew into a conversation in its frame: it is that one document, and neither it nor anything in it goes anywhere else. */
export { registerHostFrameNavigationGuard } from '../../../refs/orca/src/main/window/security/host-frame-navigation-guard'
