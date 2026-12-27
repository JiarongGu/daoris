// Choosing a model in the box to speak in, as a person does it, while the lists change under them. In a browser, with this in the host's place.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import ready from "@daoris/ui/browser";
import type { Browser, Page } from "playwright";
import { build, type Rollup } from "vite";

type Listed = { id: string; label: string; efforts?: { id: string; label: string }[] };
const levels = ["low", "high"].map(id => ({ id, label: id }));
let browser: Browser, script = "", style = "";
before(async () => {
  ready();
  browser = await (await import("playwright")).chromium.launch();
  const { output } = await build({
    root: `${import.meta.dirname}/..`, configFile: false, logLevel: "error", esbuild: { tsconfigRaw: JSON.stringify({ compilerOptions: { jsx: "react-jsx", target: "ESNext" } }) },
    build: { write: false, minify: false, cssCodeSplit: false, rollupOptions: { input: `${import.meta.dirname}/box.tsx`, output: { inlineDynamicImports: true } } },
  }) as Rollup.RollupOutput;
  for (const file of output) if (file.type === "chunk") script += file.code; else if (file.fileName.endsWith(".css")) style += file.source;
});
after(() => browser?.close());

/** Opens the box for somebody who runs on `model` of Claude's, or of the maker named, with these lists. */
async function open({ lists, maker = "claude", model, roles = [maker], signedIn = [] }: { lists: Record<string, Listed[]>; maker?: string; model: string; roles?: string[]; signedIn?: string[] }) {
  const page = await browser.newPage({ locale: "zh-CN", viewport: { width: 1200, height: 800 } }), chosen: object[] = [], asked: object[] = [], accounts = (lapsed = false) => signedIn.map(agent => ({ agent, accounts: [{ accountId: agent, email: agent, selected: true, needsSignIn: lapsed }] }));
  page.setDefaultTimeout(10_000);
  await page.exposeFunction("chose", (choice: object) => void chosen.push(choice));
  await page.exposeFunction("answer", (name: string, params: { agent: string; model?: string }) => {
    if (name === "cast.list") return { companions: [], projects: [], rooms: [], roles: roles.map((maker, id) => ({ id, maker })) };
    if (name === "makers.list") return Object.keys(lists).map(agent => ({ agent, name: agent, permissions: [] }));
    if (name === "accounts.subscribe") return accounts();
    if (name !== "agentSession.modelCatalog") return { waiting: [] };
    asked.push(params);
    // One whose levels are not listed has them from when it is asked about.
    const one = lists[params.agent]!.find(({ id }) => id === params.model);
    if (one) one.efforts = levels;
    return { models: lists[params.agent] };
  });
  await page.evaluate(run => {
    const told = window as unknown as Record<string, any>;
    Object.assign(window, { run, daoris: { host: { state: async () => ({ phase: "ready" }), call: told.answer, onNotice: (hear: unknown) => { told.notice = hear; }, onState() {} } } });
  }, { maker, model });
  await page.addStyleTag({ content: style });
  await page.addScriptTag({ type: "module", content: script });
  return { page, chosen, asked, lapse: () => page.evaluate(makers => (window as any).notice("accounts.event", { makers }), accounts(true)) };
}
const look = async (page: Page) => { await page.getByRole("button", { name: /^模型：/ }).click(); return page.getByRole("searchbox"); };

test("a model somebody pointed at that is gone from what they searched for leaves nothing chosen, though it is the one in use", async () => {
  const lists: Record<string, Listed[]> = { claude: [{ id: "sonnet", label: "Sonnet Pro" }], codex: [{ id: "code-pro", label: "Code Pro" }] }, { page, chosen } = await open({ lists, model: "sonnet", roles: ["claude", "codex"] });
  const search = await look(page), options = page.getByRole("option");
  await search.fill("pro");
  await options.filter({ hasText: "Sonnet Pro" }).click();
  // It is still in the list, by the name that is made of its id.
  lists.claude = [{ id: "small", label: "Small" }];
  await page.getByRole("button", { name: "重新读取有哪些模型" }).click();
  await options.filter({ hasText: "Sonnet Pro" }).waitFor({ state: "detached" });
  await search.press("Enter");
  assert.deepEqual([await options.count(), await options.and(page.locator("[aria-selected=true]")).count(), chosen], [1, 0, []]);
  await search.press("ArrowDown");
  await search.press("Enter");
  await search.waitFor({ state: "detached" });
  assert.deepEqual(chosen, [{ maker: "codex", model: "code-pro", effort: undefined }]);
});

test("where the maker that is looked at goes, the others are there", async () => {
  const { page, lapse } = await open({ lists: { claude: [{ id: "opus", label: "Opus" }], codex: [{ id: "code-pro", label: "Code Pro" }] }, model: "opus", signedIn: ["codex"] });
  await look(page);
  await page.getByRole("radio", { name: /codex/ }).click();
  await page.getByRole("option", { name: /Code Pro/ }).waitFor();
  await lapse();
  await page.getByRole("option", { name: /Opus/ }).waitFor();
  assert.equal(await page.getByRole("button", { name: "重新读取有哪些模型" }).count(), 1);
});

test("how hard a model can think is asked where its maker did not say, of the one in use and of the one looked at, once each", async () => {
  const { page, asked } = await open({ lists: { copilot: [{ id: "one", label: "One" }, { id: "two", label: "Two" }] }, maker: "copilot", model: "one" });
  await page.getByRole("button", { name: /推理强度/ }).click();
  await page.getByRole("option", { name: "高" }).waitFor();
  await page.keyboard.press("Escape");
  await look(page);
  await page.getByRole("option", { name: /Two/ }).click();
  await page.getByRole("radio", { name: "高" }).waitFor();
  assert.deepEqual(asked.filter(params => "model" in params), ["one", "two"].map(model => ({ agent: "copilot", model })));
});
