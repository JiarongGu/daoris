// Runs in Electron for ./pages.test.mts, with a window that is never shown: an agent works in a page and the person goes on in it. Writes down what came of each.
const { app, BaseWindow, BrowserWindow, webContents } = require("electron"), { createServer } = require("node:http"), { join } = require("node:path"), { existsSync, writeFileSync } = require("node:fs");
const [folder, into] = process.argv.slice(-2);
app.setPath("userData", folder);
app.setPath("downloads", folder);
const shop = `<!doctype html><title>shop</title><label>Name <input id=name></label><button onclick="hello.textContent='Hello, '+document.all.name.value">Greet</button><p id=hello></p>
<a href="/two" target=_blank>Two</a><a href="/list.csv">List</a><button id=ask onclick="answer.textContent=confirm('Really?')?'yes':'no'">Ask</button><p id=answer></p>`;
app.whenReady().then(async () => {
  const server = createServer(({ url }, answer) => { answer.setHeader("content-type", "text/html"); if (url === "/") answer.setHeader("set-cookie", "in=yes; Max-Age=9999"); if (url === "/list.csv") answer.setHeader("content-disposition", "attachment"); answer.end(url === "/" ? shop : `<title>${url}</title>`); }).listen(0, "127.0.0.1");
  await new Promise(done => server.once("listening", done));
  const home = `http://127.0.0.1:${server.address().port}/`, window = new BrowserWindow({ show: false, width: 900, height: 700 });
  const assert = require("node:assert/strict"), { holdPages } = await import("../src/main/pages.ts");
  app.getAppPath = () => join(__dirname, "..");
  const session = require("node:crypto").randomUUID();
  const pages = holdPages({ window: () => window, kept: folder, proxy: async () => "", changed() {} }), run = async (method, ...given) => {
    const answer = await pages.run({ method, given, session });
    if (answer.wrong) throw Object.assign(new Error(answer.wrong.message), answer.wrong);
    return answer.got;
  };
  pages.enable();
  const { browserPageId: page } = await run("browserTabCreate", { url: home, worktree: "id:a" });
  const { snapshot } = await run("browserSnapshot", { page }), ref = name => `@${new RegExp(`"${name}"[^\\n]*ref=(e\\d+)`).exec(snapshot)[1]}`;
  await run("browserFill", { page, element: ref("Name"), value: "Ann" });
  await run("browserClick", { page, element: ref("Greet") });
  const said = (await run("browserGet", { page, what: "text", selector: "#hello" })).text;
  await run("browserClick", { page, element: ref("Two") });
  const listed = (await run("browserTabList", { worktree: "id:a" })).tabs.map(({ title }) => title), elsewhere = (await run("browserTabList", { worktree: "id:b" })).tabs.length;
  const picture = (await run("browserScreenshot", { page })).data.length > 1000, stale = await run("browserClick", { page, element: "@e99" }).catch(({ code }) => code);
  const led = pages.list().map(({ title, isAgentAt }) => [title, isAgentAt]);
  assert.equal(pages.list().find(one => one.id === page).session, session);

  // Whoever clicks on a file is told where it goes, and so is the window once it is there.
  const saved = Promise.withResolvers(), hear = window.webContents.send.bind(window.webContents);
  window.webContents.send = (channel, ...args) => { if (channel === "browser:download-finished") saved.resolve(args[0]); return hear(channel, ...args); };
  const goes = (await run("browserClick", { page, element: ref("List") })).effects.downloads[0].filename, { status, savePath } = await saved.promise;
  assert.deepEqual([goes, status, savePath, existsSync(savePath)], [join(folder, "list.csv"), "completed", join(folder, "list.csv"), true]);
  window.webContents.send = hear;

  // The person has one of their own, and it asks them something.
  await pages.open("b", home + "other");
  const own = await pages.open("b", home);
  pages.show(own, { x: 0, y: 0, width: 600, height: 500 });
  assert.equal((await run("browserGet", { worktree: "id:b", what: "text", selector: "#ask" })).text, "Ask");
  const its = webContents.getAllWebContents().filter(one => one.getURL() === home).sort((one, other) => other.id - one.id)[0], { cookies: jar } = its.session;
  // A window that is not shown takes no mouse. The page is held up until it is answered, and this with it.
  const send = window.webContents.send.bind(window.webContents);
  let question = Promise.withResolvers();
  window.webContents.send = (channel, ...args) => {
    if (channel === "browser:page-prompt-requested") question.resolve(args[0]);
    return send(channel, ...args);
  };
  const asking = its.executeJavaScript("confirm('Really?'); document.querySelector('#ask').click()", true);
  const first = await question.promise;
  question = Promise.withResolvers();
  await run("browserDialogDismiss", { page: own });
  const { requestId, details: { type: kind, message: text } } = await question.promise, asks = { kind, text };
  const answer = (requestId, accept) => pages.act(own, { is: "answer", requestId, answer: { accept, promptText: "" } });
  await answer(first.requestId, false);
  await answer(requestId, true);
  await asking;
  const answered = await its.executeJavaScript("answer.textContent"), cookies = (await jar.get({})).length;
  // Hold the page queue until a later operation has been canceled across the window boundary.
  const started = new Promise(done => its.once("page-title-updated", done));
  const busy = run("browserEval", { page: own, expression: "new Promise(done => { window.finish = done; document.title = 'Busy' })" });
  await started;
  const queued = pages.run({ id: "next", method: "browserEval", given: [{ page: own, expression: "document.title = 'Late'" }, null], signal: { at: 1, nested: false } });
  await new Promise(done => setImmediate(done));
  pages.cancel("next");
  await its.executeJavaScript("finish(1)");
  await busy;
  assert.ok((await queued).wrong);
  assert.equal(its.getTitle(), "Busy");
  const late = run("browserTabCreate", { worktree: "id:a", url: home + "late" }).catch(() => {});
  await pages.forget();
  await late;
  const left = [pages.list().length, (await jar.get({})).length, BaseWindow.getAllWindows().length];
  await assert.rejects(pages.open("a", home));
  pages.enable();
  const again = await pages.open("a", home);
  assert.ok((await run("browserSnapshot", { page: again })).snapshot.includes("Greet"));
  await Promise.all([pages.close(), pages.forget()]);
  assert.equal(existsSync(join(folder, "pages")), false);
  writeFileSync(into, JSON.stringify({ said, listed, elsewhere, picture, stale, led, asks, answered, cookies, left, again: typeof again }));
  app.exit(0);
}).catch(error => { writeFileSync(into, JSON.stringify({ error: error.stack })); app.exit(1); });
