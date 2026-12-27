// What Daoris relies on in ../src/orca-window.ts, written by hand so a type check never reads refs/.
/** Before the window has loaded anything. It takes what Electron gives as a window's `webContents`. */
export declare function registerHostFrameNavigationGuard(webContents: object): void
