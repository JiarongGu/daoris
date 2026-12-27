// A room and the conversations its work is in, put together as the one conversation a person reads.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";
import type { ConversationEntry } from "@daoris/ui/conversation";
import type { Item, ItemBody } from "@daoris/refs/orca";

const vite = await createServer({ root: `${import.meta.dirname}/..`, configFile: false, logLevel: "error", server: { middlewareMode: true, watch: null, hmr: false }, appType: "custom", optimizeDeps: { noDiscovery: true }, esbuild: { tsconfigRaw: "{}" } });
after(() => vite.close());
// The page's store listens to the host as soon as it is loaded.
let notify: (name: string, params: object) => void, stands: (state: object) => void;
const host = { onNotice(hear: typeof notify) { notify = hear; }, onState(hear: typeof stands) { stands = hear; }, state: () => new Promise(() => {}), call: async (_name: string, _params?: any): Promise<any> => ({}) }, stored: Record<string, string> = {};
Object.assign(globalThis, { document: { documentElement: { lang: "en" } }, window: { daoris: { host } }, localStorage: { getItem: (name: string) => stored[name] ?? null, setItem: (name: string, value: string) => { stored[name] = value; } } });
const load = (name: string) => vite.ssrLoadModule(`/src/renderer/src/core/${name}.ts`);
const { entriesOf } = await load("talk"), { madeIn } = await load("results"), { stepsIn } = await load("steps"), { givenTo } = await load("calls"), { levelOf, runsOf } = await load("running");

const PERSON = 1, WRITER = 2, CHECKER = 3;
const seats = [{ id: WRITER, name: "Writer", role: 8, session: "w" }, { id: CHECKER, name: "Checker", role: 9, session: "c" }];
const people = { me: { id: "me", name: "You", kind: "person" }, seat: ({ id, name, maker }: { id: number; name: string; maker?: string }) => (known[`${id}/${maker}`] ??= { id: `${id}`, name, maker }) }, known: Record<string, object> = {};
const moved = { said: (n: number) => `${n} said`, steps: (n: number) => `${n} steps`, out: (n: number) => `${n} out`, unknown: (n: number) => `${n} unknown`, shortened: (cut: number, left: number) => `${cut} cut ${left} left`, lost: (n: number) => `${n} lost`, file: "as it was", along: (n: number) => `about ${n}` };
const say = { moved, cast: { permissions: { ask: ["Asks every time"] } }, talk: { notes: [], switched: (from: string, to: string) => `${from} -> ${to}`, facts: { input: "in", cached: "cached", output: "out" }, fromNext: (mode: string) => `From your next words: ${mode}`, noAuto: (maker: string) => `${maker} asks every time`, leftToYou: "Left to you.", unheard: (n: number) => `${n} unheard`, why: { "Not ended.": "It is still there." } }, run: { efforts: { high: "High" } }, leave: { line: { command: (what: string) => `Run ${what}`, edit: (what: string) => `Change ${what}`, read: (what: string) => `Read ${what}` }, answers: { Allow: "Yes" } } };

let sequence = 0;
/** A row in a turn of the agent's. The turn's own row comes with its first. */
const row = (turn: string, observedAt: number, body: ItemBody): Item => ({ itemId: `${turn}-${++sequence}`, revision: 1, sequence, observedAt, turnScope: { turnItemId: turn }, body }) as unknown as Item;
const turn = (id: string, startedAt: number, state = "completed") => ({ itemId: id, revision: 1, sequence: ++sequence, observedAt: startedAt, body: { kind: "turn", state, startedAt } }) as unknown as Item;
const words = (text: string) => ({ kind: "message", role: "assistant", blocks: [{ type: "text", text }] }) as unknown as ItemBody;
const write = (state: string) => ({ kind: "tool-call", name: "Write", input: { file_path: "D:\\work\\notice.md", content: "Water off on Saturday." }, state }) as unknown as ItemBody;
const question = (state: string, choice?: string) => ({ kind: "question", question: "When?", options: [{ id: "sat", label: "Saturday" }], resolution: { state, ...choice && { answers: [{ questionId: "q1", optionIds: [choice] }] } } }) as unknown as ItemBody;
const leave = { kind: "approval", title: "Allow Write?", options: [{ id: "yes", label: "Allow", intent: "allow_once" }], resolution: { state: "resolved", selectedOptionId: "yes" } } as unknown as ItemBody;
const line = (seq: number, at: number, from: number, text: string, more = {}) => ({ seq, at, from, text, ...more });

/** What a person reads, each thing in a word or two. */
const told = (entries: ConversationEntry[]) => entries.map(entry =>
  entry.kind === "message" ? `${entry.message.from.name}: ${entry.message.text}${entry.message.state === "streaming" ? "…" : ""}`
    : entry.kind === "work" ? `${entry.work.from!.name} ${entry.work.calls.map(({ kind, target }) => `${kind} ${target}`).join(", ")}`
    : entry.kind === "handoff" && entry.handoff.relay ? `${entry.handoff.from.maker} to ${entry.handoff.to.maker}, ${entry.handoff.title}: ${entry.handoff.items!.map(({ label }) => label).join(", ")}` : entry.kind === "handoff" ? `${entry.handoff.from.name} asks ${entry.handoff.to.name}: ${entry.handoff.title} -> ${entry.handoff.outcome}`
    : entry.kind === "question" ? `answered ${entry.question.answer?.options}` : entry.kind === "turn" ? `${entry.turn.from!.name} ${entry.turn.state}${entry.turn.error ? `: ${entry.turn.error}` : ""}` : entry.kind === "step" ? entry.title : entry.kind);
const read = (talk: object, sessions: object, writing = {}, spent = {}): ConversationEntry[] => entriesOf({ spent, talk: { seats, said: [], asked: [], ...talk }, folder: "D:/work", sessions, writing, person: PERSON, people, say });

test("work that was cut off and taken up again reads as one, with the question answered once and the check where it was asked for", () => {
  const said = [line(10, 100, PERSON, "Write a notice.", { to: [WRITER] }), line(20, 900, WRITER, "It is done.")];
  const asks = row("b", 400, leave), asked = [{ seq: 15, at: 400, from: WRITER, to: CHECKER, text: "Allow Write?", leave: { tool: "Write", file: "D:\\work\\notice.md" }, mark: asks.itemId, answer: "Allow\nIt can be undone.", until: 500 }];
  const entries = read({ said, asked }, {
    w: [turn("a", 110, "interrupted"), row("a", 120, words("Let me see.")), row("a", 130, question("cancelled")), turn("b", 300), row("b", 310, question("resolved", "sat")), row("b", 390, write("completed")), asks, row("b", 800, words("It is done."))],
    c: [turn("k", 410), row("k", 420, { kind: "tool-call", name: "Read", input: { file_path: "D:\\work\\rules.md" }, state: "completed" } as unknown as ItemBody), row("k", 430, words("Allow\nIt can be undone."))],
  });
  assert.deepEqual(told(entries), [
    "You: Write a notice.", "Writer: Let me see.", "answered sat", "Writer edit notice.md", "Writer asks Checker: Change notice.md -> Yes\nIt can be undone.", "Checker read rules.md", "Writer: It is done.", "Writer done",
  ]);
  const { items } = madeIn("4", entries);
  assert.deepEqual(items.filter(({ place }: { place?: string }) => place).map(({ kind, title, turn }: { kind: string; title: string; turn: string }) => [kind, title, turn]), [["document", "notice.md", "said-10"]]);
});

test("the person's words stand where they were said, and two at work are not mixed up", () => {
  const said = [line(10, 100, PERSON, "Go on."), line(11, 300, PERSON, "And the rain?")];
  const entries = read({ seats: seats.map(seat => ({ ...seat, since: 105 })), said }, {
    w: [turn("a", 110, "running"), row("a", 120, words("One.")), row("a", 310, words("Two."))], c: [turn("k", 105, "running"), row("k", 130, words("Mine."))],
  }, { [WRITER]: "One.\n\nTwo.", [CHECKER]: "Mine." });
  assert.deepEqual(told(entries), ["You: Go on.", "Checker: Mine.…", "Writer: One.", "You: And the rain?", "Writer: Two.…"]);
});

test("what an answer took stands below it, without what a colleague was told meanwhile, and another model has a line of its own", () => {
  const said = [line(10, 100, PERSON, "One?"), line(11, 200, WRITER, "One."), line(12, 300, PERSON, "Two?"), line(13, 500, WRITER, "Two.")], reply = (at: number, model: string, effort: string | undefined, input: number) => ({ at, agent: "claude", model, effort, input, cached: 5, output: 2 });
  const asked = [{ seq: 15, at: 350, from: CHECKER, to: WRITER, text: "Saturday?", answer: "Yes", until: 360 }], sessions = { w: [turn("a", 110), row("a", 150, words("One.")), turn("b", 310), row("b", 400, words("Two."))] };
  const entries = read({ said, asked }, sessions, {}, { w: [reply(150, "claude-opus-5-6", undefined, 10), reply(320, "claude-sonnet-5-6", "high", 1000), reply(355, "claude-sonnet-5-6", "high", 7), reply(400, "claude-sonnet-5-6", "high", 234)] });
  assert.deepEqual(told(entries), ["You: One?", "Writer: One.", "Writer done", "You: Two?", "Opus 5.6 -> Sonnet 5.6 · High", "Writer: Two.", "Writer done"]);
  assert.deepEqual(entries.flatMap(entry => entry.kind === "turn" ? [[entry.turn.ran, entry.turn.facts?.map(({ value }) => value)]] : []), [["Opus 5.6", ["10", "5", "2"]], ["Sonnet 5.6 · High", ["1,234", "10", "4"]]]);
});

test("while more is written, what stands above it stays the very same, also where the conversation no longer has it", () => {
  // Made again, all of a long conversation is drawn again for every few letters.
  const talk = { said: [line(10, 100, PERSON, "One?"), line(11, 200, WRITER, "One."), line(12, 300, PERSON, "Two?")] }, now = (text: string) => read(talk, { w: [turn("a", 310, "running"), row("a", 320, words(text))] });
  const before = now("Tw"), after = now("Two");
  assert.deepEqual(told(before).slice(0, 4), ["You: One?", "Writer: One.", "Writer done", "You: Two?"]);
  before.slice(0, 4).forEach((entry, at) => assert.equal(entry, after[at]));
});

test("of two steps a colleague was asked about soon after one another, each stands with its own", () => {
  const first = row("a", 120, leave), second = row("a", 160, leave), exchange = (seq: number, at: number, file: string, mark: string) => ({ seq, at, from: WRITER, to: CHECKER, text: `Allow Write? ${file}`, leave: { tool: "Write", file: `D:\\work\\${file}` }, mark, answer: "Allow", until: at + 10 });
  // The first was asked about in a turn before a restart, and is not to be taken for this one's.
  const entries = read({ said: [line(10, 100, PERSON, "Write both.")], asked: [exchange(9, 90, "old.md", "gone"), exchange(11, 120, "one.md", first.itemId), exchange(12, 160, "two.md", second.itemId)] }, { w: [turn("a", 110, "running"), first, second] });
  assert.deepEqual(told(entries), ["You: Write both.", "Writer asks Checker: Change one.md -> Yes", "Writer asks Checker: Change two.md -> Yes"]);
});

test("a turn is told from where something came of it, and a command by what it does", () => {
  const run = (command: string, more = {}) => ({ kind: "tool-call", name: "Bash", input: { command }, state: "completed", ...more }) as unknown as ItemBody, long = "cd \"/d/Work\" && npm test";
  const entries = read({ said: [line(10, 200, PERSON, "Go on."), line(20, 900, WRITER, "Done.")] }, { w: [turn("note", 150), turn("a", 300), row("a", 310, run(long)), row("a", 320, run("cd /d/elsewhere && ls")), row("a", 330, run("make", { state: "failed", output: { head: "Tool permission request failed: AbortError: Stream closed" } })), row("a", 800, words("Done."))] });
  assert.deepEqual(entries.flatMap(entry => entry.kind === "work" ? entry.work.calls.map(({ target, input, state }) => [target, input, state]) : []), [["npm test", long, "done"], ["cd /d/elsewhere && ls", "cd /d/elsewhere && ls", "done"], ["make", "make", "stopped"]]);
  assert.deepEqual(entries.flatMap(entry => entry.kind === "turn" ? entry.turn.startedAt : []), [300]);
});

test("a step that leave is still asked for is not told as running, and what is already running beside it is", () => {
  const run = (command: string) => ({ kind: "tool-call", name: "Bash", input: { command }, state: "running" }) as unknown as ItemBody, asks = { ...leave, title: "Allow Bash?", detail: JSON.stringify({ command: "publish" }, null, 2), resolution: { state: "pending" } } as unknown as ItemBody;
  const entries = read({ said: [line(10, 100, PERSON, "Go on.")] }, { w: [turn("a", 110, "running"), row("a", 115, write("completed")), row("a", 120, run("build")), row("a", 130, asks), row("a", 140, run("publish"))] });
  assert.deepEqual(entries.flatMap(entry => entry.kind === "work" ? entry.work.calls.map(({ target, state }) => [target, state]) : []), [["notice.md", "done"], ["build", "running"], ["publish", "queued"]]);
});

test("whoever has to allow a step is shown all it was given, whatever it is called and however long", () => {
  const told = (tool: string, input: object) => { const { kind, target, changes, rest, cut } = givenTo(tool, input, "D:/work"); return [kind, target, changes.length, rest.map(({ name, value }: { name: string; value: string }) => `${name}: ${value}`), cut]; };
  assert.deepEqual(told("mcp__deploy__run", { command: "status", target: "production", force: true }), ["tool", "deploy run", 0, ["command: status", "target: production", "force: true"], undefined]);
  assert.deepEqual(told("Bash", { command: "ls", dangerouslyDisableSandbox: true }), ["command", "ls", 0, ["dangerouslyDisableSandbox: true"], undefined]);
  assert.deepEqual(told("Edit", { file_path: "D:\\work\\price.ts", old_string: "1", new_string: "2", replace_all: true }), ["edit", "price.ts", 1, ["replace_all: true"], undefined]);
  assert.deepEqual(told("deploy/run", { truncated: true, byteLength: 90_000, head: "{\"target\"" }).slice(3), [[": {\"target\""], 90_000]);
  const long = Array.from({ length: 3000 }, (_, n) => `Line ${n}`).join("\n");
  assert.equal(givenTo("Write", { file_path: "D:\\work\\long.md", content: long }, "D:/work").changes[0].after, long);
});

test("a file written and then changed counts by what is different in the end", () => {
  const made = { kind: "tool-call", name: "Write", input: { file_path: "D:\\work\\notice.md", content: "One\nTwo\nThree" }, output: { head: "File created successfully at: D:\\work\\notice.md" }, state: "completed" } as unknown as ItemBody;
  const changed = { kind: "tool-call", name: "Write", input: { file_path: "D:\\work\\notice.md", content: "One\n2\nThree\nFour" }, output: { head: "Updated." }, state: "completed", editPatch: { hunks: [{ oldStart: 1, oldLines: 3, newStart: 1, newLines: 4, lines: [" One", "-Two", "+2", " Three", "+Four"] }] } } as unknown as ItemBody;
  const entries = read({ said: [line(10, 100, PERSON, "Write it."), line(20, 200, WRITER, "Done.")] }, { w: [turn("a", 110), row("a", 120, made), row("a", 130, words("Now better.")), row("a", 140, changed), row("a", 150, words("Done."))] });
  const { items } = madeIn("4", entries) as { items: { changes?: { path: string; added: number; removed: number }[] }[] };
  assert.deepEqual(items.flatMap(({ changes = [] }) => changes), [{ path: "notice.md", added: 4, removed: 0 }]);
});

test("what somebody may do is what the person said last: for this conversation, or else the role, or else everybody, and with every maker", () => {
  const role = { maker: "one", model: "large", permissions: "auto" }, may = (...how: unknown[]) => runsOf(...how).permissions;
  assert.deepEqual([may(role, { maker: "two", permissions: "ask" }, "full-access"), may(role, { maker: "two" }, "full-access"), may({ maker: "one" }, undefined, "full-access")], ["ask", "auto", "full-access"]);
  assert.deepEqual(["one", "two"].map(at => runsOf({ maker: "two" }, undefined, "ask", { model: "large" }, at).model), [undefined, "large"], "what runs there now is no model of the next maker's");
  assert.deepEqual(((next: Record<string, unknown>) => [next.effort, next.standing])(runsOf({ maker: "one" }, { maker: "two" }, "ask", { effort: "high" }, "one")), [undefined, "high"], "how hard the one at work thinks is known also while another maker's is chosen");
  const at = (defaultEffort?: string) => levelOf({ maker: "one", effort: "max", standing: "high" }, { effort: "max" }, { efforts: ["low", "high"], defaultEffort }, "one");
  assert.deepEqual([at("low"), at()], ["low", "high"], "a level chosen before it was known that the model has none such: its own, or as before where nobody knows that");
});

test("what was chosen for new work stays until it has begun, whatever else is changed about it, and everybody it begins with may do that", async () => {
  const { begin, startWith } = await load("desk"), { kept } = await load("kept"), { readCast } = await load("store"), choice = { maker: "two", model: "mini", permissions: "ask" };
  startWith({ choice });
  startWith({ place: { folder: "D:/work" } });
  startWith({ people: [{ role: 8 }] });
  assert.deepEqual([kept("start"), JSON.parse(stored["daoris.start"]!)], Array(2).fill({ people: [{ role: 8 }], place: { folder: "D:/work" }, choice }));

  const cast = { person: PERSON, companions: [{ id: 5 }, { id: 6 }], roles: [{ id: 8, askFirst: 9 }, { id: 9 }], projects: [{ id: 7, companions: [{ companion: 6, role: 9 }, { companion: 5, role: 8 }] }], rooms: [] };
  let opened: { companion?: number; role?: number; choice?: object }[] = [];
  host.call = async (name, params) => { if (name === "cast.list") return cast; if (name === "room.open") { opened = params.seats; return { id: 1, seats: opened.map((_, id) => ({ id })) }; } return {}; };
  await readCast();
  const may = { permissions: "ask" }, two = [{ companion: 5, role: 8 }, { companion: 6, role: 9 }];
  for (const [start, comes] of [[{ people: [] }, [{ role: 8, choice }, { role: 9, choice: may }]], [{ people: two }, [{ ...two[0], choice }, { ...two[1], choice: may }]], [{ people: [], place: { project: 7 } }, [{ ...two[1], choice }, { ...two[0], choice: may }]]]) {
    await begin("Go on.", [], { ...start as object, choice }, say);
    assert.deepEqual(opened, comes);
  }
});

test("what is taken out of a role is taken away as it is saved: another maker is not given the model of the one before, and what it may do is as for everybody again", async () => {
  const { plain, whole } = await load("people"), was = { id: 8, name: "Writer", work: "Write.", maker: "one", model: "large", permissions: "full-access", askFirst: 9 };
  /** As the host gets it: what is undefined does not arrive there, and would stay as it was. */
  const sent = (change: object) => JSON.parse(JSON.stringify(whole(was, { ...plain(was), ...change })));
  assert.deepEqual(sent({ maker: "two", model: undefined }), { ...was, maker: "two", model: null });
  assert.deepEqual(sent({ permissions: undefined, askFirst: undefined }), { ...was, permissions: null, askFirst: null });
});

test("models that take long to be read are waited for, and where nothing came of it the person has them read again by looking for one", async () => {
  const { readModels, now } = await load("store"), asked: object[] = [], model = { id: "mini", label: "Mini", isDefault: true }, long = { models: [], listingInProgress: true }, answers: object[] = [long, long, { models: [], unread: true }, long, { models: [model] }, { models: [model] }];
  host.call = async (_, params) => { asked.push(params); return answers.shift()!; };
  const settled = async () => { while (now().readings?.claude === "reading") await new Promise(next => setTimeout(next, 10)); return [now().models.claude, now().readings.claude]; };
  readModels("claude");
  readModels("claude", true);
  assert.equal(now().readings.claude, "reading");
  assert.deepEqual(await settled(), [undefined, "unread"]);
  readModels("claude");
  assert.equal(asked.length, 3, "nobody looks for one");
  readModels("claude", true);
  assert.deepEqual(await settled(), [[model], undefined]);
  readModels("claude", true);
  await settled();
  assert.deepEqual(asked, [{ agent: "claude" }, ...Array(2).fill({ agent: "claude", waitForListing: true }), { agent: "claude", relist: true, waitForListing: true }, { agent: "claude", waitForListing: true }, { agent: "claude" }]);
});

test("models are those of the account in use, whatever is still on its way, and what was read before goes on beside why nothing came of it since", async () => {
  const { readModels, now } = await load("store"), { choicesOf, readingOf } = await load("running"), asked: { params: object; answer(list: object): void }[] = [];
  const list = (id: string, more = {}) => ({ models: [{ id, label: id, isDefault: true }], ...more }), use = (accountId: string) => notify("accounts.event", { makers: [{ agent: "claude", accounts: [{ accountId, email: accountId, selected: true }] }] });
  host.call = (name, params) => name === "agentSession.modelCatalog" ? new Promise(answer => asked.push({ params, answer })) : Promise.resolve(name === "cast.list" ? { companions: [], roles: [], projects: [], rooms: [] } : name === "accounts.subscribe" ? now().accounts : name === "person.waiting" ? { waiting: [] } : []);
  const said = async (answer: object) => { asked.at(-1)!.answer(answer); await new Promise(next => setTimeout(next, 0)); return [now().models.claude?.map(({ id }: { id: string }) => id), now().readings.claude]; };
  use("first");
  readModels("claude", true);
  assert.deepEqual(await said(list("alpha")), [["alpha"], undefined]);
  readModels("claude", true);
  use("second");
  const late = asked.at(-2)!, both = asked.length;
  assert.deepEqual([now().models.claude, now().readings.claude], [undefined, "reading"]);
  assert.deepEqual(await said(list("beta")), [["beta"], undefined]);
  late.answer(list("alpha"));
  use("second");
  await new Promise(next => setTimeout(next, 0));
  assert.deepEqual([now().models.claude[0].id, asked.length], ["beta", both], "nor is it asked for again as long as it is the same account");

  readModels("claude", true, true);
  assert.deepEqual([asked.at(-1)!.params, now().models.claude[0].id], [{ agent: "claude", relist: true, waitForListing: true }, "beta"]);
  assert.deepEqual(await said(list("beta", { unavailable: "notSignedIn" })), [["beta"], "notSignedIn"]);
  readModels("claude", true);
  assert.deepEqual(await said(list("beta", { unread: true })), [["beta"], "unread"], "its program gave nothing, and what is told is what was known");
  const words = { run: { unread: { unread: "Not read" }, before: (why: string) => `${why}, but before`, unlisted: "Not listed" } }, { note, reading } = readingOf("claude", now(), words);
  assert.deepEqual([note, reading], ["Not read, but before", false]);

  stands({ phase: "ready" });
  while (now().readings.claude !== "reading") await new Promise(next => setTimeout(next, 0));
  assert.deepEqual(await said(list("beta", { listingInProgress: undefined })), [["beta"], undefined], "a host that began anew is asked again");
  const chosen = (id: string, models = [{ id: "opus", label: "Opus" }]) => choicesOf("claude", models, id, words).map(({ label, description }: { label: string; description?: string }) => [label, description]);
  assert.deepEqual([chosen("opus"), chosen("claude-old-4"), chosen("claude-old-4", [])], [[["Opus", undefined]], [["Opus", undefined], ["Old 4", "Not listed"]], [["Old 4", undefined]]]);
});

test("steps are read whole, or one by one as Claude's newer programs tell them, and go when something else is asked", () => {
  const step = (name: string, input: object, head = "") => row("a", 120, { kind: "tool-call", name, input, output: { head }, state: "completed" } as unknown as ItemBody), asked = row("b", 200, { kind: "message", role: "user", blocks: [] } as unknown as ItemBody);
  const steps = (...rows: Item[]) => stepsIn(rows).map(({ title, state }: { title: string; state: string }) => [title, state]);
  assert.deepEqual(steps(step("TodoWrite", { todos: [{ content: "Bake", status: "in_progress" }, { content: "Eat", status: "pending" }] })), [["Bake", "running"], ["Eat", "queued"]]);
  const told = [step("TaskCreate", { subject: "Bake" }, "Task #1 created successfully: Bake"), step("TaskCreate", { subject: "Eat" }, "Task #2 created successfully: Eat"), step("TaskUpdate", { taskId: "1", status: "completed" })];
  assert.deepEqual(steps(...told), [["Bake", "done"], ["Eat", "queued"]]);
  assert.deepEqual(steps(...told, asked), [["Bake", "done"], ["Eat", "queued"]]);
  assert.deepEqual(steps(...told, step("TaskUpdate", { taskId: "2", status: "completed" }), asked), []);
});

test("a turn that failed says why once, and before anything is known of its conversation the room's words are there", () => {
  const said = [line(10, 100, PERSON, "Go on."), line(20, 200, WRITER, "Out of reach.", { failed: true })];
  assert.deepEqual(told(read({ said }, { w: [turn("a", 110), row("a", 120, words("Out of reach."))] })), ["You: Go on.", "Writer failed: Out of reach."]);
  assert.deepEqual(told(read({ said: [said[0], line(20, 200, WRITER, "Here.")] }, {})), ["You: Go on.", "Writer: Here.", "Writer done"]);
});

test("what one did by itself after a turn that failed stands with what the room was told of it, each time", () => {
  const outside = (at: number, body: ItemBody) => ({ ...row("", at, body), turnScope: { kind: "thread" } }) as unknown as Item, failed = { ...turn("a", 110), body: { kind: "turn", state: "completed", outcome: "failure", startedAt: 110, completedAt: 200 } } as unknown as Item;
  const said = [line(10, 100, PERSON, "Go on."), line(20, 200, WRITER, "Out of reach.", { failed: true }), line(30, 330, WRITER, "Written."), line(40, 430, WRITER, "Again.")];
  assert.deepEqual(told(read({ said }, { w: [failed, outside(310, write("completed")), outside(320, words("Written.")), outside(420, words("Again."))] })),
    ["You: Go on.", "Writer failed: Out of reach.", "Writer edit notice.md", "Writer: Written.", "Writer done", "Writer: Again.", "Writer done"]);
  // It stopped for a while in the middle of its words, so the room was told them in two.
  const halves = { w: [failed, outside(310, words("Half of it is swept."))] }, first = [...said.slice(0, 2), line(30, 330, WRITER, "Half of it")], whole = ["You: Go on.", "Writer failed: Out of reach.", "Writer: Half of it is swept.", "Writer done"];
  assert.deepEqual(told(read({ said: [...first, line(40, 430, WRITER, "is swept.")] }, halves)), whole);
  assert.deepEqual(told(read({ seats: [{ ...seats[0], since: 400 }], said: first }, halves, { [WRITER]: "is swept." })), whole, "nor is it told twice while it is being written");
  assert.deepEqual(told(read({ said: [...first, line(40, 430, WRITER, "is swept.", { stopped: true })] }, halves)), [...whole, "Writer stopped"]);
});

test("an answer in the middle of a turn ends nothing, and is still there where the conversation does not go back so far", () => {
  const said = [line(10, 100, PERSON, "When is it?"), line(11, 200, PERSON, "And where?"), line(12, 210, WRITER, "At six.\n\nBring plates.", { goesOn: true })], where = row("a", 220, words("In the hall."));
  const all = { w: [turn("a", 110, "running"), row("a", 120, words("At six.")), row("a", 130, words("Bring plates.")), where] }, whole = ["You: When is it?", "Writer: At six.", "Writer: Bring plates.", "You: And where?"];
  assert.deepEqual(told(read({ said }, all)), [...whole, "Writer: In the hall.…"]);
  const took = [125, 215, 290].map(at => ({ at, agent: "claude", model: "claude-opus-5-6", effort: undefined, input: 10, cached: 0, output: 1 })), done = read({ said: [...said, line(20, 300, WRITER, "In the hall.")] }, all, {}, { w: took });
  assert.deepEqual(told(done), [...whole, "Writer: In the hall.…", "Writer done"]);
  assert.deepEqual(done.flatMap(entry => entry.kind === "turn" ? entry.turn.facts?.[0]?.value : []), ["30"], "what the turn took is told once, where it ends");
  assert.deepEqual(told(read({ said: [...said, line(20, 300, WRITER, "In the hall.")] }, { w: [where] })), ["You: When is it?", "You: And where?", "Writer: At six.\n\nBring plates.", "Writer: In the hall.", "Writer done"]);
});

test("that a mode holds only from the next words stands where the person chose it", () => {
  const notice = (mode: string) => ({ kind: "status", text: "Ask applies from your next message.", providerFrame: { provider: "orca", kind: "notice:permission-next-message", payload: { head: JSON.stringify({ mode, agent: "claude" }), byteLength: 1, truncated: false } } }) as unknown as ItemBody;
  assert.deepEqual(told(read({ said: [line(10, 100, PERSON, "Go on.")] }, { w: [turn("a", 110, "running"), row("a", 120, words("One.")), row("a", 130, notice("ask")), row("a", 140, words("Two."))] })), ["You: Go on.", "Writer: One.", "From your next words: Asks every time", "Writer: Two.…"]);
  // Where there is no such mode it asks, and nobody has to choose another.
  const beside = (itemId: string, more = {}) => ({ ...row("", 105, { kind: "status", text: "In Orca's words.", ...more }), itemId, turnScope: { kind: "thread" } }) as unknown as Item;
  assert.deepEqual(told(read({ seats: [{ ...seats[0], maker: "one" }], said: [line(10, 100, PERSON, "Go on.")] }, { w: [beside("orca:start-failure%3A1", { failure: { kind: "autoPermissionUnavailable" } }), beside("orca:auto-permission-fallback%3A2"), turn("a", 110, "running"), row("a", 120, words("One."))] })), ["You: Go on.", "one asks every time", "Writer: One.…"]);
});

test("where another maker's agent took over, what the one before did stays there as its own, and what went along is told once", () => {
  const handed = { from: "one", to: "two", said: 2, steps: 1, shortened: ["long.txt"], left: 0, lost: ["book.txt"], unknown: [], out: 1, tokens: 300, file: "D:\\kept\\before.txt" }, orcas = { ...row("", 311, { kind: "status", text: "Switched from One to Two", harnessSwitch: {} }), turnScope: { kind: "thread" } } as unknown as Item;
  const said = [line(10, 100, PERSON, "Go on."), line(20, 200, WRITER, "Written."), line(30, 300, PERSON, "Check it."), line(30.5, 322, WRITER, "", { handed: { ...handed, tokens: 9000 } }), line(31, 325, WRITER, "", { handed }), line(40, 400, WRITER, "Checked.")];
  const entries = read({ seats: [{ ...seats[0], maker: "two" }], said }, { w: [turn("a", 110), row("a", 120, write("completed")), row("a", 130, words("Written.")), orcas, turn("b", 320), row("b", 330, words("Checked."))] });
  assert.deepEqual(told(entries), ["You: Go on.", "Writer edit notice.md", "Writer: Written.", "Writer done", "You: Check it.", "one to two, about 300: 2 said, 1 steps, 1 out, 1 cut 0 left, 1 lost, as it was", "Writer: Checked.", "Writer done"]);
  assert.deepEqual(entries.flatMap(entry => entry.kind === "message" ? entry.message.from.maker ?? "" : []), ["", "one", "", "two"]);
  // One was to take over, was stopped before it had a word, and the one before goes on.
  assert.deepEqual(told(read({ seats: [{ ...seats[0], maker: "one" }], said: [...said.slice(0, 3), line(31, 325, WRITER, "", { handed: { ...handed, to: "one" } }), line(40, 400, WRITER, "Checked.")] }, {})), ["You: Go on.", "Writer: Written.", "Writer done", "You: Check it.", "Writer: Checked.", "Writer done"]);
  // Each took what its own agent did. The first of a turn can be stamped a moment before that began.
  const reply = (at: number, agent: string, model: string, input: number) => ({ at, agent, model, effort: undefined, input, cached: 0, output: 1 });
  const took = read({ seats: [{ ...seats[0], maker: "two" }], said }, { w: [turn("a", 110), row("a", 130, words("Written.")), orcas, turn("b", 320), row("b", 330, words("Checked."))] }, {}, { w: [reply(130, "claude", "claude-opus-5-6", 7), reply(319, "codex", "gpt-5.5", 10), reply(330, "codex", "gpt-5.5", 20)] });
  assert.deepEqual(told(took), ["You: Go on.", "Writer: Written.", "Writer done", "You: Check it.", "one to two, about 300: 2 said, 1 steps, 1 out, 1 cut 0 left, 1 lost, as it was", "Writer: Checked.", "Writer done"]);
  assert.deepEqual(took.flatMap(entry => entry.kind === "turn" ? [[entry.turn.ran, entry.turn.facts?.[0]?.value]] : []), [["Opus 5.6", "7"], ["GPT 5.5", "30"]]);
  assert.deepEqual(told(read({ said: [...said.slice(0, 1), line(20, 200, WRITER, "Not ended.", { failed: true })] }, {})), ["You: Go on.", "Writer failed: It is still there."]);
});
