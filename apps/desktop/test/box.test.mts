// Choosing a model in the box to speak in, as a person does it, while the lists change under them. In a browser, with this in the host's place.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import ready from "@daoris/ui/browser";
import type { Browser, Page } from "playwright";
import { build, type Rollup } from "vite";

type Listed = { id: string; label: string; efforts?: { id: string; label: string }[]; defaultEffort?: string };
const levels = (...ids: string[]) => ids.map(id => ({ id, label: id }));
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

/** Opens the box for somebody who runs on `model` of Claude's, or of the maker named, with these lists, where the agent at work thinks as hard as `standing`. How hard another can think is said `once` that is over. */
async function open({ lists, maker = "claude", model, effort, standing, busy = false, withThem = [maker], signedIn = [], once }: { lists: Record<string, Listed[]>; maker?: string; model: string; effort?: string; standing?: string; busy?: boolean; /** The makers of the companions there are. */ withThem?: string[]; signedIn?: string[]; once?: Promise<unknown> }) {
  const page = await browser.newPage({ locale: "zh-CN", viewport: { width: 1200, height: 800 } }), chosen: object[] = [], asked: object[] = [], accounts = (lapsed = false) => signedIn.map(agent => ({ agent, accounts: [{ accountId: agent, email: agent, selected: true, needsSignIn: lapsed }] }));
  page.setDefaultTimeout(10_000);
  // A page of its own, as drafts are kept by address.
  await page.route("http://box.invalid/", route => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
  await page.goto("http://box.invalid/");
  await page.exposeFunction("chose", (choice: object) => void chosen.push(choice));
  await page.exposeFunction("answer", async (name: string, params: { agent: string; model?: string }) => {
    if (name === "companion.list") return withThem.map(maker => ({ id: maker, name: maker, maker, nature: "", chats: [], elsewhere: {} }));
    if (name === "plugin.list") return [];
    if (name === "project.list") return { projects: [] };
    if (name === "orca.call") return { groups: [] };
    if (name === "makers.list") return Object.keys(lists).map(agent => ({ agent, name: agent, permissions: [], accounts: signedIn.includes(agent) }));
    if (name === "accounts.subscribe") return accounts();
    if (name !== "makers.models") return {};
    asked.push(params);
    // One whose levels are not listed has them from when it is asked about.
    const one = lists[params.agent]!.find(({ id }) => id === params.model);
    if (one) { await once; one.efforts ??= levels("medium", "low"); }
    return { models: lists[params.agent] };
  });
  await page.evaluate(({ busy, ...run }) => {
    const told = window as unknown as Record<string, any>;
    Object.assign(window, { run, busy, daoris: { host: { state: async () => ({ phase: "ready" }), call: told.answer, onNotice: (hear: unknown) => { told.notice = hear; }, onState() {} }, pages: { onChanged() {}, list: async () => [] } } });
  }, { maker, model, effort, standing, busy });
  await page.addStyleTag({ content: style });
  await page.addScriptTag({ type: "module", content: script });
  return { page, chosen, asked, lapse: () => page.evaluate(makers => (window as any).notice("accounts.event", { makers }), accounts(true)) };
}
const look = async (page: Page) => { await page.getByRole("button", { name: /^模型：/ }).click(); return page.getByRole("searchbox"); };

// Whatever is done to the one that is lit is done to that one, and is pointing at it as much as a click is.
const ways: Record<string, (page: Page) => Promise<unknown>> = {
  "clicked on": page => page.getByRole("option", { name: /Sonnet Pro/ }).click(),
  "moved the mouse onto": page => page.getByRole("option", { name: /Sonnet Pro/ }).hover(),
  "went to by the keys": async page => { for (const key of ["ArrowDown", "ArrowUp"]) await page.getByRole("searchbox").press(key); },
  "had think harder, by the keys": page => page.getByRole("searchbox").press("Control+ArrowUp"),
  "had think harder, beside the list": page => page.getByRole("radio", { name: "高" }).click(),
};
for (const [way, act] of Object.entries(ways)) test(`a model that somebody ${way} and that is gone from what they searched for leaves nothing chosen, though it is the one in use`, async () => {
  const lists: Record<string, Listed[]> = { claude: [{ id: "sonnet", label: "Sonnet Pro", efforts: levels("low", "high") }], codex: [{ id: "code-pro", label: "Code Pro" }] }, { page, chosen } = await open({ lists, model: "sonnet", withThem: ["claude", "codex"] });
  const search = await look(page), options = page.getByRole("option");
  await search.fill("pro");
  await options.filter({ hasText: "Sonnet Pro" }).waitFor();
  await act(page);
  // It is still in the list, by the name that is made of its id.
  lists.claude = [{ id: "small", label: "Small" }];
  await page.getByRole("button", { name: "重新读取有哪些模型" }).click();
  await options.filter({ hasText: "Sonnet Pro" }).waitFor({ state: "detached" });
  await search.focus();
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
  await page.getByRole("option", { name: "中" }).waitFor();
  await page.keyboard.press("Escape");
  await look(page);
  await page.getByRole("option", { name: /Two/ }).click();
  await page.getByRole("radio", { name: "中" }).waitFor();
  assert.deepEqual(asked.filter(params => "model" in params), ["one", "two"].map(model => ({ agent: "copilot", model })));
});

test("where a model turns out not to think as hard as was chosen it thinks as it does by itself, and one that is known to is given the hardest it has below that", async () => {
  const lists = () => ({ copilot: [{ id: "one", label: "One", efforts: levels("high", "low") }, { id: "two", label: "Two", defaultEffort: "low" }] }), at = { maker: "copilot", model: "one", effort: "high" };
  const { promise, resolve } = Promise.withResolvers<void>(), early = await open({ ...at, lists: lists(), once: promise });
  await look(early.page);
  await early.page.getByRole("option", { name: /Two/ }).dblclick();
  await early.page.getByRole("button", { name: "推理强度：高" }).waitFor();
  resolve();
  await early.page.getByRole("button", { name: "推理强度：低" }).waitFor();
  // What the person chose is kept, for a model that does think so hard.
  assert.deepEqual(early.chosen, [{ maker: "copilot", model: "two", effort: "high" }]);

  const late = await open({ ...at, lists: lists() }), search = await look(late.page);
  await late.page.getByRole("option", { name: /Two/ }).click();
  await late.page.getByText("这个模型最高支持中").waitFor();
  await search.press("Enter");
  await search.waitFor({ state: "detached" });
  assert.deepEqual(late.chosen, [{ maker: "copilot", model: "two", effort: "medium" }]);
  // One that has a harder level and lacks this one is not said to be at its limit.
  await look(late.page);
  await late.page.getByRole("option", { name: /One/ }).click();
  await late.page.getByText("没有“中”这一档，改用低").waitFor();
});

test("going back to how hard a model thinks by itself asks for that level, in the list of models as under the box, and is not offered where nobody knows it", async () => {
  const model = { id: "one", label: "One", efforts: levels("low", "high") }, at = { maker: "codex", model: "one", effort: "high" };
  const known = await open({ ...at, lists: { codex: [{ ...model, defaultEffort: "low" }] } });
  await look(known.page);
  await known.page.getByRole("radio", { name: "默认" }).click();
  await known.page.getByText("默认是低").waitFor();
  await known.page.getByRole("button", { name: "使用 One" }).click();
  await known.page.getByRole("button", { name: "推理强度：低" }).click();
  await known.page.getByRole("option", { name: /^默认/ }).click();
  assert.deepEqual(known.chosen, [{ ...at, effort: "low" }, { ...at, effort: "low" }]);

  const unknown = await open({ ...at, lists: { codex: [model] } });
  await look(unknown.page);
  await unknown.page.getByRole("radio", { name: "高" }).waitFor();
  assert.equal(await unknown.page.getByRole("radio", { name: "默认" }).count(), 0);
});

test("where nobody knows how hard a model thinks by itself the level its agent is at stands in for that, whoever was chosen meanwhile, and also where the model is listed no more", async () => {
  const both = levels("low", "high"), at = { model: "one", effort: "high", standing: "high" };
  const { page, chosen } = await open({ ...at, lists: { claude: [{ id: "one", label: "One", efforts: both }], codex: [{ id: "two", label: "Two", efforts: both, defaultEffort: "low" }] }, withThem: ["claude", "codex"] });
  for (const name of [/Two/, /One/]) {
    const search = await look(page);
    await page.getByRole("option", { name }).click();
    if (name.test("One")) assert.deepEqual([await page.getByRole("radio", { name: "高" }).getAttribute("aria-checked"), await page.getByRole("radio", { name: "默认" }).count()], ["true", 0]);
    await search.press("Enter");
    await search.waitFor({ state: "detached" });
  }
  assert.deepEqual(chosen.at(-1), { maker: "claude", model: "one", effort: "high" });

  const gone = await open({ ...at, lists: { claude: [{ id: "other", label: "Other", efforts: both }] } }), search = await look(gone.page), level = gone.page.getByRole("textbox", { name: "推理强度" });
  await level.fill("");
  assert.equal(await level.getAttribute("placeholder"), "高");
  await level.press("Enter");
  await search.waitFor({ state: "detached" });
  assert.deepEqual(gone.chosen, []);
});

test("the level that is lit is the one that is handed over, also where the model has not the one that was asked for and nobody can say how it compares", async () => {
  for (const [asked, shown, given, said] of [["medium", "低", "low", "没有“中”这一档，改用低"], ["narrow", "高", "high", "没有“narrow”这一档，改用高"]] as const) {
    const { page, chosen } = await open({ lists: { claude: [{ id: "other", label: "Other", efforts: levels("low", "high") }] }, model: "one", effort: "high", standing: "high" }), search = await look(page);
    await page.getByRole("textbox", { name: "推理强度" }).fill(asked);
    await page.getByRole("option", { name: /Other/ }).click();
    await page.getByText(said).waitFor();
    assert.equal(await page.getByRole("radio", { name: shown }).getAttribute("aria-checked"), "true");
    await search.press("Enter");
    await search.waitFor({ state: "detached" });
    assert.deepEqual(chosen, [{ maker: "claude", model: "other", effort: given }]);
  }
});

test("while a turn goes on, what it runs on is told from what was chosen for the next, also where that is listed no more", async () => {
  const { page } = await open({ lists: { claude: [{ id: "other", label: "Other" }], codex: [{ id: "two", label: "Two" }] }, model: "one", withThem: ["claude", "codex"], busy: true }), search = await look(page);
  await page.getByRole("option", { name: /Two/ }).click();
  await search.press("Enter");
  await search.waitFor({ state: "detached" });
  await page.getByRole("button", { name: "模型：One · claude、之后换成 Two · codex" }).waitFor();
  await look(page);
  const options = page.getByRole("option");
  await options.filter({ hasText: "Other" }).waitFor();
  await options.filter({ hasText: "正在用" }).first().waitFor();
  assert.match((await options.filter({ hasText: "正在用" }).allTextContents()).join(), /^One\b[^,]*$/);
  assert.match(await options.and(page.locator("[aria-selected=true]")).textContent() ?? "", /^Two/);
});

test("words that were chosen from their end are so still after the list of models was opened", async () => {
  const { page } = await open({ lists: { claude: [{ id: "one", label: "One" }] }, model: "one" }), words = page.locator("[contenteditable=true]");
  await words.click();
  await page.keyboard.type("abcd");
  for (const key of ["ArrowLeft", "Shift+ArrowLeft", "Shift+ArrowLeft"]) await page.keyboard.press(key);
  const search = await look(page);
  await search.press("Escape");
  await search.waitFor({ state: "detached" });
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.type("X");
  assert.equal(await words.innerText(), "abXd");
});

test("after the list of models was opened one goes on writing where one was, and somebody can be called", async () => {
  const { page } = await open({ lists: { claude: [{ id: "one", label: "One" }] }, model: "one" }), words = page.locator("[contenteditable=true]");
  await words.click();
  await page.keyboard.type("draft");
  await page.keyboard.press("ArrowLeft");
  const search = await look(page);
  await search.press("Escape");
  await search.waitFor({ state: "detached" });
  await page.keyboard.type("X");
  assert.equal(await words.innerText(), "drafXt");
  await page.keyboard.type(" @");
  await page.getByRole("option", { name: "Zoe" }).waitFor();
});

test("under the box it is said whose model it is, where two makers have one of the same name", async () => {
  const lists = { claude: [{ id: "shared", label: "Shared" }], codex: [{ id: "shared", label: "Shared" }] };
  for (const maker of ["claude", "codex"]) {
    const { page } = await open({ lists, maker, model: "shared" });
    const chip = page.getByRole("button", { name: `模型：Shared · ${maker}` });
    await chip.waitFor();
    // In words, for the eye too: several makers begin with the same letter, and not everybody tells colours apart.
    assert.equal((await chip.innerText()).replace(/\s+/g, " "), `Shared ${maker}`);
  }
});
