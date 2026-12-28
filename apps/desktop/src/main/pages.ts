// The pages of the web that somebody at work here has open. What they are drawn and worked with is large, and most windows never want it: it is loaded with the
// first page, from a file of its own, and what it keeps goes as soon as nobody is to have any.
import { app, type BrowserWindow } from "electron";
import { existsSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { PageAnswer, PageAsked } from "@daoris/refs/orca";
import type { Page, PageDoes, Place } from "../bridge.ts";
import type { openPages, Pages } from "../pages/index.ts";

type Options = { window(): BrowserWindow | undefined; kept: string; /** The proxy that the person has set. */ proxy(): Promise<string>; changed(pages: readonly Page[]): void };

export function holdPages({ window, kept, proxy, changed }: Options) {
  let loaded: Promise<Pages> | undefined, here: Pages | undefined;
  const folder = join(kept, "pages"), file = join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), "out"), "pages", "pages.js");
  const load = () => loaded ??= (async () => {
    const its = createRequire(__filename)(file) as { openPages: typeof openPages };
    return here = await its.openPages({ window, folder, proxy: await proxy(), changed: () => changed(here?.list() ?? []) });
  })().catch((why: unknown) => { loaded = undefined; throw why; });
  const wrong = (why: unknown): PageAnswer => { const { code = "browser_error", message = String(why), data } = why as { code?: string; message?: string; data?: unknown }; return { wrong: { code, message, ...data !== undefined && { data } } }; };

  return {
    /** What an agent wants done with one. */
    run: async ({ method, given }: PageAsked): Promise<PageAnswer> => { try { return { got: await (await load()).run(method, given) ?? null }; } catch (why) { return wrong(why); } },
    /** Closes all, and keeps nothing of them. Electron holds on to its files for as long as it runs. No sign-in, address or page is in them by then, only the names of
     *  sites in what it keeps of connections, and they go at the next start. */
    async forget() {
      if (loaded) await (await loaded).clear();
      for (const path of [join(kept, "Partitions", "orca-browser"), folder, join(kept, "agent-browser-config.json")]) if (existsSync(path)) try { rmSync(path, { recursive: true, force: true }); } catch (why) { if (!here) throw why; }
    },
    list: () => here?.list() ?? [],
    open: async (workspace: string, to: string) => (await load()).open(workspace, to),
    act: (page: string, does: PageDoes) => here?.act(page, does),
    show(page?: string, at?: Place) {
      const by = window()?.webContents.getZoomFactor() ?? 1, scaled = at && { x: Math.round(at.x * by), y: Math.round(at.y * by), width: Math.round(at.width * by), height: Math.round(at.height * by) };
      here?.show(page, scaled);
    },
    picture: (page: string) => here?.picture(page),
    through: (proxy: string) => here?.through(proxy),
    close: () => here?.close(),
  };
}
