// The pages of the web that somebody at work here has open. What they are drawn and worked with is large, and most windows never want it: it is loaded with the
// first page, from a file of its own, and what it keeps goes as soon as nobody is to have any.
import { app, type BrowserWindow } from "electron";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { PageAnswer, PageAsked } from "@daoris/refs/orca";
import type { Page, PageDoes, Place } from "../bridge.ts";
import type { openPages, Pages } from "../pages/index.ts";

type Options = { window(): BrowserWindow | undefined; kept: string; /** The proxy that the person has set. */ proxy(signal: AbortSignal): Promise<string>; changed(pages: readonly Page[]): void };

export function holdPages({ window, kept, proxy, changed }: Options) {
  let loaded: Promise<Pages> | undefined, here: Pages | undefined, enabled = false, leaving = false;
  let closing: Promise<void> | undefined, loading: AbortController | undefined, forgetting = false;
  const running = new Map<string, AbortController>();
  const folder = join(kept, "pages"), file = join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), "out"), "pages", "pages.js");
  // Electron keeps partitions open for the process lifetime. Orca permanently fences a
  // retired partition, so even a quick reopen must get a new profile of its own.
  const profile = join(folder, "profile"), partitions = join(kept, "Partitions"), held = new Set<string>();
  const saved = () => existsSync(profile) ? readFileSync(profile, "utf8") : "local-default";
  function removeUnused(keep?: string) {
    if (!existsSync(partitions)) return;
    for (const name of readdirSync(partitions)) {
      const match = /^orca-(?:profile-([a-f0-9-]{36})-[a-f0-9]{8}-browser-(?:default|session-[a-f0-9-]{36})|browser(?:-session-[a-f0-9-]{36})?)$/.exec(name);
      if (!match) continue;
      const id = match[1] ?? "local-default";
      if (id !== keep && !held.has(id)) rmSync(join(partitions, name), { recursive: true, force: true });
    }
  }
  function check() {
    if (!enabled || leaving || closing) throw new Error("The browser is closed.");
  }
  const load = async () => {
    check();
    return loaded ??= (async () => {
      loading = new AbortController();
      const via = await proxy(loading.signal);
      check();
      const its = createRequire(file)(file) as { openPages: typeof openPages };
      const orcaProfileId = existsSync(folder) ? saved() : randomUUID();
      mkdirSync(folder, { recursive: true });
      writeFileSync(profile, orcaProfileId);
      held.add(orcaProfileId);
      return here = await its.openPages({ window, folder, orcaProfileId, proxy: via, changed: () => changed(here?.list() ?? []) });
    })().catch((why: unknown) => { loaded = undefined; throw why; });
  };
  function stop(forget: boolean) {
    enabled = false;
    // A plugin close can arrive while quitting is already draining the browser.
    forgetting ||= forget;
    if (closing) return closing;
    loading?.abort();
    for (const job of running.values()) job.abort();
    return closing = (async () => {
      const pages = here ?? await loaded?.catch(() => undefined);
      here = undefined;
      changed([]);
      await pages?.close();
      if (forgetting) await pages?.forgetProfiles();
      loaded = undefined;
      if (forgetting) {
        for (const path of [folder, join(kept, "agent-browser-config.json")]) rmSync(path, { recursive: true, force: true });
        removeUnused();
      }
    })().finally(() => { closing = undefined; forgetting = false; });
  }
  function wrong(why: unknown): PageAnswer {
    const { code, message = String(why), data } = (why ?? {}) as { code?: unknown; message?: string; data?: unknown };
    return { wrong: { code: typeof code === "string" ? code : "browser_error", message, ...data !== undefined && { data } } };
  }

  return {
    enable() { removeUnused(existsSync(folder) ? saved() : undefined); enabled = true; },
    cancel(id: string) { running.get(id)?.abort(); },
    async run({ method, given, session, id, signal }: PageAsked): Promise<PageAnswer> {
      const job = new AbortController();
      if (id) running.set(id, job);
      try {
        const pages = await load();
        check();
        job.signal.throwIfAborted();
        if (signal) given[signal.at] = signal.nested ? { ...given[signal.at] as object, signal: job.signal } : job.signal;
        return { got: await pages.run(method, given, session) ?? null };
      } catch (why) { return wrong(why); }
      finally { if (id) running.delete(id); }
    },
    forget: () => stop(true),
    list: () => here?.list() ?? [],
    async open(workspace: string, to: string) { const pages = await load(); check(); return pages.open(workspace, to); },
    act: (page: string, does: PageDoes) => here?.act(page, does),
    show(page?: string, at?: Place) {
      const by = window()?.webContents.getZoomFactor() ?? 1, scaled = at && { x: Math.round(at.x * by), y: Math.round(at.y * by), width: Math.round(at.width * by), height: Math.round(at.height * by) };
      here?.show(page, scaled);
    },
    picture: (page: string) => here?.picture(page),
    through: (proxy: string) => here?.through(proxy),
    close() { leaving = true; return stop(false); },
  };
}
