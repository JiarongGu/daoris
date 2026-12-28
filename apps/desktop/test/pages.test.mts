// The pages of the web as they are bundled, in Electron itself: nothing else would tell that Orca's browser has another shape than the types say. Electron is only there
// once it was fetched for a window, and without it this says so.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { buildPages } from "@daoris/refs/build";

const root = join(import.meta.dirname, "../../.."), program = join(root, "node_modules/electron/dist", process.platform === "win32" ? "electron.exe" : "electron"), folder = join(root, "_fixtures/pages-test");
test("an agent works in a page, the person goes on in one, and nothing of either is kept once all are to go", { skip: existsSync(program) ? false : "Electron was not fetched here: npm run package -w @daoris/desktop does" }, async () => {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  await buildPages({ entry: join(import.meta.dirname, "../src/pages/index.ts"), outdir: join(import.meta.dirname, "../out/pages") });
  const into = join(folder, "came.json"), { stderr } = spawnSync(program, [join(import.meta.dirname, "pages.main.cjs"), join(folder, "data"), into], { encoding: "utf8", timeout: 60_000, windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined, TEMP: folder, TMP: folder } });
  assert.ok(existsSync(into), stderr);
  const { error, led, asks, ...came } = JSON.parse(readFileSync(into, "utf8"));
  assert.equal(error, undefined);
  assert.deepEqual(led, [["shop", true], ["/two", false]]);
  assert.deepEqual([asks.kind, asks.text], ["confirm", "Really?"]);
  assert.deepEqual(came, { said: "Hello, Ann", listed: ["shop", "/two"], elsewhere: 0, picture: true, stale: "browser_stale_ref", answered: "yes", cookies: 1, left: [0, 0, 1], again: "string" });
});
