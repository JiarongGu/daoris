// Runs in Electron for ./pages.test.mts, with a window that is never shown: an agent works in a page and the person goes on in it. Writes down what came of each.
const { app, BaseWindow, BrowserWindow, webContents } = require("electron"), { createServer } = require("node:http"), { join } = require("node:path"), { writeFileSync } = require("node:fs");
const [folder, into] = process.argv.slice(-2), sleep = ms => new Promise(done => setTimeout(done, ms));
app.setPath("userData", folder);
const shop = `<!doctype html><title>shop</title><label>Name <input id=name></label><button onclick="hello.textContent='Hello, '+document.all.name.value">Greet</button><p id=hello></p>
<a href="/two" target=_blank>Two</a><button id=ask onclick="answer.textContent=confirm('Really?')?'yes':'no'">Ask</button><p id=answer></p>`;
app.whenReady().then(async () => {
  const server = createServer(({ url }, answer) => { answer.setHeader("content-type", "text/html"); if (url === "/") answer.setHeader("set-cookie", "in=yes; Max-Age=9999"); answer.end(url === "/" ? shop : `<title>${url}</title>`); }).listen(0, "127.0.0.1");
  await new Promise(done => server.once("listening", done));
  const home = `http://127.0.0.1:${server.address().port}/`, window = new BrowserWindow({ show: false, width: 900, height: 700 });
  const pages = await require("../out/pages/pages.js").openPages({ window: () => window, folder: join(folder, "pages"), proxy: "", changed() {} }), run = (method, given) => pages.run(method, [given]);
  const { browserPageId: page } = await run("browserTabCreate", { url: home, worktree: "id:a" });
  const { snapshot } = await run("browserSnapshot", { page }), ref = name => `@${new RegExp(`"${name}"[^\\n]*ref=(e\\d+)`).exec(snapshot)[1]}`;
  await run("browserFill", { page, element: ref("Name"), value: "Ann" });
  await run("browserClick", { page, element: ref("Greet") });
  const said = (await run("browserGet", { page, what: "text", selector: "#hello" })).text;
  await run("browserClick", { page, element: ref("Two") });
  const listed = (await run("browserTabList", { worktree: "id:a" })).tabs.map(({ title }) => title), elsewhere = (await run("browserTabList", { worktree: "id:b" })).tabs.length;
  const picture = (await run("browserScreenshot", { page })).data.length > 1000, stale = await run("browserClick", { page, element: "@e99" }).catch(({ code }) => code);
  const led = pages.list().map(({ title, isAgentAt }) => [title, isAgentAt]);

  // The person has one of their own, and it asks them something.
  const own = await pages.open("b", home);
  await sleep(500);
  pages.show(own, { x: 0, y: 0, width: 600, height: 500 });
  const its = webContents.getAllWebContents().filter(one => one.getURL() === home).sort((one, other) => other.id - one.id)[0], { cookies: jar } = its.session;
  // A window that is not shown takes no mouse. The page is held up until it is answered, and this with it.
  void its.executeJavaScript("document.querySelector('#ask').click()", true);
  await sleep(300);
  const asks = pages.list().at(-1).asks;
  await pages.act(own, { is: "answer", yes: true });
  await sleep(100);
  const answered = await its.executeJavaScript("answer.textContent"), cookies = (await jar.get({})).length;
  await pages.clear();
  const left = [pages.list().length, (await jar.get({})).length, BaseWindow.getAllWindows().length], again = await pages.open("a", home);
  writeFileSync(into, JSON.stringify({ said, listed, elsewhere, picture, stale, led, asks, answered, cookies, left, again: typeof again }));
  await pages.close();
  app.exit(0);
}).catch(error => { writeFileSync(into, JSON.stringify({ error: error.stack })); app.exit(1); });
