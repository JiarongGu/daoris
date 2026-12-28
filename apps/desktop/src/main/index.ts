import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, powerSaveBlocker, screen, shell, Tray, type IpcMainEvent, type Rectangle, type WebContents } from "electron";
import { canOpen, type Edit, type PageDoes, type Place as Spot, type Program, type Standing } from "../bridge.ts";
import type { PageAsked } from "@daoris/refs/orca";
import { registerHostFrameNavigationGuard } from "@daoris/refs/orca-window";
import { Host } from "./host.ts";
import { holdPages } from "./pages.ts";

// Everything is kept in one folder: what Electron keeps for the page, and what the host has in a folder of its own inside.
const given = app.commandLine.getSwitchValue("data");
if (given) app.setPath("userData", resolve(given));
else if (!app.isPackaged) app.setPath("userData", join(app.getPath("appData"), "Daoris Dev"));
const kept = app.getPath("userData"), places = join(kept, "window.json");

/** The height of the window's top line, less the rule under it. The system draws its buttons into that, and they grow with it. */
const CAPTION = 43;
const captionOf = ({ webContents }: BrowserWindow) => Math.round(CAPTION * webContents.getZoomFactor());
/** The colour of those buttons, as the page said it last. */
let buttons = "#808080";
function zoom(own: BrowserWindow, by: number) {
  own.webContents.setZoomLevel(by ? Math.max(-3, Math.min(5, own.webContents.getZoomLevel() + by / 2)) : 0);
  if (process.platform !== "darwin") own.setTitleBarOverlay({ color: "#00000000", symbolColor: buttons, height: captionOf(own) });
}
const zooms: Readonly<Record<string, number>> = { "+": 1, "=": 1, "-": -1, "_": -1, "0": 0 };

type Place = Partial<Rectangle> & { full?: boolean };
/** Where the window was, if there is still a screen there. */
function lastPlace(): Place {
  try {
    const place: Rectangle & { full: boolean } = JSON.parse(readFileSync(places, "utf8")), { workArea } = screen.getDisplayMatching(place);
    const there = place.x < workArea.x + workArea.width - 80 && place.x + place.width > workArea.x + 80 && place.y >= workArea.y - 8 && place.y < workArea.y + workArea.height - 40;
    return there ? place : { width: place.width, height: place.height, full: place.full };
  } catch { return {}; }
}

let window: BrowserWindow | undefined, host: Host | undefined, tray: Tray | undefined, blocker: number | undefined;
/** The person, or the system as it shuts down, has it end and not only out of sight. */
let leaving = false;
/** Opened again while the last one was still saving. */
let again = false;

const tell = (channel: string, ...given: unknown[]) => { if (window && !window.isDestroyed()) window.webContents.send(channel, ...given); };
const pages = holdPages({ window: () => window, kept, proxy: async signal => (await host!.call("settings.read", {}, signal) as { proxy: string }).proxy, changed: all => tell("pages.changed", all) });
/** Pages of the web are drawn here too. Whatever one of them might send is not from the window's own. */
const isOurs = ({ sender }: { sender: WebContents }) => sender === window?.webContents;
const hear: typeof ipcMain.on = (channel, act) => ipcMain.on(channel, (event, ...given) => { if (isOurs(event)) act(event, ...given); });
const answer: typeof ipcMain.handle = (channel, act) => ipcMain.handle(channel, (event, ...given) => { if (!isOurs(event)) throw new Error(channel); return act(event, ...given); });

function openWindow() {
  const { full, ...place } = lastPlace();
  // The page runs apart from Node, as Electron does by default: isolated, in the sandbox. It reaches this process only by what the preload hands it.
  const own = window = new BrowserWindow({
    width: 1180, height: 780, ...place, minWidth: 460, minHeight: 420, show: false,
    ...process.platform === "darwin" ? { titleBarStyle: "hidden", trafficLightPosition: { x: 16, y: 15 } } : { titleBarStyle: "hidden", titleBarOverlay: { height: CAPTION } },
    webPreferences: { preload: join(__dirname, "../preload/index.js") },
  });
  own.once("ready-to-show", () => { if (full) own.maximize(); own.show(); });
  own.on("close", event => {
    writeFileSync(places, JSON.stringify({ ...own.getNormalBounds(), full: own.isMaximized() }));
    // Where the page is gone nobody could be told of anything any more, and it ends as it would without a place beside the clock.
    if (tray && !leaving && !own.webContents.isCrashed()) { event.preventDefault(); own.hide(); }
  });
  own.on("query-session-end", () => { leaving = true; });
  // A small window of a page's own may be open still, and is nothing without this one.
  own.on("closed", () => { window = undefined; app.quit(); });
  // The web belongs in the person's browser, and the window shows nothing but its own page.
  own.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|mailto):/.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  own.webContents.on("will-navigate", (event, url) => { if (url !== own.webContents.getURL()) event.preventDefault(); });
  // Without a menu of the system's nobody else hears these keys.
  own.webContents.on("before-input-event", (event, { type, control, meta, alt, key }) => {
    const by = type === "keyDown" && !alt && (process.platform === "darwin" ? meta : control) ? zooms[key] : undefined;
    if (by === undefined) return;
    event.preventDefault();
    zoom(own, by);
  });
  // A page that an agent drew has a frame of its own in ours, and is let have nothing that a page can ask leave for.
  registerHostFrameNavigationGuard(own.webContents);
  own.webContents.session.setPermissionRequestHandler((_, __, answer, { isMainFrame }) => answer(isMainFrame));
  own.webContents.session.setPermissionCheckHandler((_, __, ___, { isMainFrame }) => isMainFrame);
  // electron-vite names its dev server here. A built window reads its own files.
  if (process.env.ELECTRON_RENDERER_URL) void own.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void own.loadFile(join(__dirname, "../renderer/index.html"));
}

function show() {
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function stand({ awake, badge, stays }: Standing) {
  if (awake) blocker ??= powerSaveBlocker.start("prevent-app-suspension");
  else if (blocker !== undefined) { powerSaveBlocker.stop(blocker); blocker = undefined; }
  window?.setOverlayIcon(badge ? nativeImage.createFromDataURL(badge.picture) : null, badge?.words ?? "");
  if (!stays) { tray?.destroy(); tray = undefined; return; }
  if (!tray) {
    const own = tray = new Tray(nativeImage.createEmpty());
    void app.getFileIcon(app.getPath("exe"), { size: "small" }).then(icon => { if (!own.isDestroyed()) own.setImage(icon); });
    tray.on("click", show);
  }
  tray.setToolTip([stays.name, badge?.words].filter(Boolean).join(" · "));
  tray.setContextMenu(Menu.buildFromTemplate([{ label: stays.open, click: show }, { type: "separator" }, { label: stays.leave, click: () => app.quit() }]));
}

/** The host is not Electron's: that carries an older Node. A packaged window has the one it was packed with. */
function startHost() {
  const beside = app.isPackaged ? join(process.resourcesPath, "host") : join(app.getAppPath(), "../host/dist"), data = join(kept, "host");
  mkdirSync(data, { recursive: true });
  host = new Host({
    node: app.isPackaged ? join(beside, process.platform === "win32" ? "node.exe" : "node") : process.env.npm_node_execpath ?? "node",
    entry: join(beside, "main.js"), data,
    onNotice: (name, params) => {
      if (name === "pages.enable") pages.enable();
      else if (name === "pages.cancel") pages.cancel((params as { id: string }).id);
      else tell("host.notice", name, params);
    },
    onState: state => tell("host.state", state),
    onAsked: async (name, params) => { if (name === "pages.run") return pages.run(params as PageAsked); if (name === "pages.forget") { await pages.forget(); return {}; } throw new Error(`no such thing: ${name}`); },
  });
}

answer("host.call", (_, name: string, params: object) => host!.call(name, params).then(value => {
  // What is open goes through another proxy from now on, as all else does.
  const { proxy } = params as { proxy?: string };
  if (name === "settings.change" && proxy !== undefined) void pages.through(proxy)?.catch((why: unknown) => console.error("the open pages still go through the proxy from before", why));
  return { value };
}, (error: Error) => ({ error: error.message })));
answer("host.state", () => host!.state);
answer("host.restart", () => host!.restart());
hear("window.show", show);
hear("window.stands", (_, how: Standing) => stand(how));
hear("window.edit", ({ sender }, what: Edit) => sender[what]());
hear("window.zoom", ({ sender }, by: number) => { const own = BrowserWindow.fromWebContents(sender); if (own) zoom(own, by); });
hear("window.paint", ({ sender }: IpcMainEvent, { ground, ink }: { ground: string; ink: string }) => {
  const own = BrowserWindow.fromWebContents(sender);
  own?.setBackgroundColor(ground);
  // The page shows through behind the buttons, so they darken with it under a dialog.
  buttons = ink;
  if (process.platform !== "darwin") own?.setTitleBarOverlay({ color: "#00000000", symbolColor: ink, height: captionOf(own) });
});
answer("pages.list", () => pages.list());
answer("pages.open", (_, workspace: string, to: string) => pages.open(workspace, to));
answer("pages.picture", (_, page: string) => pages.picture(page));
hear("pages.act", (_, page: string, does: PageDoes) => void pages.act(page, does)?.catch((why: unknown) => console.error("a page could not do that", why)));
hear("pages.show", (_, page?: string, at?: Spot) => pages.show(page, at));
answer("folder.choose", async () => (await dialog.showOpenDialog(window!, { properties: ["openDirectory", "createDirectory"] })).filePaths[0]);
answer("path.open", async (_, path: string) => {
  if (!canOpen(path) && !statSync(resolve(path)).isDirectory()) return shell.showItemInFolder(resolve(path));
  const why = await shell.openPath(resolve(path));
  if (why) throw new Error(why);
});
hear("path.reveal", (_, path: string) => shell.showItemInFolder(resolve(path)));
// The system knows whether there is somebody to answer an address of VS Code's.
answer("programs", (): Program[] => [...process.platform === "win32" || process.platform === "darwin" ? ["terminal" as const] : [], ...app.getApplicationNameForProtocol("vscode://") ? ["code" as const] : []]);
answer("folder.open", async (_, program: Program, path: string) => {
  const folder = resolve(path);
  if (!statSync(folder).isDirectory()) throw new Error(folder);
  if (program === "code") return shell.openExternal(pathToFileURL(folder).href.replace(/^file:\/\/\//, "vscode://file/"));
  await commandLine(folder);
});
/** The files of the lines that were run in a command line. Each has its own: a second one can be asked for before the first was read. */
const lines = join(kept, "run");
/** The system opens a command line in the one the person has chosen for it, and it goes on after this window. With a line to run, that runs first, out of a
 *  file: on its way there a line would be read by two others, each with marks of its own. */
async function commandLine(folder: string, first?: { line: string; env: Record<string, string> }) {
  const isMac = process.platform === "darwin", name = `${randomUUID()}${isMac ? ".command" : ".cmd"}`, file = join(folder, name);
  if (first && isMac) writeFileSync(file, ["#!/bin/sh", ...Object.entries(first.env).map(([name, value]) => `export ${name}='${value.replaceAll("'", "'\\''")}'`), first.line, ""].join("\n"), { mode: 0o755 });
  else if (first) writeFileSync(file, `${first.line}\r\n`);
  const [command, ...given] = isMac ? ["open", "-a", "Terminal", first ? file : folder] : [process.env.ComSpec ?? "cmd.exe", "/d", "/c", "start", "", "/D", folder, "cmd.exe", ...first ? ["/d", "/k", name] : []];
  const begun = spawn(command!, given, { cwd: folder, detached: true, stdio: "ignore", windowsHide: true, env: { ...process.env, ...first?.env } });
  await new Promise<void>((done, fail) => { begun.once("spawn", done); begun.once("error", fail); });
  begun.unref();
}
answer("maker.run", async (_, agent: string, what: string) => {
  const first = await host!.call("makers.command", { agent, what }) as Partial<{ line: string; env: Record<string, string> }>;
  if (!first.line) throw new Error(`there is no line to ${what} ${agent}`);
  mkdirSync(lines, { recursive: true });
  await commandLine(lines, { line: first.line, env: first.env ?? {} });
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.setAppUserModelId("app.daoris.desktop");
  // The menus are the page's own. Without this Alt would still open the system's.
  if (process.platform !== "darwin") Menu.setApplicationMenu(null);
  app.on("second-instance", () => { if (window) show(); else again = true; });
  app.on("before-quit", () => { leaving = true; });
  app.on("will-quit", event => {
    if (!host) return;
    event.preventDefault();
    const leaving = host;
    host = undefined;
    void Promise.resolve(pages.close()).catch((why: unknown) => console.error("not all pages were closed", why)).then(() => leaving.close())
      // Where the host is gone already nothing is waited for, and Electron does not hear of leaving while it is still being told not to.
      .then(() => setImmediate(() => { if (again) app.relaunch(); app.quit(); }));
  });
  void app.whenReady().then(() => {
    // Whatever was run a day ago is over. One that runs still can hold on to its own.
    if (existsSync(lines)) for (const name of readdirSync(lines)) try { const path = join(lines, name); if (statSync(path).mtimeMs < Date.now() - 86_400_000) rmSync(path); } catch { /* the next time */ }
    startHost();
    openWindow();
  });
}
