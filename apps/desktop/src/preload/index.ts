import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from "electron";
import type { Bridge, Download, Page, Question } from "../bridge.ts";

const follow = (channel: string, hear: (...given: any[]) => void) => {
  const heard = (_: IpcRendererEvent, ...given: unknown[]) => hear(...given);
  ipcRenderer.on(channel, heard);
  return () => { ipcRenderer.off(channel, heard); };
};

// Orca addresses these to the window even when the person is in another conversation.
const questions = new Map<string, Question>(), downloads = new Map<string, Download>();
let pages: readonly Page[] = [];
const listeners = new Set<(pages: readonly Page[]) => void>();
const list = () => pages.map(page => ({
  ...page, questions: [...questions.values()].filter(one => one.browserPageId === page.id),
  downloads: [...downloads.values()].filter(one => one.browserPageId === page.id),
}));
const changed = () => { for (const hear of listeners) hear(list()); };
follow("pages.changed", (all: readonly Page[]) => {
  pages = all;
  for (const [id, one] of downloads) if (one.status !== "downloading" && !all.some(page => page.id === one.browserPageId)) downloads.delete(id);
  changed();
});
follow("browser:page-prompt-requested", (one: Question) => { questions.set(one.requestId, one); changed(); });
follow("browser:page-prompt-closed", ({ requestId }) => { questions.delete(requestId); changed(); });
follow("browser:download-requested", (one: Download) => { downloads.set(one.downloadId, one); changed(); });
follow("browser:download-progress", progress => {
  const was = downloads.get(progress.downloadId);
  if (was) { Object.assign(was, progress); changed(); }
});
// Where it went, or that nothing came of it, is there until the person has seen to it.
follow("browser:download-finished", ({ downloadId, status, savePath, error }) => {
  const was = downloads.get(downloadId);
  if (was) { Object.assign(was, { status, savePath, error }); changed(); }
});

const bridge: Bridge = {
  platform: process.platform,
  host: {
    async call(name, ...params) {
      // Electron puts words of its own before those of an error that is thrown over there.
      const { value, error } = await ipcRenderer.invoke("host.call", name, params[0] ?? {});
      if (error !== undefined) throw new Error(error);
      return value;
    },
    onNotice: hear => follow("host.notice", hear),
    state: () => ipcRenderer.invoke("host.state"),
    onState: hear => follow("host.state", hear),
    restart: () => ipcRenderer.invoke("host.restart"),
  },
  window: {
    paint: colours => ipcRenderer.send("window.paint", colours),
    show: () => ipcRenderer.send("window.show"),
    stands: how => ipcRenderer.send("window.stands", how),
    zoom: by => ipcRenderer.send("window.zoom", by),
    edit: what => ipcRenderer.send("window.edit", what),
  },
  pages: {
    async list() { const before = pages, all = await ipcRenderer.invoke("pages.list"); if (pages === before) pages = all; return list(); },
    onChanged(hear) { listeners.add(hear); return () => { listeners.delete(hear); }; },
    open: (workspace, to) => ipcRenderer.invoke("pages.open", workspace, to),
    act(page, does) {
      if (does.is === "dismissDownload") { downloads.delete(does.id); return changed(); }
      if (does.is === "answer" && questions.delete(does.requestId)) changed();
      ipcRenderer.send("pages.act", page, does);
    },
    show: (page, at) => ipcRenderer.send("pages.show", page, at),
    picture: page => ipcRenderer.invoke("pages.picture", page),
  },
  chooseFolder: () => ipcRenderer.invoke("folder.choose"),
  pathOf: file => webUtils.getPathForFile(file),
  open: path => ipcRenderer.invoke("path.open", path),
  reveal: path => ipcRenderer.send("path.reveal", path),
  programs: () => ipcRenderer.invoke("programs"),
  openWith: (program, folder) => ipcRenderer.invoke("folder.open", program, folder),
  runFor: (agent, what) => ipcRenderer.invoke("maker.run", agent, what),
};

contextBridge.exposeInMainWorld("daoris", bridge);
