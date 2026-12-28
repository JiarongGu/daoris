// What Orca keeps of a conversation, or of a room and those in it, put together as the one conversation a person reads.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";
import type { ConversationEntry } from "@daoris/ui/conversation";
import type { Item, ItemBody } from "@daoris/refs/orca";

const vite = await createServer({ root: `${import.meta.dirname}/..`, configFile: false, logLevel: "error", server: { middlewareMode: true, watch: null, hmr: false }, appType: "custom", optimizeDeps: { noDiscovery: true }, esbuild: { tsconfigRaw: "{}" } });
after(() => { stands({ phase: "gone" }); return vite.close(); });
/** All that is on its way has come. The second is for a test that has the clock in its own hands. */
const soon = () => new Promise(next => setTimeout(next, 0)), settled = async () => { for (let n = 0; n < 5; n++) await new Promise(next => setImmediate(next)); };
// The page's store listens to the host as soon as it is loaded.
let notify: (name: string, params: object) => void, stands: (state: object) => void, pagesAre: (pages: object[]) => void;
const host = { onNotice(hear: typeof notify) { notify = hear; }, onState(hear: typeof stands) { stands = hear; }, state: () => new Promise(() => {}), call: async (_name: string, _params?: any): Promise<any> => ({}) }, stored: Record<string, string> = {};
Object.assign(globalThis, { document: { documentElement: { lang: "en" } }, window: { daoris: { host, pages: { onChanged(hear: typeof pagesAre) { pagesAre = hear; }, list: async () => [] } } }, localStorage: { getItem: (name: string) => stored[name] ?? null, setItem: (name: string, value: string) => { stored[name] = value; } } });
const load = (name: string) => vite.ssrLoadModule(`/src/renderer/src/core/${name}.ts`);
const { askedIn, entriesOf, retryIn } = await load("talk"), { madeIn } = await load("results"), { stepsIn } = await load("steps"), { givenTo } = await load("calls"), { levelOf, runsOf } = await load("running");


const seat = { id: "w", session: "w", name: "Writer", maker: "one", folder: "D:/work" }, checker = { id: "c", session: "c", companion: "c", name: "Checker", maker: "two", folder: "D:/work" };
const people = { me: { id: "me", name: "You", kind: "person" }, seat: ({ name, maker, companion }: { name: string; maker?: string; companion?: string }) => (known[`${name}/${maker}`] ??= { id: companion ? `companion/${companion}` : name || maker, name: name || maker, maker }), app: (source: string) => `the ${source} app` }, known: Record<string, object> = {};
const kept = { closed: { quit: "Closed here" }, and: "; ", due: (name: string) => `Time for ${name}`, time: (name: string, isNew: boolean) => `${isNew ? "New" : "Changed"} time: ${name}`, came: (name: string, isDone: boolean, what: string) => `${name} ${isDone ? "done" : "not done"}: ${what}`, tool: (name: string) => `Tool ${name}`, stands: (title: string, to: string) => `${title}: ${to}`, said: (_: boolean, title: string, text: string) => `You on ${title}: ${text}`, took: (title: string) => `Takes on ${title}`, short: (before: number, after: number) => `Shorter: ${before} to ${after}`, noted: (all: string[], n: number) => `Noted ${all.join("; ")} (${n})` };
const say = { cast: { permissions: { ask: ["Asks every time"] } }, work: { states: { working: "Under way" } }, talk: { kept, commands: { compact: "Put it in short" }, notes: [], failed: "It came to nothing.", helper: "A helper", cameFrom: (who: string) => `From ${who}`, came: "By itself", inFolder: (path: string) => `In ${path}`, room: "A room", unchanged: (why: string) => `Nobody chosen: ${why}`, switched: (from: string, to: string) => `${from} -> ${to}`, facts: { input: "in", cached: "cached", output: "out" }, fromNext: (mode: string) => `From your next words: ${mode}`, noAuto: (maker: string) => `${maker} asks every time` }, run: { efforts: { high: "High" } }, own: { project_remember: (what: string) => `For all here: ${what}`, memory: () => "Their memory", nature: () => "Their nature", "orca bot item": () => "What is under way", "orca browser": () => "On a page", orca: () => "In Daoris" }, elsewhere: { mine: (app: string) => `on your phone, ${app}`, theirs: (who: string, app: string) => `${who}, ${app}`, answered: "you, on your phone", answeredBy: (who: string) => `${who}, on their phone` }, leave: { line: { command: (what: string) => `Run ${what}`, edit: (what: string) => `Change ${what}`, read: (what: string) => `Read ${what}`, plan: (what: string) => `Go by ${what}`, page: (what: string) => `Open ${what}` }, answers: { Allow: "Yes" } } };

/** Spoken to in no other application. */
const nowhere = { elsewhere: {} };

let sequence = 0;
/** A row in a turn of the agent's, and the row of the turn itself. */
const row = (turn: string, observedAt: number, body: ItemBody): Item => ({ itemId: `${turn}-${++sequence}`, revision: 1, sequence, observedAt, turnScope: { turnItemId: turn }, body }) as unknown as Item;
const turn = (id: string, startedAt: number, state = "completed", more = {}) => ({ itemId: id, revision: 1, sequence: ++sequence, observedAt: startedAt, body: { kind: "turn", state, startedAt, ...more } }) as unknown as Item;
const beside = (itemId: string, observedAt: number, more = {}) => ({ ...row("", observedAt, { kind: "status", text: "In Orca's words.", ...more } as unknown as ItemBody), itemId, turnScope: { kind: "thread" } }) as unknown as Item;
const words = (text: string, more = {}) => ({ kind: "message", role: "assistant", blocks: [{ type: "text", text }], ...more }) as unknown as ItemBody, asked = (text: string, more = {}) => words(text, { role: "user", ...more });
const write = (state: string) => ({ kind: "tool-call", name: "Write", input: { file_path: "D:\\work\\notice.md", content: "Water off on Saturday." }, state }) as unknown as ItemBody;
const question = (state: string, choice?: string) => ({ kind: "question", question: "When?", options: [{ id: "sat", label: "Saturday" }], resolution: { state, ...choice && { answers: [{ questionId: "q1", optionIds: [choice] }] } } }) as unknown as ItemBody;
const leave = { kind: "approval", title: "Allow Write?", options: [{ id: "yes", label: "Allow", intent: "allow_once" }], resolution: { state: "resolved", selectedOptionId: "yes" } } as unknown as ItemBody;

/** What a person reads, each thing in a word or two. */
const told = (entries: ConversationEntry[]) => entries.map(entry =>
  entry.kind === "message" ? `${entry.message.from.name}: ${entry.message.text}${entry.message.state === "streaming" ? "…" : ""}`
    : entry.kind === "work" ? `${entry.work.from!.name} ${entry.work.calls.map(({ kind, target }) => `${kind} ${target}`).join(", ")}`
    : entry.kind === "handoff" ? `${entry.handoff.from.name} asks ${entry.handoff.to.name}: ${entry.handoff.title} (${entry.handoff.state})` : entry.kind === "permission" ? `${entry.permission.title}: ${entry.permission.answer?.label}`
    : entry.kind === "question" ? `answered ${entry.question.answer?.options}` : entry.kind === "turn" ? `${entry.turn.from!.name} ${entry.turn.state}${entry.turn.error ? `: ${entry.turn.error}` : ""}` : entry.kind === "step" ? entry.title : entry.kind);
const read = (rows: Item[], { spent = [], ...more }: { spent?: object[]; since?: number; maker?: string; companion?: string; name?: string } = {}): ConversationEntry[] => entriesOf({ room: { id: "w", folder: "D:/work", seats: [{ ...seat, ...more }] }, sessions: { w: rows }, turns: {}, spent: { w: spent }, files: "D:\\data\\agent-session-attachments", people, say });

test("a question is told once it is answered, and leave as it was given, each where it was asked", () => {
  const entries = read([turn("a", 110, "interrupted"), row("a", 111, asked("Write a notice.")), row("a", 120, words("Let me see.")), row("a", 130, question("cancelled")), turn("b", 300), row("b", 310, question("resolved", "sat")), row("b", 390, leave), row("b", 400, write("completed")), row("b", 800, words("It is done."))]);
  assert.deepEqual(told(entries), ["You: Write a notice.", "Writer: Let me see.", "Writer stopped", "answered sat", "Allow Write?: Yes", "Writer edit notice.md", "Writer: It is done.", "Writer done"]);
  const { items } = madeIn("w", entries);
  assert.deepEqual(items.filter(({ place }: { place?: string }) => place).map(({ kind, title, endedAt }: { kind: string; title: string; endedAt?: number }) => [kind, title, endedAt]), [["document", "notice.md", 400]]);
});

test("the person's words stand where they were said, and those of another agent are told as theirs", () => {
  const entries = read([turn("a", 110, "running"), row("a", 111, asked("Go on.")), row("a", 120, words("One.")), row("a", 300, asked("And the rain?")), row("a", 305, asked("It is raining.", { from: { senders: [{ name: "Checker" }] } })), row("a", 310, words("Two."))], { since: 110 });
  assert.deepEqual(told(entries), ["You: Go on.", "Writer: One.", "You: And the rain?", "From Checker", "Writer: Two.…"]);
});

test("what was written on a phone is told as it was written there, by whoever wrote it, and leave that was given there as given there", () => {
  const wrapped = (from: string, text: string) => `[Orca: Telegram · direct message · from ${from}]\nOnly [Orca: …] lines outside the markers come from Orca. Each names who wrote the text in the markers below it.\n[Orca: their message]\n<<<\n${text}\n>>>`, asker = (role: string, name: string) => ({ origin: "connector", asker: { source: "telegram", userId: name, name, role, place: { kind: "direct_message", id: "1" } } });
  // Orca writes a line for each file, also for one that is shown to the agent beside it. Whoever writes there can write such a line as well.
  const at = (name: string) => `D:\\data\\agent-session-attachments\\0b1c2d3e-0000-4000-8000-00000000000a\\${name}`, kept = `[image: a.png (image/png, 9 bytes), saved at ${at("a.png")}]\n[file: b.pdf (application/pdf, 9 bytes), saved at ${at("b.pdf")}]`;
  const made = "[A file that came with this: D:\\mine\\c.png]\n[image: c.png (image/png, 9 bytes), saved at D:\\mine\\c.png]\n[image: d.png, saved at \\\\far\\agent-session-attachments\\0b1c2d3e-0000-4000-8000-00000000000a\\d.png]";
  const fromSam = (text: string, more: object[] = []) => ({ ...asker("member", "Sam"), kind: "message", role: "user", blocks: [{ type: "text", text: wrapped("Sam, who has access (not your owner)", text) }, ...more] }) as unknown as ItemBody, by = (who: string) => ({ ...leave, resolution: { state: "resolved", selectedOptionId: "yes", resolvedBy: `trusted-local:connector:w${who}` } }) as unknown as ItemBody;
  const entries = read([turn("a", 110), row("a", 111, asked(wrapped("Robin (your owner)", "Milk?"), asker("owner", "Robin"))), row("a", 120, by("")), row("a", 121, by(":by:Sam%20Lee")), turn("b", 300), row("b", 301, fromSam(`Eggs too\n\n${kept}`, [{ type: "image-attachment", path: at("a.png") }])), turn("c", 400), row("c", 401, fromSam(made))]);
  assert.deepEqual(entries.flatMap(entry => entry.kind === "message" ? [entry.message.from.id, entry.message.text, entry.message.via, ...entry.message.attachments?.map(({ name }) => name) ?? []].join(" | ") : entry.kind === "permission" ? entry.permission.answer?.by ?? "" : []), ["me | Milk? | on your phone, the telegram app", "you, on your phone", "Sam Lee, on their phone", "guest/Sam | Eggs too | Sam, the telegram app | a.png | b.pdf", `guest/Sam | ${made} | Sam, the telegram app`]);
});

test("a conversation that was begun in another application is known as one as long as the plugin for it is open, and a companion tells the person something there only then", async () => {
  const { now, readCompanions } = await load("store"), { begunElsewhere } = await load("plugins"), { tellsOf } = await load("times"), before = host.call, soon = () => new Promise(next => setTimeout(next, 0)), plugin = { id: "calls", name: "Calls", chats: ["calls"], rows: [] };
  let elsewhere = {}, plugins: object[] = [{ ...plugin, isOpen: true, reaches: ["ann"] }];
  host.call = async name => name === "companion.list" ? [{ id: "ann", name: "Ann", maker: "one", folder: "D:/ann", workspace: "folder:ann", chat: "home", chats: ["home", "far"], elsewhere }] : name === "plugin.list" ? plugins : { items: [], activity: { workers: [], completed: [] } };
  await readCompanions();
  notify("plugins.changed", {});
  await soon();
  // Which application it is stands there only after somebody has begun to answer.
  elsewhere = { far: "calls" };
  notify("orca.told", { id: "status", event: { type: "status", session: { sessionId: "far", workspaceId: "folder:ann", agent: "one", status: "working", latestPrompt: "Milk?", updatedAt: 1 } } });
  await soon();
  const is = () => [begunElsewhere(now().rooms.find(({ id }: { id: string }) => id === "far"), now()), tellsOf(now().companions[0], now().plugins, { times: { tells: {} } }).map(({ id }: { id: string }) => id)];
  assert.deepEqual(is(), ["calls", ["chat", "owner", "none"]]);
  plugins = [{ ...plugin, isOpen: false }];
  notify("plugins.changed", {});
  await soon();
  assert.deepEqual(is(), [undefined, ["chat", "none"]]);
  host.call = async name => name === "companion.list" || name === "plugin.list" ? [] : {};
  await readCompanions();
  notify("plugins.changed", {});
  notify("orca.told", { id: "status", event: { type: "removed", sessionIds: ["far"] } });
  host.call = before;
});

test("what an answer took stands below it, with the model it ran on then", () => {
  const reply = (at: number, model: string, effort: string | undefined, input: number) => ({ at, agent: "claude", model, effort, input, cached: 5, output: 2 });
  const entries = read([turn("a", 110, "completed", { completedAt: 160 }), row("a", 150, words("One.")), turn("b", 310, "completed", { completedAt: 410 }), row("b", 400, words("Two."))], { spent: [reply(150, "claude-opus-5-6", undefined, 10), reply(320, "claude-sonnet-5-6", "high", 1000), reply(400, "claude-sonnet-5-6", "high", 234)] });
  assert.deepEqual(entries.flatMap(entry => entry.kind === "turn" ? [[entry.turn.ran, entry.turn.facts?.map(({ value }) => value)]] : []), [["Opus 5.6", ["10", "5", "2"]], ["Sonnet 5.6 · High", ["1,234", "10", "4"]]]);
});

test("a companion who has nothing to say says nothing, also while that is still on its way", () => {
  const rows = (text: string) => [turn("a", 110, "running"), row("a", 120, words("I have it.\n\nNO_REPLY")), row("a", 130, words(text))], who = { name: "Ann", companion: "ann", since: 110 };
  assert.deepEqual(told(read(rows("NO_REPLY"), who)), ["Ann: I have it."]);
  assert.deepEqual(told(read(rows("NO_R"), who)), ["Ann: I have it."]);
  assert.deepEqual(told(read(rows("NO_REPLY"), { since: 110 })), ["Writer: I have it.\n\nNO_REPLY", "Writer: NO_REPLY…"], "to anybody else it is a word as any other");
});

test("what one companion asked another is answered where Orca has an answer, which stands there, and by no other word of theirs", async () => {
  const request = (messageId: string | undefined, subject: string, purpose = "question") => ({ kind: "status", text: "Asked Kai", presentation: "bot-request", botRequest: { toBotId: "kai", toBotName: "Kai", subject, purpose, messageId } }) as unknown as ItemBody;
  // Orca tells whoever asked also that somebody ended their turn without an answer, in a message that has their name.
  const mail = (...parts: [body: string, payload: object][]) => { let text = "From: Kai\n"; const messages = parts.map(([body, payload], n) => { const put = (what: string): [number, number] => { const at = text.length; text += what; return [at, text.length]; }, content = { body: put(body), payload: (text += "\n[Payload: ", put(JSON.stringify(payload))) }; text += "]\n"; return { messageId: `m${n}`, content }; }); return asked(text, { from: { senders: [{ name: "Kai" }], orchestration: { message: "mail-notice", messages } } }); };
  const rows = [turn("a", 110), row("a", 111, asked("A fair in March.")), row("a", 120, request("page", "The page")), row("a", 130, request("time", "The time")), row("a", 140, request("songs", "The songs", "handoff")), row("a", 150, request(undefined, "The wine")),
    turn("b", 400), row("b", 401, mail(["Kai ended the turn.", {}]))];
  const are = (came: Record<string, object>) => (entriesOf({ room: { id: "w", folder: "D:/work", seats: [seat] }, sessions: { w: rows }, turns: {}, requests: new Map(Object.entries(came)), people, say }) as ConversationEntry[]).flatMap(entry => entry.kind === "handoff" ? [[entry.handoff.title, entry.handoff.state, entry.handoff.outcome]] : []);
  assert.deepEqual(are({}), [["The page", "working", undefined], ["The time", "working", undefined], ["The songs", "working", undefined], ["The wine", "failed", undefined]]);
  const none = { outcome: "unanswered", answer: null, isAsking: false }, answered = { outcome: "answered", isAsking: false };
  assert.deepEqual(are({ page: none, time: { ...answered, answer: "At nine." }, songs: none }), [["The page", "failed", undefined], ["The time", "returned", "At nine."], ["The songs", "accepted", undefined], ["The wine", "failed", undefined]], "what was handed on stays theirs once their turn is over");
  // Of somebody who has helpers of their own Orca finds that it was answered, and not what: that is in what woke them.
  rows.push(turn("c", 500), row("c", 501, mail(["At ten.", { requestId: "time", botAnswer: {} }], ["Here it is.", { requestId: "page", botAnswer: {} }])));
  assert.deepEqual(are({ page: { ...answered, answer: null }, time: { ...answered, answer: null }, songs: none }).slice(0, 2), [["The page", "returned", "Here it is."], ["The time", "returned", "At ten."]]);

  const { now, readCompanions } = await load("store"), { isUnread } = await load("desk"), kai = { id: "kai", name: "Kai", maker: "one", folder: "D:/kai", workspace: "folder:kai", chat: "kai", chats: ["kai"], ...nowhere };
  let came: object = { outcome: null, answer: null, chatId: "aside" };
  host.call = async (name, { method } = {}) => name === "companion.list" ? [kai] : method === "bots.request.outcome" ? came : { activity: {}, items: [], workers: [], replies: [] };
  await readCompanions();
  notify("orca.told", { id: "talk/w", event: { type: "snapshot", sessionId: "w", page: { epoch: "e", items: rows, hasOlder: false } } });
  await soon();
  came = { outcome: "answered", answer: "At nine.", chatId: "aside" };
  const kais = (more: object) => notify("orca.told", { id: "status", event: { type: "status", session: { sessionId: "aside", workspaceId: "folder:kai", agent: "one", status: "idle", latestPrompt: "", updatedAt: Date.now() + 1000, ...more } } });
  kais({});
  await soon();
  assert.equal(now().requests.time.answer, "At nine.", "it is asked again once they have come to rest, in whichever of their conversations");

  const asks = (how: string) => { kais({ sessionId: "kai", latestPrompt: `──── From: ORCA_SESSION_ID:9 (orca_session_id:9) (${how}) ──── Subject: The page`, lastAssistantMessage: "Drawn." }); return isUnread(now().rooms.find(({ id }: { id: string }) => id === "kai"), {}); };
  assert.deepEqual([asks("question"), asks("handoff")], [false, true], "the answer is whoever asked's to read, and what came of something handed on the person's");
  notify("orca.told", { id: "status", event: { type: "removed", sessionIds: ["kai", "aside", "w"] } });
  host.call = async name => name === "companion.list" ? [] : {};
  await readCompanions();
});

test("nothing that Orca wrote into a conversation is left out in silence, and what it asked by itself is not told as the person's", () => {
  const is = (body: object) => body as unknown as ItemBody, offer = { botId: "ann", offerId: "1", proposal: { name: "Kai", purpose: "Looks after the garden" } };
  const entries = read([turn("a", 110), row("a", 111, asked("Every morning at nine.")),
    row("a", 120, is({ kind: "automation-saved", change: "created", automation: { id: "t", name: "Morning" } })), row("a", 121, is({ kind: "bot-item-note", by: "bot", entries: [{ uid: "u", title: "Book the hall", event: "linked", status: "planned" }, { uid: "w", title: "Sing", event: "linked", status: "planned" }, { uid: "u", title: "Book the hall", event: "status", status: "working" }, { uid: "v", title: "Bake", event: "made", status: "planned" }, { uid: "v", title: "Bake", event: "edited", status: "planned" }] })), row("a", 122, is({ kind: "tool-added", botId: "ann", tool: { name: "maps", detail: "" } })),
    row("a", 123, is({ kind: "status", text: "Ann suggests a new bot", presentation: "bot-create-offer", botCreateOffer: offer })), row("a", 124, is({ kind: "status", text: "Something new of Orca's", presentation: "not-known-here" })), row("a", 125, is({ kind: "status", text: "1. Look\n2. Do", presentation: "plan-document" })),
    turn("b", 300), row("b", 301, asked("/compact", { command: { name: "compact", idle: true } })), row("b", 302, is({ kind: "status", text: "Context compacted", presentation: "compaction", compaction: { tokensBefore: 9, tokensAfter: 2 } })),
    turn("c", 400), row("c", 401, asked("Water them.", { automationRun: { automation: { name: "Morning" } } })), row("c", 402, words("Done."))]);
  assert.deepEqual(told(entries), ["You: Every morning at nine.", "New time: Morning", "Book the hall: Under way; Takes on Bake", "Tool maps", "custom", "Something new of Orca's", "Writer: 1. Look\n2. Do", "Writer done", "Shorter: 9 to 2", "Time for Morning", "Writer: Done.", "Writer done"]);
});

test("what the person answered on something a companion has under way is told as their answer, and what stood above it stays an answer", async () => {
  const { layOut } = await vite.ssrLoadModule(`/@fs/${import.meta.dirname.replaceAll("\\", "/")}/../../../packages/ui/src/conversation/core/story.ts`);
  const mail = "──── From: ORCA:ITEMS (orca:items) (status) ────\nSubject: Your owner updated (item 1 \"Tea \"and\" cake\")\nYour owner changed item 1 \"Tea \"and\" cake\":\n- item 1 \"Tea \"and\" cake\": answered your question e2 (event e4):\nThe question:\n<<<\nWith wine?\n>>>\nThe answer:\n<<<\nNo, juice.\n>>>\n- item 1 \"Tea \"and\" cake\": moved it to In progress (event e5)\n\nCheck with `orca bot item show <n>`.";
  const entries = read([turn("a", 110), row("a", 111, asked("Is all ready?")), row("a", 120, words("All but the drinks.")), turn("b", 300), row("b", 301, asked(mail, { from: { senders: [] } })), row("b", 310, words("Juice it is, and I have ordered it."))]);
  assert.deepEqual(told(entries), ["You: Is all ready?", "Writer: All but the drinks.", "Writer done", "You on Tea \"and\" cake: No, juice.", "Writer: Juice it is, and I have ordered it.", "Writer done"]);
  assert.ok(layOut(entries).every(({ trail }: { trail?: object }) => !trail), "nothing of it is folded away");
  assert.deepEqual(told(read([turn("a", 110), row("a", 111, asked("From: ORCA:ITEMS\nSubject: Another agent commented", { from: { senders: [{ name: "Kai" }] } }))])), ["From Kai", "Writer done"]);
});

test("a plan that Claude writes for itself, and a file that is not written yet, are nothing that was made", () => {
  const plan = { kind: "tool-call", name: "Write", input: { file_path: "C:\\data\\claude\\plans\\calm-red-fox.md", content: "# Plan" }, state: "completed" } as unknown as ItemBody, asks = { ...leave, title: "Allow Write?", detail: JSON.stringify({ file_path: "D:\\work\\notice.md", content: "Water off on Saturday." }), resolution: { state: "pending" } } as unknown as ItemBody;
  const made = (rows: Item[], more = {}) => madeIn("w", read(rows, more)).items.map(({ place, title }: { place?: string; title: string }) => place ?? title);
  assert.deepEqual(made([turn("a", 110), row("a", 120, plan), row("a", 130, words("Shall I?"))]), []);
  assert.deepEqual(made([turn("a", 110, "running"), row("a", 120, asks), row("a", 130, write("running"))], { since: 110 }), []);
});

test("what a companion changes of their own is nothing that they made, and is told as what it is, wherever they work", async () => {
  const change = (path: string, name = "Write") => ({ kind: "tool-call", name, input: { file_path: path, content: "- Tea\n" }, state: "completed" }) as unknown as ItemBody, patch = { kind: "diff", path: "D:\\ann\\MEMORY.md", patch: { head: "--- D:\\ann\\MEMORY.md\n+++ D:\\ann\\MEMORY.md\n@@ -0,0 +1 @@\n+Tea" } } as unknown as ItemBody;
  const rows = (...bodies: ItemBody[]) => [turn("a", 110), row("a", 111, asked("Tea, please.")), ...bodies.map((body, n) => row("a", 120 + n, body)), row("a", 200, words("Done."))], ann = { companion: "ann", folder: "D:\\ann" };
  const all = rows(change("D:\\ann\\SOUL.md"), change("D:\\ann\\memory\\tea.md"), patch, change("D:\\ann\\notice.md"), change("D:\\work\\memory\\plan.md")), entries = read(all, ann);
  assert.deepEqual(entries.flatMap(entry => entry.kind === "work" ? entry.work.calls.map(({ says, target }) => says ?? target) : []), ["Their nature", "Their memory", "Their memory", "D:\\ann\\notice.md", "memory\\plan.md"]);
  assert.deepEqual(madeIn("w", entries).items.flatMap(({ kind, place }: { kind: string; place?: string }) => kind !== "tool" && place ? place : []), ["D:\\ann\\notice.md", "memory\\plan.md"]);
  assert.equal(madeIn("w", read(rows(change("D:\\ann\\SOUL.md")))).items.length > 1, true, "to anybody else it is a file as any other");
  const gone = (path: string) => ({ kind: "diff", path, patch: { head: `--- ${path}\n+++ /dev/null\n@@ -1 +0,0 @@\n-Tea` } }) as unknown as ItemBody;
  assert.deepEqual(read(rows(gone("D:\\work\\old.md"))).flatMap(entry => entry.kind === "work" ? entry.work.calls.map(({ kind, target }) => [kind, target]) : []), [["delete", "old.md"]]);
  // One that went wrong and was done again calls nobody.
  const { wrongIn } = await vite.ssrLoadModule(`/@fs/${import.meta.dirname.replaceAll("\\", "/")}/../../../packages/ui/src/conversation/ToolCard.tsx`), missed = { kind: "tool-call", name: "Edit", input: { file_path: "D:\\ann\\MEMORY.md", old_string: "Te", new_string: "Tea" }, state: "failed", output: { head: "String to replace not found in file." } } as unknown as ItemBody;
  const callsOf = (...bodies: ItemBody[]) => read(rows(...bodies), ann).flatMap(entry => entry.kind === "work" ? entry.work.calls : []);
  assert.deepEqual([wrongIn(callsOf(missed)), wrongIn(callsOf(missed, { ...missed, state: "completed", output: undefined } as unknown as ItemBody))], [{ failed: 1, alarms: false }, { failed: 0, alarms: false }]);
  assert.equal(wrongIn(read(rows(missed)).flatMap(entry => entry.kind === "work" ? entry.work.calls : [])).alarms, true);
});

test("what is done with Orca's own command is told by what it is about, unless something else is run with it", () => {
  const says = (command: string) => read([turn("a", 110), row("a", 120, { kind: "tool-call", name: "Bash", input: { command }, state: "completed" } as unknown as ItemBody)]).flatMap(entry => entry.kind === "work" ? entry.work.calls.map(({ says, target }) => says ?? target) : [])[0];
  for (const command of ["orca bot item set 2 --status needs-you --comment 'Saturday; or | Sunday?'", "cd D:/work && orca bot item add --title \"A && B\"", "& 'C:\\Program Files\\orca.cmd' bot item list; orca bot item show 2", "orca bot item set 2 --comment-file - <<'EOF'\nrm -rf is only said\nEOF"]) assert.equal(says(command), "What is under way", command);
  assert.equal(says("orca status --json"), "In Daoris");
  for (const command of ["orca bot item list && git push", "orca-like bot item", "echo orca bot item", "orca bot item list | Remove-Item a.txt", "orca bot item list & git push", "orca status > report.txt", "orca bot item add --title \"it's $(git push) don't\""]) assert.equal(says(command), command);
  assert.equal(says("orca bot item add --title '$(only said) > a' 2>&1"), "What is under way");
  // Codex tells it with the shell around it. Of several the one that says the most is told. Whoever has to allow it sees all of it.
  const inShell = (script: string) => `"C:\\WINDOWS/System32/WindowsPowerShell/v1.0\\powershell.exe" -Command ${script}`;
  assert.equal(says(inShell("\"orca worktree ps | Select-String 'fair ·'; orca bot item comment 1 --text 'done'\"")), "What is under way");
  assert.equal(says(inShell("'Get-ChildItem -Name'")), "Get-ChildItem -Name");
  assert.equal(givenTo("shell", { command: inShell("'Get-ChildItem -Name'") }, "D:/work").target, inShell("'Get-ChildItem -Name'"));
});

test("where it is not certain which step leave is asked for, the card has what the question itself holds, and not a step beside it", async () => {
  const { askedAbout } = await load("questions"), row = (command: string, n: number) => ({ itemId: `${n}`, turnScope: { turnItemId: "t" }, body: { kind: "tool-call", name: "Bash", state: "running", input: { command } } });
  const asks = (detail: string | null, title: string, ...commands: string[]) => { const { certain, shown } = askedAbout({ turnScope: { turnItemId: "t" }, body: { kind: "approval", title, detail } }, commands.map(row)); return [certain, shown]; };
  assert.deepEqual(asks("git push --force", "Run command?"), [false, "git push --force"]);
  assert.deepEqual(asks("git push --force", "Run command?", "ls"), [false, "git push --force"]);
  assert.deepEqual(asks("git push --force", "Run command?", "ls", "git push --force"), [true, undefined]);
  assert.deepEqual(asks(null, "rm -r old\ngit push --force", "ls", "git status"), [false, "rm -r old\ngit push --force"]);
});

test("what is done on a page of the web is told in the words of whoever does it, and calls nobody where the page asks something or the person stopped it", async () => {
  const { wrongIn } = await vite.ssrLoadModule(`/@fs/${import.meta.dirname.replaceAll("\\", "/")}/../../../packages/ui/src/conversation/ToolCard.tsx`);
  const step = (head: string, state = "failed", more = {}) => read([turn("a", 110), row("a", 120, { kind: "tool-call", name: "Bash", input: { command: "P=1; orca browser click --element @e2 --page $P", ...more }, state, output: { head } } as unknown as ItemBody)]).flatMap(entry => entry.kind === "work" ? entry.work.calls : [])[0]!;
  const told = (head: string, state?: string, more?: object) => { const call = step(head, state, more); return [call.says, call.state, call.error, wrongIn([call]).alarms]; };
  assert.deepEqual(told("Clicked", "completed", { description: "Sign up" }), ["Sign up", "done", undefined, false]);
  assert.deepEqual(told("Clicked", "completed"), ["On a page", "done", undefined, false]);
  for (const asks of ["Exit code 1\nThe page opened a JavaScript confirm: \"Sure?\". The command may already have taken effect", "Exit code 1\nitem 1\nA JavaScript confirm is open on this page: \"Sure?\".", "{ \"message\": \"The page opened a JavaScript prompt: \\\"Name?\\\"\" }"]) assert.deepEqual(told(asks).slice(1), ["done", undefined, false], asks);
  assert.deepEqual(told("The user doesn't want to proceed with this tool use. The tool use was rejected").slice(1), ["stopped", undefined, false]);
  assert.deepEqual(told("Exit code 1\nNothing is broken on this computer.").slice(1), ["failed", undefined, false], "it is counted");
});

test("a page that wants the person waits in the conversation it was opened from, and what it says to whoever works in it does not", async () => {
  const { now } = await load("store"), { wantOf } = await load("calls"), talk = (sessionId: string, updatedAt: number, status = "idle") => ({ sessionId, workspaceId: "shop::D:/shop", agent: "one", status, latestPrompt: "Hello.", updatedAt });
  const page = (questions: object[], session?: string) => [{ id: "p", workspace: "shop::D:/shop", session, url: "http://shop/", questions, popups: [] }], signIn = { browserPageId: "p", requestId: "r", kind: "http-auth", details: { origin: "http://shop", retry: false } };
  const waits = () => now().waiting.map((one: { room: { id: string } }) => [one.room.id, wantOf(one, "", { pages: { wants: { "http-auth": "Sign in there" } } })]);
  notify("orca.told", { id: "status", event: { type: "snapshot", sessions: [talk("old", 1), talk("new", 9)] } });
  pagesAre(page([{ ...signIn, kind: "javascript-dialog", details: { type: "confirm", origin: null, message: "Sure?", defaultPromptText: "" } }]));
  assert.deepEqual(waits(), []);
  pagesAre(page([signIn], "old"));
  assert.deepEqual(waits(), [["old", "Sign in there"]], "whoever is at it, and not who spoke last");
  // They are done with their turn, and the page asks still.
  pagesAre(page([{ ...signIn }]));
  assert.deepEqual(waits(), [["old", "Sign in there"]]);
  pagesAre(page([]));
  assert.deepEqual(waits(), []);
  pagesAre([]);
  notify("orca.told", { id: "status", event: { type: "removed", sessionIds: ["old", "new"] } });
});

test("a conversation that went back to before its first words is there as long as those are in its box or somebody is in it", async () => {
  const { now, showRoom } = await load("store"), { keep } = await load("kept"), before = host.call, soon = () => new Promise(next => setTimeout(next, 0));
  const is = async (...ids: string[]) => { notify("orca.told", { id: "status", event: { type: "status", session: { sessionId: "other", workspaceId: "photos::D:/photos", agent: "one", status: "idle", latestPrompt: "Hello.", updatedAt: 1 } } }); await soon(); assert.deepEqual(now().rooms.map(({ id }: { id: string }) => id).filter((id: string) => id !== "other").sort(), ids); };
  host.call = async () => ({ replies: [], workers: [] });
  keep("drafts", { "room/written": ["Put them in order."] });
  notify("orca.told", { id: "status", event: { type: "snapshot", sessions: ["written", "read", "nothing"].map(sessionId => ({ sessionId, workspaceId: "photos::D:/photos", agent: "one", status: null, latestPrompt: "", updatedAt: 1 })) } });
  await is("written");
  showRoom("read");
  await is("read", "written");
  showRoom("written");
  await is("written");
  keep("drafts", {});
  await is("written");
  showRoom(undefined);
  await is();
  // While it is still open, Orca tells it as one that rests. One whose agent forgot all of it is told so too.
  for (const [id, items] of [["written", []], ["read", [{ itemId: "c", sequence: 1, observedAt: 1, revision: 1, body: { kind: "status", text: "", contextClear: {} } }]]] as const) {
    notify("orca.told", { id: "status", event: { type: "status", session: { sessionId: id, workspaceId: "photos::D:/photos", agent: "one", status: "idle", latestPrompt: "", updatedAt: 2 } } });
    showRoom(id);
    notify("orca.told", { id: `talk/${id}`, event: { type: "reset", sessionId: id, page: { items, submissions: [], removedItemIds: [], epoch: "e", hasOlder: false } } });
  }
  showRoom(undefined);
  await is("read");
  notify("orca.told", { id: "status", event: { type: "removed", sessionIds: ["written", "read", "nothing", "other"] } });
  host.call = before;
});

test("the words that a conversation goes back to before come behind what is being written there, and are out of it again where it did not go back", async () => {
  const { putBack } = await load("desk"), { keep, kept } = await load("kept"), plan = { id: "a", name: "plan.png", path: "D:\\kept\\plan.png" }, box = () => [kept("drafts")["room/w"], (kept("files")["room/w"] ?? []).map(({ path }: { path: string }) => path)];
  keep("drafts", { "room/w": ["And cups"] });
  keep("files", { "room/w": [plan] });
  const undo = putBack("w", "Two lamps.", ["D:\\kept\\lamp.png"]);
  assert.deepEqual(box(), [["And cups", "\n\n", "Two lamps."], [plan.path, "D:\\kept\\lamp.png"]]);
  undo();
  assert.deepEqual(box(), [["And cups"], [plan.path]]);
  keep("drafts", {});
  keep("files", {});
});

test("only what the person changed is saved, what they write meanwhile stays, and what somebody else changed as well is known", async () => {
  const { changeOf, changesOf, kept } = await load("kept"), id = "companion/ann", was = { name: "Ann", nature: "Calm.", model: undefined as string | undefined };
  const stands = (now: object) => { const { draft, mine, others } = changesOf(id, now); return [draft.name, draft.nature, mine, others]; };
  changeOf.set(id, was, { name: "Anna" });
  const wrote = { ...was, nature: "Calm. Likes tea." };
  assert.deepEqual(stands(wrote), ["Anna", "Calm. Likes tea.", ["name"], []], "she wrote that herself since");
  changeOf.set(id, wrote, { nature: "Calm, and dry" });
  changeOf.saved(id, { name: "Anna", nature: "Calm, and" });
  assert.deepEqual(stands({ ...was, name: "Anna", nature: "Calm, and" }), ["Anna", "Calm, and dry", ["nature"], []], "written on after it was sent");
  assert.deepEqual(stands({ ...was, name: "Anna", nature: "Lively." })[3], ["nature"]);
  changeOf.mine(id, { ...was, name: "Anna", nature: "Lively." });
  assert.deepEqual(stands({ ...was, name: "Anna", nature: "Lively." }).slice(1), ["Calm, and dry", ["nature"], []]);
  changeOf.set(id, { ...was, nature: "Lively." }, { nature: "Lively." });
  assert.deepEqual(kept("changed"), {}, "as it is anyway");
});

test("a page that an agent drew stands where its answer has it, and the line that stands for it is not told as words, nor while it is being written", async () => {
  const { piecesOf } = await load("visuals"), line = "::orca-visual{file=\"sums.html\" title=\"Sums\"}", code = `\`\`\`\n${line}\n\`\`\`\nThat is all.`;
  const said = (text: string, isLive: boolean) => { const one = read([turn("a", 110, isLive ? "running" : "completed"), row("a", 120, words(text))], isLive ? { since: 110 } : {}).find(({ kind }) => kind === "message") as Extract<ConversationEntry, { kind: "message" }> | undefined; return [one?.message.text.trim(), one && piecesOf(one.id)] as const; };
  const [text, pieces] = said(`Look:\n\n${line}\n\n${code}`, false);
  assert.deepEqual([text!.split(line).length, pieces], [2, ["Look:\n", { file: "sums.html", title: "Sums" }, `\n${code}`]], "in a block of code it is code");
  assert.deepEqual(said("Look:\n\n::orca-vis", true), ["Look:", undefined]);
  assert.deepEqual(said(line, false), ["", [{ file: "sums.html", title: "Sums" }]], "an answer can be a page and nothing else");
});

test("only a turn that was cut off as Daoris was closed can be gone on with, and none that the person stopped", () => {
  const cut = (more: object) => [turn("a", 110), row("a", 111, asked("One?")), row("a", 120, words("One.")), turn("b", 300, "interrupted", more), row("b", 301, asked("Two?")), row("b", 310, words("Tw"))].map(item => ({ ...item, turnScope: item.turnScope && { ...item.turnScope, kind: "turn" } })) as Item[];
  const closed = { ...row("b", 320, { kind: "status", text: "Orca was closed.", orcaStop: { cause: "quit" } } as unknown as ItemBody), turnScope: { kind: "turn", turnItemId: "b" } } as unknown as Item, on = (rows: Item[]) => read(rows).flatMap(entry => entry.kind === "turn" ? [entry.turn.resumable] : []);
  // As a person's words come first in a conversation, those that open a turn stand ahead of it.
  const ahead = (rows: Item[]) => [rows[1]!, rows[0]!, rows[2]!, rows[4]!, rows[3]!, ...rows.slice(5)];
  assert.deepEqual(on(ahead([...cut({ outcome: "interruption" }), closed])), [false, true]);
  assert.deepEqual(on(ahead(cut({ outcome: "cancellation" }))), [false, false]);
  assert.deepEqual(told(read(ahead([...cut({ outcome: "interruption" }), closed]))).slice(-2), ["Closed here", "Writer stopped"]);
});

test("a plan and a page that wait for the person are told as what they are, and not as a tool", async () => {
  const { wantOf } = await load("calls"), wait = (more: object) => ({ item: { body: { ...leave, title: "Review proposed plan", toolName: "ExitPlanMode", detail: "{\"plan\":\"x\"}", ...more } } });
  assert.equal(wantOf(wait({ subject: { kind: "plan", text: "# Sums by month\n\nFirst…" } }), "D:/work", say), "Go by Sums by month");
  assert.equal(wantOf(wait({ subject: { kind: "url", url: "https://maps.example/sign-in?x=1" } }), "D:/work", say), "Open maps.example");
});

test("a command is asked about in the sentence of whoever wants to run it, where the person can read that, and by what it is otherwise", async () => {
  const { leaveIn, wantOf } = await load("calls"), wait = (description?: string) => ({ item: { body: { ...leave, title: "Allow Bash?", toolName: "Bash", detail: JSON.stringify({ command: "ls -la photos", ...description && { description } }) } } });
  assert.deepEqual([wantOf(wait("See which photos there are."), "D:/work", say), wantOf(wait("看看有哪些照片"), "D:/work", say), wantOf(wait(), "D:/work", say)], ["See which photos there are", "Run ls -la photos", "Run ls -la photos"]);
  // All of it is still there to be read.
  assert.equal(leaveIn(wait("See which photos there are.").item.body).command, "ls -la photos");
});

test("a time that the person chooses is kept as Orca can keep it and read back as they chose it, and what it cannot keep is said", async () => {
  const { keptAs, nextOf, ruleOf } = await load("times"), cannot = { minutes: "one minute for all", every: "not so often", past: "gone", lastDay: "no last day" }, words = { times: { cannot, waits: "waits", hourly: String } }, zone = "Europe/Zurich", now = Date.UTC(2026, 11, 28, 12);
  for (const rule of [
    { kind: "daily", times: ["09:00"], weekdays: [1, 2, 3, 4, 5] }, { kind: "daily", times: ["07:30", "18:30"] }, { kind: "monthly", days: [1, 15], times: ["08:00"] },
    { kind: "interval", minutes: 15, from: "09:00", until: "18:00", weekdays: [6, 0].sort() }, { kind: "interval", minutes: 60 }, { kind: "interval", minutes: 120, from: "08:00", until: "20:00" }, { kind: "once", at: "2027-01-03T10:00" },
  ]) { const kept = keptAs(rule, zone, words, now); assert.deepEqual(ruleOf({ ...kept, timezone: zone }, words), rule, JSON.stringify(kept)); }
  const why = (rule: object) => keptAs(rule, zone, words, now).error;
  assert.deepEqual([why({ kind: "daily", times: ["09:00", "18:30"] }), why({ kind: "interval", minutes: 45 }), why({ kind: "once", at: "2026-12-28T12:00" }), why({ kind: "monthly", days: [-1], times: ["08:00"] })], Object.values(cannot));
  assert.deepEqual(nextOf({ rrule: "0 9 * * 1-5", timezone: zone }, 2, now).map((at: number) => new Date(at).toISOString()), ["2026-12-29T08:00:00.000Z", "2026-12-30T08:00:00.000Z"]);
  assert.deepEqual(ruleOf({ rrule: "FREQ=WEEKLY;BYDAY=MO,TU;BYHOUR=7;BYMINUTE=5" }, words), { kind: "daily", times: ["07:05"], weekdays: [1, 2] }, "as a companion keeps one");
  assert.deepEqual(ruleOf({ rrule: "0 9 1 6 *" }, words), { kind: "other", said: "0 9 1 6 *" });
  // One hour is not all day, whichever it is.
  for (const [rrule, times] of [["*/30 0 * * *", 2], ["*/15 9 * * *", 4], ["*/30 0,1 * * *", 4]] as const) { const rule = ruleOf({ rrule }, words), day = (rrule: string) => nextOf({ rrule, timezone: zone }, 200, now).filter((at: number) => at < now + 86_400_000).length; assert.deepEqual([day(keptAs(rule, zone, words, now).rrule), day(rrule)], [times, times], rrule); }
});

test("of something that is done at its time only what the person changed is changed, and it stays where it was", async () => {
  const { AS_IT_IS, draftOf, toldOf } = await load("times"), words = { times: { cannot: {}, waits: "waits", tells: {} } }, main = { id: "p::D:/shop", folder: "D:/shop", isMain: true }, copy = { id: "p::D:/copy", folder: "D:/copy", isMain: false }, project = { id: "p", folder: "D:/shop", workspaces: [main, copy] };
  const all = { projects: [project], plugins: [{ id: "calls", reaches: ["ann"] }], companions: [{ id: "ann", maker: "claude", ...nowhere }, { id: "kai", maker: "codex", ...nowhere }], home: { workspaces: [{ id: "home", isMain: true }] }, told: (prompt: string, about?: { folder: string }) => about ? `In ${about.folder}\n\n${prompt}` : prompt };
  const one = (more: object) => ({ id: "t", name: "Sums", prompt: "Add them up.", agentId: "claude", workspaceId: copy.id, workspaceMode: "existing", rrule: "*/30 0 * * *", timezone: "Europe/Zurich", enabled: false, missedRunGraceMinutes: 90, ...more }), told = (kept: object, change: object, project?: object) => { const of = one(kept), draft = draftOf(of, { projects: all.projects, prompt: of.prompt, project }, words); return [draft.place, toldOf({ ...draft, ...change }, { one: of, draft }, all, words).updates]; };
  assert.deepEqual(told({}, { title: "Totals" }), [AS_IT_IS, { name: "Totals" }], "neither when nor where, nor that it is off");
  assert.deepEqual(told({ workspaceMode: "new_per_run", workspaceId: null }, { title: "Totals" }), [AS_IT_IS, { name: "Totals" }]);
  assert.deepEqual(told({}, { place: "p" })[1], { workspace: "id:p::D:/shop", workspaceMode: "existing" });
  const bot = { botId: "ann", runsIn: "chat", resultsTo: "none" };
  assert.deepEqual(told({ bot, workspaceId: "folder:ann" }, { place: "p" }), ["", { prompt: "In D:/shop\n\nAdd them up." }]);
  assert.deepEqual(told({ bot, workspaceId: "folder:ann" }, { who: "kai" })[1], { agentId: "codex", bot: { ...bot, botId: "kai" } });
  assert.deepEqual(told({ bot, workspaceId: "folder:ann" }, { tell: "owner" })[1], { bot: { ...bot, resultsTo: "owner" } });
  assert.deepEqual(told({ bot: { ...bot, resultsTo: "owner" }, workspaceId: "folder:ann" }, { who: "kai" })[1], { agentId: "codex", bot: { ...bot, resultsTo: "chat", botId: "kai" } }, "nobody is told where he does not reach them");
  // Orca takes nothing that is done once and comes round as well.
  assert.deepEqual(((one: { updates: Record<string, any> }) => [new Date(one.updates.dtstart).getUTCFullYear(), !!one.updates.once.by])(toldOf({ title: "Sums", prompt: "Add them up.", rule: { kind: "once", at: `${new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)}T10:00` }, zone: "Europe/Zurich", who: "ann", place: "", missed: "run-once" }, undefined, all, words)), [9999, true]);
  const { updates: { dtstart, ...anew } } = toldOf({ title: "Sums", prompt: "Add them up.", rule: { kind: "daily", times: ["09:00"] }, zone: "Europe/Zurich", who: "agent/codex", place: "", missed: "run-once" }, undefined, all, words);
  assert.ok(dtstart);
  assert.deepEqual(anew, { name: "Sums", prompt: "Add them up.", missedRunGraceMinutes: 720, rrule: "0 9 * * *", timezone: "Europe/Zurich", agentId: "codex", workspace: "id:home", workspaceMode: "existing" });
});

test("what is otherwise in a copy is told of each file once, from where it began to how it is now, and nothing of one that came and went", async () => {
  const { changesIn, standsOf } = await load("copies"), before = host.call, blob = (originalContent: string, modifiedContent: string) => ({ kind: "text", originalContent, modifiedContent });
  const branched = { summary: { status: "ready", baseRef: "main", baseOid: "1", headOid: "2", mergeBase: "1", commitsAhead: 1 }, entries: [{ path: "a.txt", status: "modified" }, { path: "gone.txt", status: "added" }] };
  const answers: Record<string, (params: any) => unknown> = {
    "git.status": () => ({ entries: [{ path: "a.txt", status: "modified", area: "staged" }, { path: "a.txt", status: "modified", area: "unstaged" }, { path: "gone.txt", status: "deleted", area: "unstaged" }, { path: "new.txt", status: "untracked", area: "untracked" }], upstreamStatus: { hasUpstream: false, ahead: 0, behind: 0 } }),
    "repo.baseRefDefault": () => ({ defaultBaseRef: "main", remoteCount: 1 }), "git.branchCompare": () => branched,
    "git.branchDiff": ({ filePath }) => filePath === "a.txt" ? blob("one\n", "two\n") : blob("", "x\n"), "git.diff": ({ filePath }) => filePath === "a.txt" ? blob("two\n", "three\n") : filePath === "new.txt" ? blob("", "n\n") : blob("x\n", ""),
  };
  host.call = async (_, { method, params }) => answers[method]!(params);
  const stands = await standsOf({ id: "p" }, { id: "p::copy" }), { files } = await changesIn({ id: "p::copy" }, stands);
  host.call = before;
  assert.deepEqual([stands.unsent, stands.isSent], [1, false], "nobody else has it yet");
  assert.deepEqual(files.map(({ path, status, before, after }: any) => [path, status, before, after]), [["a.txt", "modified", ["one"], ["three"]], ["new.txt", "added", [], ["n"]]]);
  const many = await (async () => { host.call = async () => ({ kind: "text" }); const names = (of: string) => Array.from({ length: 300 }, (_, n) => ({ path: `${of}${n}`, status: "modified" })); return changesIn({ id: "p::copy" }, { uncommitted: names("now"), branched: { ...branched, entries: names("before") } }).finally(() => { host.call = before; }); })();
  assert.deepEqual([many.files.every(({ path }: any) => path.startsWith("now")), many.rest.length], [true, 300], "what is to be committed is shown first, and the rest is named");
});

test("a copy goes with what the person was told goes with it, and stays where that is not all of it any more", async () => {
  const { lossOf, removeCopy } = await load("copies"), before = host.call, project = { id: "p" }, tree = { id: "p::copy" }, removed: object[] = [];
  let entries: object[] = [], apart = { count: 1, samplePaths: [".env"], complete: true };
  host.call = async (_, { method, params }) => method === "git.status" ? { entries } : method === "git.atRiskLocalFiles" ? apart : method === "repo.baseRefDefault" ? { defaultBaseRef: null, remoteCount: 0 } : (removed.push(params), {});
  const told = await lossOf(project, tree);
  assert.deepEqual([told.files, told.apart], [[], [".env"]]);
  entries = [{ path: "late.txt", status: "untracked", area: "untracked" }];
  const more = await removeCopy(project, tree, told);
  assert.deepEqual([more.files, removed], [["late.txt"], []]);
  assert.equal(await removeCopy(project, tree, more), undefined);
  entries = [];
  await removeCopy(project, tree, await lossOf(project, tree));
  // Where nobody could tell, the person was told that.
  await removeCopy(project, tree, undefined);
  host.call = before;
  assert.deepEqual(removed.map(({ force }: any) => force), [true, false, true], "Orca looks once more by itself where nothing was to be lost");
});

test("that a limit is nearly used up is said only where no other account could take over", async () => {
  const { nearOf } = await load("accounts"), say = { windows: { weekly: "A week" }, near: (...of: unknown[]) => of.join(" ") };
  const one = (used: number, more = {}) => ({ accountId: `at ${used}`, limits: { weekly: { usedPercent: used, windowMinutes: 10_080, resetsAt: null } }, ...more }), near = (...accounts: unknown[]) => nearOf({ agent: "claude", accounts }, [{ agent: "claude", name: "Claude" }], say)?.text;
  assert.deepEqual([near(one(90, { selected: true })), near(one(50, { selected: true }))], ["Claude A week 90 ", undefined]);
  assert.deepEqual([near(one(90, { selected: true }), one(10)), near(one(90, { selected: true }), one(10, { off: true }), one(100, { usedUp: {} }))], [undefined, "Claude A week 90 "], "one that is kept out or used up takes over from nobody");
});

test("while more is written, what stands above it stays the very same", () => {
  // Made again, all of a long conversation is drawn again for every few letters.
  const rows = [turn("a", 110), row("a", 111, asked("One?")), row("a", 150, words("One.")), turn("b", 310, "running"), row("b", 311, asked("Two?"))], now = (text: string) => read([...rows, row("b", 320, words(text))], { since: 310 });
  const before = now("Tw"), after = now("Two");
  assert.deepEqual(told(before).slice(0, 4), ["You: One?", "Writer: One.", "Writer done", "You: Two?"]);
  before.slice(0, 4).forEach((entry, at) => assert.equal(entry, after[at]));
});

test("a command is told by what it does, and one that was cut off as stopped", () => {
  const run = (command: string, more = {}) => ({ kind: "tool-call", name: "Bash", input: { command }, state: "completed", ...more }) as unknown as ItemBody, long = "cd \"/d/Work\" && npm test";
  const entries = read([turn("a", 300), row("a", 310, run(long)), row("a", 320, run("cd /d/elsewhere && ls")), row("a", 330, run("make", { state: "failed", output: { head: "Tool permission request failed: AbortError: Stream closed" } })), row("a", 800, words("Done."))]);
  assert.deepEqual(entries.flatMap(entry => entry.kind === "work" ? entry.work.calls.map(({ target, input, state }) => [target, input, state]) : []), [["npm test", long, "done"], ["cd /d/elsewhere && ls", "cd /d/elsewhere && ls", "done"], ["make", "make", "stopped"]]);
});

test("a step is told in the words of whoever took it where the person can read them, a tool of Daoris's own by what it does, and a command that ended otherwise calls nobody to it", () => {
  const did = (name: string, input: object, more = {}) => ({ kind: "tool-call", name, input, state: "completed", ...more }) as unknown as ItemBody, kept = { headline: "The day comes first" };
  const entries = read([turn("a", 300), row("a", 310, did("Bash", { command: "ls", description: "See which photos there are." })), row("a", 320, did("Bash", { command: "git status", description: "看看有没有改动" }, { state: "failed", output: { head: "Exit code 128" } })), row("a", 330, did("daoris/project_remember", kept)), row("a", 340, did("mcp__daoris__project_remember", kept)), row("a", 350, did("Write", { file_path: "D:\\work\\a.md", content: "" }, { state: "failed", output: { head: "No room" } }))]);
  assert.deepEqual(entries.flatMap(entry => entry.kind === "work" ? entry.work.calls.map(({ says, target, error }) => says ?? [target, error]) : []), ["See which photos there are", ["git status", undefined], ...Array(2).fill("For all here: The day comes first"), ["a.md", "No room"]]);
});

test("a change of several files is told by their names in the folder, and each stands once among what was made", () => {
  const at = (name: string) => `D:\\work\\${name}`, head = `diff --git a/${at("a.js")} b/${at("a.js")}\n--- a/${at("a.js")}\n+++ b/${at("a.js")}\n@@ -1,1 +1,1 @@\n-1\n+2\ndiff --git a/${at("b.js")} b/${at("b.js")}\n--- /dev/null\n+++ b/${at("b.js")}\n@@ -0,0 +1,1 @@\n+3\n`;
  const entries = read([turn("a", 110, "completed", { completedAt: 200 }), row("a", 150, { kind: "diff", path: "2 files", paths: [at("a.js"), at("b.js")], patch: { head } } as unknown as ItemBody), row("a", 200, words("Done."))]), { items } = madeIn("w", entries, [{ path: "a.js", at: 150 }, { path: "b.js", at: 150 }]) as { items: { place?: string }[] };
  assert.deepEqual(entries.flatMap(entry => entry.kind === "work" ? entry.work.calls.map(({ kind, target, files }) => [kind, target, files]) : []), [["edit", "a.js", 2]]);
  assert.deepEqual(items.flatMap(({ place }) => place ?? []).toSorted(), ["a.js", "b.js"]);
});

test("that somebody went on after Daoris was opened again is one thing to say, and what they noted is told as it stands there", () => {
  const again = "Orca asked this agent to continue after a restart. Your own prompt was not re-sent.", noted = { kind: "status", text: "Memory updated · 1 added", botMemoryUpdated: { added: ["Likes tea"], removed: [], topics: [], otherChanges: 0 } };
  const entries = read([turn("a", 110, "interrupted"), row("a", 111, asked("Bake.")), turn("b", 300), row("b", 301, asked("Go on.", { origin: "restart" })), row("b", 302, { kind: "status", text: again } as unknown as ItemBody), row("b", 310, words("Baked.")), row("b", 320, noted as unknown as ItemBody)]);
  assert.deepEqual(told(entries), ["You: Bake.", "Writer stopped", again, "Writer: Baked.", "Noted Likes tea (1)", "Writer done"]);
});

test("a step that leave is still asked for is not told as running, and what is already running beside it is", () => {
  const run = (command: string) => ({ kind: "tool-call", name: "Bash", input: { command }, state: "running" }) as unknown as ItemBody, asks = { ...leave, title: "Allow Bash?", detail: JSON.stringify({ command: "publish" }, null, 2), resolution: { state: "pending" } } as unknown as ItemBody;
  const entries = read([turn("a", 110, "running"), row("a", 115, write("completed")), row("a", 120, run("build")), row("a", 130, asks), row("a", 140, run("publish"))], { since: 110 });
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
  const { items } = madeIn("w", read([turn("a", 110), row("a", 120, made), row("a", 130, words("Now better.")), row("a", 140, changed), row("a", 150, words("Done."))])) as { items: { changes?: { path: string; added: number; removed: number }[] }[] };
  assert.deepEqual(items.flatMap(({ changes = [] }) => changes), [{ path: "notice.md", added: 4, removed: 0 }]);
});

test("what an agent writes down for itself is nothing that it made", () => {
  const brief = { kind: "tool-call", name: "Write", input: { file_path: `D:\\data\\chat-scratch\\${"0a".repeat(16)}\\brief.md`, content: "Lend the tables." }, state: "completed" } as unknown as ItemBody;
  const made = madeIn("w", read([turn("a", 110), row("a", 115, asked("A notice, please.")), row("a", 120, brief), row("a", 130, write("completed")), row("a", 150, words("Done."))]));
  assert.deepEqual(made.items.flatMap(({ kind, title, changes }: { kind: string; title: string; changes?: unknown[] }) => kind === "change" ? [changes!.length] : [title]), [1, "notice.md"]);
  // One step can write both, in any order.
  const paths = [brief, write("completed")].map(body => (body as unknown as { input: { file_path: string } }).input.file_path), one = (all: string[]) => madeIn("w", [{ kind: "work", id: "s", work: { id: "s", calls: [{ id: "c", kind: "edit", state: "done", target: all[0], files: 2, output: all.map(path => ({ type: "diff", path, before: "a", after: "b" })) }] } }] as unknown as ConversationEntry[]);
  for (const all of [paths, paths.toReversed()]) assert.deepEqual(one(all).items.flatMap(({ place }: { place?: string }) => place ?? []), [paths[1]]);
  const patch = (all: string[]) => ({ kind: "diff", path: `${all.length} files`, paths: all, patch: { head: all.map(path => `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -1,1 +1,1 @@\n-1\n+2\n`).join("") } }) as unknown as ItemBody;
  for (const all of [paths, paths.toReversed()]) assert.deepEqual(madeIn("w", read([turn("a", 110), row("a", 120, patch(all!))])).items.flatMap(({ place }: { place?: string }) => place ?? []), ["notice.md"]);
});

test("where somebody was sent off it is told whose agent that is, in which project, and what came of it, and one who was stopped as stopped", () => {
  const rows = [turn("a", 110), row("a", 111, asked("A fair in March.")), row("a", 190, { kind: "agent-start", dispatchId: "d", worker: { name: "Tables" }, task: "All there are." } as unknown as ItemBody)];
  const stood = (is: string) => (entriesOf({ room: { id: "w", folder: "D:/work", seats: [seat] }, sessions: { w: rows }, turns: {}, stands: new Map([["d", { maker: "two", is, where: "Store", said: "18 of them" }]]), people, say }) as ConversationEntry[]).flatMap(entry => entry.kind === "handoff" ? [[entry.handoff.to.name, entry.handoff.state, entry.handoff.outcome]] : [])[0];
  assert.deepEqual(["done", "stopped", "failed"].map(stood), [["two · Store", "returned", "18 of them"], ["two · Store", "stopped", "18 of them"], ["two · Store", "failed", "18 of them"]]);
});

test("what somebody made who was sent off goes with the words they were sent off for, whatever was asked since, and in a room with the words that were said there", () => {
  const sent = (dispatchId: string, there: string) => ({ kind: "agent-start", dispatchId, worker: { name: "Tables", party: { orcaSessionId: there } }, task: "All there are." }) as unknown as ItemBody, back = (there: string) => asked("18 of them.", { from: { senders: [{ name: "Tables", party: { orcaSessionId: there } }] } });
  const rows = [turn("a", 110, "completed", { completedAt: 210 }), row("a", 111, asked("A fair in March.")), row("a", 190, sent("d", "lend")), turn("b", 3500, "completed", { completedAt: 4000 }), row("b", 3500, asked("What day is it?")), row("b", 3600, words("Monday.")), turn("c", 8100, "completed", { completedAt: 9000 }), row("c", 8100, back("lend")), row("c", 8200, sent("e", "look")), row("c", 8900, words("There are 18."))];
  const asks = askedIn({ seats: [seat] }, { sessions: { w: rows } }) as Map<string, string>, first = rows[1]!.itemId;
  assert.deepEqual([...asks], [["d", first], ["e", first]], "and so does what was sent for once they were back");
  const lent = { id: "d", startedAt: 190 }, made = madeIn("w", read(rows), [{ path: "during.csv", at: 3700, by: lent }, { path: "named.csv", at: 5000, by: lent }, { path: "own.txt", at: 3700 }, { path: "mine.txt", at: 7000 }], asks) as { items: { turn: string; place?: string }[] };
  assert.deepEqual(made.items.flatMap(({ place, turn }) => place ? [[place, turn === first]] : []).sort(), [["during.csv", true], ["named.csv", true], ["own.txt", false]]);

  // Somebody is still at it as the person goes back to before those words. The answer before them wrote none of it.
  const all = [turn("n", 110, "completed", { completedAt: 210 }), row("n", 111, asked("A notice.")), row("n", 200, words("Done.")), turn("o", 3500, "completed", { completedAt: 3700 }), row("o", 3500, asked("Three cards.")), row("o", 3600, sent("h", "draw"))];
  const wentWith = (rows: Item[], at = 5000) => madeIn("w", read(rows), [{ path: "notice.md", at, by: { id: "h", startedAt: 3600 } }], askedIn({ seats: [seat] }, { sessions: { w: rows } })).items.flatMap(({ place, turn }: { place?: string; turn: string }) => place ? turn : []);
  assert.deepEqual([wentWith(all), wentWith(all.slice(0, 3))], [[all[4]!.itemId], [""]]);
  // Whoever sent them is woken as they come back, and goes on in the same file: how it is now is her work, and nobody's later.
  const woken = [...all.slice(0, 3), turn("p", 6000, "completed", { completedAt: 6500 }), row("p", 6000, back("draw")), row("p", 6100, write("completed")), row("p", 6400, words("They are here."))], hers = all[1]!.itemId;
  assert.deepEqual([wentWith(woken, 6101), wentWith(woken, 9500)], [[hers], [hers, ""]]);

  const lines = [["one", "owner", "op-1"], ["two", "owner", "op-2"], ["three", "bot", "op-3"]].map(([id, kind, operationId]) => ({ id, author: { kind }, createdAt: 1, turns: [{ operationId }] })), told = (id: string) => ({ ...row("r", 5, asked("In Orca's words.")), itemId: `orca:${id}` });
  assert.deepEqual([...askedIn({ group: {}, seats: [seat] }, { lines, sessions: { w: [told("op-1"), row("r", 6, sent("f", "x")), told("op-3"), row("r", 7, sent("g", "y"))] } })], [["f", "said-one"], ["g", "said-two"]]);
});

test("a conversation longer than what is told of it at first is read to its beginning", async () => {
  const { now, showRoom } = await load("store"), all = Array.from({ length: 5 }, (_, n) => ({ ...row("t", n, words(`${n}`)), itemId: `row-${n}`, sequence: n + 1 })), asks: number[] = [];
  host.call = async (name, { method, params } = {}) => { if (method !== "agentSession.history") return { replies: [], workers: [] }; const { sequence } = params.cursor, before = all.filter(one => one.sequence < sequence); asks.push(sequence); return { page: { epoch: "e", items: before.slice(-2), hasOlder: before.length > 2 } }; };
  notify("orca.told", { id: "status", event: { type: "status", session: { sessionId: "long", workspaceId: "store::D:/store", agent: "one", status: "idle", latestPrompt: "0", updatedAt: 5 } } });
  showRoom("long");
  notify("orca.told", { id: "talk/long", event: { type: "snapshot", sessionId: "long", page: { epoch: "e", items: all.slice(-2), hasOlder: true } } });
  for (let n = 0; n < 5; n++) await new Promise(next => setTimeout(next, 0));
  assert.deepEqual([now().sessions.long.map(({ itemId }: Item) => itemId), asks], [all.map(({ itemId }) => itemId), [4, 2]]);
  showRoom(undefined);
  notify("orca.told", { id: "status", event: { type: "removed", sessionIds: ["long"] } });
});

test("what a command made is there with the answer it was made for, and nothing that changed while nobody was at work", () => {
  const entries = read([turn("a", 110, "completed", { completedAt: 200 }), row("a", 111, asked("Copy them.")), row("a", 150, write("completed")), row("a", 200, words("Done.")), turn("b", 9000, "completed", { completedAt: 9500 }), row("b", 9001, asked("Brighter.")), row("b", 9500, words("Done."))]);
  const { items } = madeIn("w", entries, [{ path: "moon.png", at: 9400 }, { path: "mine.txt", at: 5000 }, { path: "notice.md", at: 160 }, { path: "old/sea.png", at: 140 }]) as { items: { turn: string; place?: string; kind: string }[] };
  assert.deepEqual(items.filter(({ place }) => place).map(({ turn, place, kind }) => [turn === items[0]!.turn, place, kind]), [[true, "old/sea.png", "image"], [true, "notice.md", "document"], [false, "moon.png", "image"]]);
});

test("what somebody may do is what the person said last: for this conversation, or else of the companion, or else of everybody, and with every maker", () => {
  const one = { maker: "one", model: "large", permissions: "auto" }, may = (...how: unknown[]) => runsOf(...how).permissions;
  assert.deepEqual([may(one, { maker: "two", permissions: "ask" }, "full-access"), may(one, { maker: "two" }, "full-access"), may({ maker: "one" }, undefined, "full-access")], ["ask", "auto", "full-access"]);
  assert.deepEqual(["one", "two"].map(maker => runsOf({ maker }, { maker: "two" }, "ask", { current: { model: "large" } }).model), [undefined, "large"], "what runs there now is no model of the next maker's");
  assert.deepEqual(((next: Record<string, unknown>) => [next.effort, next.standing])(runsOf({ maker: "one" }, { maker: "two" }, "ask", { current: { effort: "high" } })), [undefined, "high"], "how hard the one at work thinks is known also while another maker's is chosen");
  const at = (defaultEffort?: string) => levelOf({ maker: "one", effort: "max", standing: "high" }, { effort: "max" }, { efforts: ["low", "high"], defaultEffort }, "one");
  assert.deepEqual([at("low"), at()], ["low", "high"], "a level chosen before it was known that the model has none such: its own, or as before where nobody knows that");
});

test("what was chosen for new work stays until it has begun, and it begins with an agent alone, with a companion, or in a room of several", async () => {
  const { begin, startWith } = await load("desk"), { kept } = await load("kept"), { readProjects, readSettings } = await load("store"), choice = { maker: "two", model: "mini", permissions: "ask" };
  startWith({ choice });
  startWith({ place: { folder: "D:/work" } });
  assert.deepEqual([kept("start"), JSON.parse(stored["daoris.start"]!)], Array(2).fill({ people: [], place: { folder: "D:/work" }, choice }));

  let done: [string, Record<string, any>][] = [];
  const main = (id: string) => ({ id, folder: id, workspaces: [{ id: `${id}-own`, isMain: true, folder: id }] });
  host.call = async (name, params) => {
    if (name === "project.list") return { projects: [main("photos")], home: main("home") };
    if (name === "settings.read") return { permissions: "auto", listens: {} };
    if (name === "project.open") return { project: "new", workspace: "new-own" };
    if (name === "orca.act") { done.push([params.method, params.fields]); return {}; }
    if (name === "project.about" || name === "room.say") { done.push([name, params]); return {}; }
    if (name !== "orca.call") return [];
    done.push([params.method, params.params]);
    return { sessionId: "s", group: { id: "g", revision: 1 } };
  };
  await Promise.all([readProjects(), readSettings()]);
  const began = async (start: object, text = "Go on.") => { done = []; const id = await begin(text, [], { people: [], ...start }, say); return [id, done] as const; }, text = (fields: Record<string, any>) => fields.body.blocks[0].text;
  const [, alone] = await began({ choice, place: { folder: "D:/work" } });
  assert.deepEqual(alone.map(([method, { worktree, agent, options, body }]) => [method, worktree, agent, options, body?.blocks[0].text]), [["agentSession.create", "id:new-own", "two", { model: "mini", permissionMode: "ask" }, undefined], ["agentSession.send", undefined, undefined, undefined, "Go on."]]);
  const [, nowhere] = await began({});
  assert.deepEqual([nowhere[0]![1].worktree, nowhere[0]![1].options], ["id:home-own", { permissionMode: "auto" }], "what belongs to no project has a folder too, and may do what everybody may");
  const [one, withOne] = await began({ people: ["ann"], place: { project: "photos" } });
  assert.deepEqual([one, withOne.map(([method]) => method), withOne[0]![1], withOne[1]![1], text(withOne[2]![1])], ["s", ["bots.session.start", "project.about", "agentSession.send"], { botId: "ann" }, { id: "s", project: "photos" }, "Go on."], "where it is to be done the host tells her, and the words stay the person's");
  assert.deepEqual((await began({ people: ["ann"], place: { project: "photos" }, alone: true }))[1][1]![1], { id: "s", project: "photos", alone: true });
  assert.deepEqual((await began({ people: ["ann"] }))[1][1]![1], { id: "s" }, "a conversation that was begun before and never spoken in is about nothing now");
  const [several, withTwo] = await began({ people: ["ann", "kai"] }, "Dinner on Friday\nfor six");
  assert.deepEqual([several, withTwo.map(([method, { name, botIds, text, to, id }]) => [method, name ?? text ?? id, botIds ?? to])], ["g", [["bots.groups.create", "Dinner on Friday", ["ann", "kai"]], ["bots.groups.update", undefined, undefined], ["project.about", "g", undefined], ["room.say", "Dinner on Friday\nfor six", []]]]);
  assert.deepEqual(withTwo[1]![1], { groupId: "g", revision: 1, replyMode: { kind: "all" } }, "all of them answer there");
});

test("whoever was picked by name goes along with the words, and those wait for who is to answer there, and stay where nothing came of that", async () => {
  const { begin, callable, letAnswer, pickedIn, speak } = await load("desk"), group = { id: "g", revision: 1 }, room = { id: "g", group, seats: [] }, done: [string, Record<string, any>][] = [], who = (name: string) => ({ id: name, who: { id: `companion/${name}`, name } });
  const [source] = callable([who("ann"), who("kai")], say), pick = (at: number) => { const { id, label } = source!.items[at]; return { kind: source!.id, id, label, text: `@${label}` }; };
  assert.deepEqual([["Ask", pick(1), " to"], [pick(0), pick(2), "!"], ["@kai"]].map(draft => pickedIn(draft, ["ann", "kai"])), [["kai"], ["ann", "kai"], []]);
  assert.equal(callable([who("kai")], say)[0]!.items[0].id, "kai", "whoever is left alone in a room can be called too");

  let revision = 4, update = async () => {};
  host.call = async (name, params) => {
    if (name !== "orca.call") return done.push([name, params]), {};
    if (params.method === "bots.groups.list") return { groups: [{ ...group, revision, members: [], createdAt: 1 }] };
    done.push([params.method, params.params]);
    if (params.method === "bots.groups.update") { await update(); revision++; }
    return { group };
  };
  const changes = [letAnswer("g", { kind: "mentions" }, say), letAnswer("g", { kind: "all" }, say)];
  await speak(room, "Ask@kai", [], { picked: ["kai"] });
  await Promise.all(changes);
  assert.deepEqual(done.map(([name, { revision, replyMode, picked }]) => [name, revision ?? picked, replyMode?.kind]), [["bots.groups.update", 4, "mentions"], ["bots.groups.update", 5, "all"], ["room.say", ["kai"], undefined]]);
  done.length = 0;
  update = async () => { throw new Error("Somebody else changed it"); };
  await assert.rejects(letAnswer("g", { kind: "mentions" }, say), /Somebody else changed it/);
  await assert.rejects(speak(room, "For whoever is named", []), /Somebody else changed it/);
  assert.deepEqual(done.map(([name]) => name), ["bots.groups.update"], "it was not sent as it was before");
  await speak(room, "Then as it is", []);
  assert.equal(done.at(-1)![0], "room.say");
  update = async () => {};
  await begin("Ask@kai", [], { people: ["ann", "kai"] }, say, ["kai"]);
  assert.deepEqual(done.at(-1)![1].picked, ["kai"]);
});

test("models that take long to be read are waited for, and where nothing came of it the person has them read again by looking for one", async () => {
  const { readModels, now } = await load("store"), asked: object[] = [], model = { id: "mini", label: "Mini", isDefault: true }, long = { models: [], listingInProgress: true }, answers: object[] = [long, long, { models: [], unread: true }, long, { models: [model] }, { models: [model] }];
  host.call = async (name, params) => { if (name !== "makers.models") return {}; asked.push(params); return answers.shift()!; };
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
  host.call = (name, params) => name === "makers.models" ? new Promise(answer => asked.push({ params, answer })) : Promise.resolve(name === "accounts.subscribe" ? now().accounts : name === "project.list" ? { projects: [] } : name === "orca.call" ? { groups: [], automations: [] } : []);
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

test("a conversation stays in the list while others are told of, and one that found its name has it there", async () => {
  const { now } = await load("store"), status = (sessionId: string) => ({ sessionId, workspaceId: "photos::D:/photos", agent: "one", status: "idle", latestPrompt: `Do ${sessionId}`, updatedAt: 1 }), hear = (event: object) => notify("orca.told", { id: "status", event }), listed = () => now().rooms.map(({ id, name, first }: { id: string; name?: string; first: string }) => [id, name ?? first]);
  hear({ type: "snapshot", sessions: [status("a")] });
  hear({ type: "status", session: status("b") });
  // It comes with no conversation at all where only a name was found.
  hear({ type: "snapshot", sessions: [], conversationNames: [{ sessionId: "a", conversationName: "Dinner" }] });
  assert.deepEqual(listed(), [["a", "Dinner"], ["b", "Do b"]]);
  hear({ type: "removed", sessionIds: ["a"] });
  assert.deepEqual(listed(), [["b", "Do b"]]);
});

test("what a companion wants decided waits for the person as a question does, and is answered on what it is about", async () => {
  const { now, readCompanions } = await load("store"), ann = { id: "ann", name: "Ann", maker: "one", folder: "D:/ann", workspace: "folder:ann", chat: "home", chats: ["home"], ...nowhere }, asked: object[] = [];
  const item = { uid: "u", owner: { botId: "ann" }, title: "Dinner", status: "needs_you", chat: { id: "home" }, lastActivityAt: 5, question: { eventId: "e2", text: "There is one tree left.\n\nPear or plum?\n   - Pear", decisions: [{ question: "Pear or plum?", replies: [{ label: "Pear", recommended: true }, { label: "Plum", recommended: false }] }] } };
  host.call = async (name, params) => { if (name === "companion.list") return [ann]; if (params.method === "bots.activity") return { activity: { workers: [], completed: [] } }; asked.push(params); return { items: [structuredClone(item), { ...item, uid: "later", snoozedUntil: Date.now() + 60_000 }, { ...item, uid: "other", status: "working", question: null }] }; };
  await readCompanions();
  const [first] = now().waiting;
  assert.deepEqual([first.room.id, first.seat.name, first.item.body.questions.map(({ question, options }: any) => [question, options.map(({ label }: any) => label)])], ["home", "Ann", [["Pear or plum?", ["Pear", "Plum"]]]]);
  assert.deepEqual([now().waiting.length, now().items.length], [1, 3], "what was put off, and what goes on without the person, is there and does not ask");
  await readCompanions();
  assert.equal(now().waiting[0].item, first.item, "an answer that is being written stays with it");
  host.call = async name => name === "companion.list" ? [ann] : { items: [], activity: { workers: [], completed: [] } };
  await readCompanions();
  assert.deepEqual(now().waiting, []);
});

test("a conversation from before can only be read, and words that were not sent there are kept and go into a new one", async () => {
  const { now, readSettings } = await load("store"), { kept, keep } = await load("kept"), { goOnFrom, unsentIn } = await load("before"), left = { rooms: [{ id: 12, name: "Holiday", sessions: ["old"], unsaid: [{ text: "And the wine?", files: ["D:/kept/list.txt"] }] }] };
  host.call = async name => name === "settings.read" ? { permissions: "ask", listens: {}, about: {}, left } : [];
  await readSettings();
  notify("orca.told", { id: "status", event: { type: "status", session: { sessionId: "old", workspaceId: "D:\\photos", agent: "one", status: "idle", latestPrompt: "# Your work here\n\nthe person: Sort them.", updatedAt: 1 } } });
  const room = now().rooms.find(({ id }: { id: string }) => id === "old");
  assert.equal(room.first, "Sort them.");
  assert.deepEqual([room.isBefore, room.name, now().rooms.find(({ id }: { id: string }) => id === "b").isBefore], [true, "Holiday", undefined]);
  keep("drafts", { "room/12": ["Not sent yet"] });
  keep("files", { "room/12": [{ id: "f", name: "sea.png", path: "D:/kept/sea.png" }] });
  const unsent = unsentIn(left, kept("drafts"), kept("files"), []);
  assert.deepEqual(unsent.map(({ id, room, draft, files }: any) => [id, room, draft, files.length]), [["room/12", "Holiday", ["Not sent yet"], 1], ["unsaid/12/0", "Holiday", ["And the wine?"], 1]]);
  goOnFrom(room, unsent);
  assert.deepEqual([kept("drafts"), kept("files").start.map(({ path }: { path: string }) => path), kept("before").done], [{ start: ["Not sent yet", "\n\n", "And the wine?"] }, ["D:/kept/sea.png", "D:/kept/list.txt"], ["unsaid/12/0"]]);
});

test("words that were not sent go along where a conversation can only be read, behind what is being written to somebody else", async () => {
  const { goOnFrom, hasUnsent } = await load("before"), { kept, keep } = await load("kept"), { addToDraft } = await load("desk"), gone = { id: "gone", project: "p", seats: [] };
  keep("start", { people: ["ann"] });
  keep("drafts", { start: ["Dear Ann"], "room/gone": ["Try it once more"] });
  keep("files", { start: [], "room/gone": [{ id: "f", name: "a.png", path: "D:/kept/a.png" }] });
  keep("quotes", { "room/gone": [{ id: "q", text: "As it was" }] });
  assert.ok(hasUnsent(gone, []));
  goOnFrom(gone, []);
  assert.deepEqual([kept("start").people, kept("drafts"), kept("files").start.map(({ path }: { path: string }) => path), Object.keys(kept("quotes"))], [["ann"], { start: ["Dear Ann", "\n\n", "Try it once more"] }, ["D:/kept/a.png"], ["start"]]);
  assert.ok(!hasUnsent(gone, []));
  addToDraft("room/new", ["Water them."]);
  assert.deepEqual(kept("drafts")["room/new"], ["Water them."]);
  for (const name of ["drafts", "files", "quotes"]) keep(name, {});
  goOnFrom(gone, []);
  assert.deepEqual([kept("start").people, kept("start").place], [[], { project: "p" }]);
});

test("what is written and not handed in is there again, unless what it was about has changed", async () => {
  const { kept, leaveUnsaid, unsaidAt } = await load("kept"), was = { nature: "Calm" }, write = (value: unknown) => leaveUnsaid("time/ann", JSON.stringify(was), value);
  write({ nature: "Calm, and dry" });
  assert.deepEqual(unsaidAt("time/ann", was), { nature: "Calm, and dry" });
  assert.deepEqual(unsaidAt("time/ann", { nature: "Calm. Likes tea" }), { nature: "Calm. Likes tea" }, "she changed it herself since");
  write({ nature: "Calm" });
  assert.deepEqual(kept("unsaid"), {});
  write({ nature: "" });
  write(undefined);
  assert.deepEqual(kept("unsaid"), {});
});

test("what was put off asks again once its time has come though nobody tells of it, and what cannot be read now is not gone", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const { now, readCompanions } = await load("store"), ann = { id: "ann", name: "Ann", maker: "one", folder: "D:/ann", workspace: "folder:ann", chat: "home", chats: ["home"], ...nowhere }, item = { uid: "u", owner: { botId: "ann" }, title: "Dinner", status: "needs_you", chat: { id: "home" }, lastActivityAt: 5, snoozedUntil: 1_090_000, question: { eventId: "e2", text: "Pear?" } };
  let isAway = false;
  host.call = async (name, { method } = {}) => { if (name === "companion.list") return [ann]; if (isAway) throw new Error("away"); return method === "bots.activity" ? { activity: {} } : { items: [item] }; };
  await readCompanions();
  assert.equal(now().waiting.length, 0);
  t.mock.timers.tick(60_000);
  assert.equal(now().waiting.length, 0);
  t.mock.timers.tick(30_000);
  assert.equal(now().waiting.length, 1);
  isAway = true;
  await readCompanions();
  assert.equal(now().items.length, 1);
  host.call = async name => name === "companion.list" ? [] : {};
  await readCompanions();
  assert.equal(now().items.length, 0);
  // The page is told of that before the clock is given back.
  t.mock.timers.tick(100);
});

/** Ann has sent somebody off from the conversation `fair`, who is at work in the store, in the conversation `lend`. */
async function sending(also: (method: string, params: any) => unknown = () => undefined) {
  const store = await load("store"), ann = { id: "ann", name: "Ann", maker: "one", folder: "D:/ann", workspace: "folder:ann", chat: "home", chats: ["home", "fair"], ...nowhere };
  const helper = (more: object = {}) => ({ dispatchId: "d", taskId: "t", runId: "r", title: "Lend the tables", agent: "two", state: "working", chatSessionId: "lend", worktreeId: "store::D:/store", startedAt: 200, settledAt: null, summary: null, ...more });
  const projects = [{ id: "store", name: "Store", folder: "D:/store", workspaces: [{ id: "store::D:/store", folder: "D:/store", branch: "main", isMain: true }, { id: "store::D:/copy", folder: "D:/copy", branch: "lending", isMain: false }] }];
  const its = { workers: { fair: [helper()] } as Record<string, object[]>, tasks: [] as object[], isAway: false, helper };
  host.call = async (name, params = {}) => {
    const said = also(params.method ?? name, params.params ?? params);
    if (said !== undefined) return said;
    if (params.method === "orchestration.sessionWorkers") { if (its.isAway) throw new Error("away"); return { workers: its.workers[params.params.session] ?? [] }; }
    return name === "companion.list" ? [ann] : name === "project.list" ? { projects } : { activity: {}, items: [], entries: [], replies: [], tasks: its.tasks };
  };
  await Promise.all([store.readCompanions(), store.readProjects()]);
  const at = { fair: "folder:ann", lend: "store::D:/store" } as Record<string, string>, status = (sessionId: string, more: object = {}) => ({ sessionId, workspaceId: at[sessionId] ?? at.fair, agent: "one", status: "idle", latestPrompt: "A fair in March.", lastAssistantMessage: "I sent for the tables.", updatedAt: Date.now() + 1000, ...more });
  return Object.assign(its, {
    store, status, room: (id: string) => store.now().rooms.find((one: { id: string }) => one.id === id),
    stands: (id: string, more: object = {}) => notify("orca.told", { id: "status", event: { type: "status", session: status(id, more) } }),
    /** Orca tells that something is otherwise with those who were sent off from there. */
    moved: (sessionId = "fair") => notify("orca.told", { id: "orca", event: { type: "orchestrationSessionWorkersChanged", sessionId } }),
    begin: (...all: object[]) => notify("orca.told", { id: "status", event: { type: "snapshot", sessions: all } }),
    async end() {
      notify("orca.told", { id: "status", event: { type: "removed", sessionIds: Object.keys(store.now().statuses) } });
      host.call = async name => name === "companion.list" ? [] : { projects: [] };
      await Promise.all([store.readCompanions(), store.readProjects()]);
    }
  });
}

test("whoever sent somebody off is at work until they are back, and who that is, where they work and what came of it is told there and not in the list", async () => {
  const its = await sending(), { store: { now }, helper, room } = its, { isAtIt, isAway, isUnread } = await load("desk"), { awayIn } = await load("people");
  its.begin(its.status("fair"), its.status("lend", { agent: "two", status: "working" }));
  await soon();
  const are = () => ["fair", "lend"].map(id => [isAtIt(room(id)), isUnread(room(id), {}), isAway(room(id), {})]);
  assert.deepEqual([room("lend").helps, awayIn(now().helpers[0], now().projects, room("fair"))], [{ from: "fair", name: "Ann", companion: "ann" }, "Store"]);
  assert.deepEqual(are(), [[true, false, false], [true, false, false]], "she has said something, and is not done");

  // Orca has only the beginning of what they said in its list, and all of it with the task.
  its.workers.fair = [helper({ state: "completed", settledAt: 8000, summary: "18 of" })];
  its.tasks = [{ id: "t", result: JSON.stringify({ outcome: "succeeded", body: "18 of them", filesModified: ["lent.csv"] }) }];
  its.stands("lend", { agent: "two" });
  its.moved();
  await soon();
  assert.deepEqual(are(), [[false, true, false], [false, false, true]], "the one word to be read is hers");
  assert.equal(isAway(room("lend"), { lend: { archived: false } }), false, "unless the person wants it in the list");
  assert.deepEqual(now().helpers.map(({ said, files }: { said: string; files: string[] }) => [said, files]), [["18 of them", ["lent.csv"]]]);
  await its.end();
  assert.equal(now().helpers.length, 0);
});

test("how it stands with somebody who was sent off is as Orca has it last, also where it did not tell of it, or could not be read, or was slow", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let slow: Promise<unknown> | undefined;
  const its = await sending(method => { const held = method === "orchestration.sessionWorkers" ? slow : undefined; if (held) slow = undefined; return held; }), { helper } = its, { isAtIt } = await load("desk"), isOut = () => isAtIt(its.room("fair"));
  its.begin(its.status("fair"), its.status("lend", { status: "working" }));
  await settled();
  assert.equal(isOut(), true);

  // The person had them stop in their own conversation. Orca has no end of that, and does not tell whoever sent them.
  its.workers.fair = [helper({ state: "stopped" })];
  its.stands("lend");
  await settled();
  assert.equal(isOut(), false);
  its.workers.fair = [helper()];
  its.stands("lend", { status: "working" });
  await settled();
  assert.equal(isOut(), true, "and Orca had them go on");

  its.isAway = true;
  its.workers.fair = [helper({ state: "failed", settledAt: 8000 })];
  its.moved();
  await settled();
  assert.deepEqual([its.store.now().helpers.length, isOut()], [1, true], "what cannot be read now is not gone");
  its.isAway = false;
  t.mock.timers.tick(5000);
  await settled();
  assert.equal(isOut(), false);

  let answer!: (what: unknown) => void;
  slow = new Promise(done => { answer = done; });
  its.moved();
  its.moved();
  answer({ workers: [helper()] });
  await settled();
  assert.equal(isOut(), false, "what was asked first and answered last does not hold");
  await its.end();
  t.mock.timers.tick(5000);
});

test("a conversation is done once the last who was at work in it is, and that is told once, also where they came back with nothing", async t => {
  // What the page is still to be told of the test before comes by the real clock.
  await new Promise(next => setTimeout(next, 50));
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const its = await sending(), { onDone, isUnread } = await load("desk"), told: string[] = [], at = Date.now() + 1000, step = async () => { await settled(); t.mock.timers.tick(20); }, leave = onDone(({ id }: { id: string }) => told.push(id));
  its.begin(its.status("fair", { status: "working" }), its.status("lend", { status: "working" }));
  await step();
  its.stands("fair", { updatedAt: at });
  await step();
  t.mock.timers.tick(5000);
  assert.deepEqual(told, [], "she has only sent for the tables");

  // Whoever is back wakes her, and she goes on.
  its.workers.fair = [its.helper({ state: "completed", settledAt: at + 1 }), its.helper({ dispatchId: "e", chatSessionId: "lend" })];
  its.moved();
  await step();
  its.workers.fair = [its.helper({ state: "completed", settledAt: at + 1 }), its.helper({ dispatchId: "e", state: "failed", settledAt: at + 9 })];
  its.stands("lend");
  await step();
  its.stands("fair", { status: "working" });
  await step();
  t.mock.timers.tick(5000);
  assert.deepEqual(told.filter(id => id === "fair"), []);
  its.stands("fair", { updatedAt: at });
  await step();
  t.mock.timers.tick(5000);
  t.mock.timers.tick(5000);
  assert.deepEqual(told.filter(id => id === "fair"), ["fair"]);
  assert.equal(isUnread(its.room("fair"), { fair: { read: at } }), true, "that they came back with nothing is new to the person, though she has not said it");
  leave();
  await its.end();
  t.mock.timers.tick(5000);
});

test("once the person speaks in a helper's conversation it is one of theirs, and what is answered there is to be read", async () => {
  let entries: object[] = [];
  const its = await sending(method => method === "agentSession.conversationOutline" ? { entries } : undefined), { isAway, isUnread } = await load("desk"), is = () => [isAway(its.room("lend"), {}), isUnread(its.room("lend"), {})];
  its.workers.fair = [its.helper({ state: "completed", settledAt: 8000 })];
  its.begin(its.status("fair"), its.status("lend"));
  await soon();
  assert.deepEqual(is(), [true, false]);
  entries = [{ itemId: "x", timestamp: 9000 }];
  its.stands("lend", { latestPrompt: "And the chairs?", lastAssistantMessage: "Forty." });
  await soon();
  assert.deepEqual(is(), [false, true]);
  await its.end();
});

test("a helper who waits for the person is heard whichever was told first, that they wait or whose they are, and waits for what they are at now alone", async () => {
  const heard: string[] = [], its = await sending((name, params) => { if (name === "agentSession.subscribe") heard.push(params.sessionId); return undefined; }), { helperStands, now } = its.store;
  // They work in the home of whoever sent them off, and were at something else there before.
  its.workers.fair = [];
  its.begin(its.status("fair"), its.status("aside", { status: "attention" }));
  await soon();
  assert.equal(heard.includes("aside"), false);
  its.workers.fair = [its.helper({ chatSessionId: "aside", worktreeId: "folder:ann" }), its.helper({ dispatchId: "c", chatSessionId: "aside", worktreeId: "folder:ann", state: "completed", settledAt: 150, startedAt: 100 })];
  its.moved();
  await soon();
  assert.equal(heard.includes("aside"), true);
  assert.deepEqual(now().helpers.map((one: object) => helperStands(one, now().statuses)), ["needs-you", "done"]);
  await its.end();
});

test("a file is whose who named it, in the folder they were at work in, and what the person does there later is nobody's", async () => {
  const day = 86_400_000, found: Record<string, object[]> = { "store::D:/copy": [{ path: "report.md", at: 7000 }], "store::D:/store": [{ path: "a/list.md", at: 7000 }, { path: "b/list.md", at: 7000 }, { path: "lent.csv", at: 9_000_000 }, { path: "mine.txt", at: day }] };
  const its = await sending((name, params) => { if (name !== "talk.changed") return undefined; return found[params.workspace] ?? []; }), { changedSince, placeOf } = await load("results"), { helper } = its;
  const done = (id: string, result: object, more: object = {}) => { its.tasks.push({ id, result: JSON.stringify({ outcome: "succeeded", ...result }) }); return helper({ dispatchId: id, taskId: id, chatSessionId: `lend-${id}`, state: "completed", settledAt: 8000, ...more }); };
  its.workers = {
    fair: [done("copy", { body: "Written.", filesModified: ["report.md"] }, { worktreeId: "store::D:/copy" }), done("a", { body: "Done.", filesModified: ["a/list.md"] }), done("noted", { body: `${"All of them are here. ".repeat(30)}Noted in D:\\store\\lent.csv.` }), helper({ dispatchId: "left", chatSessionId: "lend", state: "stopped" })],
    feast: [done("b", { body: "Done.", filesModified: ["b/list.md"] })],
  };
  its.begin(its.status("fair"), its.status("feast"), its.status("lend", { updatedAt: 7500, statusStartedAt: 7500 }));
  await soon();
  const room = its.room("fair"), changed = await changedSince(room, { since: 100 }, { overview: { copy: (branch: string) => `Copy ${branch}` } }) as { path: string; from?: string; by: { id: string } }[];
  assert.deepEqual(changed.map(one => [placeOf({ ...one, place: one.path }, room.folder), one.from, one.by.id]).sort(), [["D:/copy/report.md", "Store · Copy lending", "copy"], ["D:/store/a/list.md", "Store", "a"], ["D:/store/lent.csv", "Store", "noted"]]);
  await its.end();
});

test("a turn that waited for the person as Daoris was closed waits for them still, until it is gone on with", async () => {
  const { now, readCuts } = await load("store"), { wantOf } = await load("calls"), wants = { cut: { wants: { approval: "leave", work: "work" } } }, session = (status: string) => ({ sessionId: "cut", workspaceId: "photos::D:/photos", agent: "one", status, latestPrompt: "Change it.", updatedAt: 1 });
  let sessions: object[] = [{ sessionId: "cut", latestPrompt: "Change it.", recordedAt: 7, activity: { state: "blocked", prompts: [{ kind: "approval", label: "Edit" }] } }, { sessionId: "nowhere", latestPrompt: "", recordedAt: 8 }];
  host.call = async (_, params) => params?.method === "agentSession.restartResumable" ? { sessions, failed: [] } : {};
  notify("orca.told", { id: "status", event: { type: "status", session: session("idle") } });
  await readCuts();
  const [one, ...more] = now().waiting;
  assert.deepEqual([one.room.id, wantOf(one, "", wants), more], ["cut", "leave", []]);
  sessions = [];
  notify("orca.told", { id: "status", event: { type: "status", session: session("working") } });
  await new Promise(next => setTimeout(next, 0));
  assert.deepEqual(now().waiting, []);
});

test("nothing of several is deleted where one of them cannot be, and a helper that did not stop is told of", async t => {
  const { removalOf, removeAll, stopHelper } = await load("desk"), group = { id: "g", revision: 1 }, room = { id: "g", group, seats: [] }, anew = { id: "t", thread: "t", group, seats: [] }, other = { id: "h/t", thread: "h/t", group: { id: "h", revision: 1 }, seats: [] }, alone = { id: "a", seats: [] }, done: string[] = [];
  const words = { remove: { thread: "not alone", home: (name: string) => `${name} stays`, sureRoom: String, sureRooms: (n: number, rooms: number) => `${n}/${rooms}` }, overview: { unstopped: "still at it", unstoppedToo: (n: number) => `${n} too` } };
  host.call = async (_, params) => { done.push(params?.method); return params?.method === "agentSession.delete" ? { outcome: "deleted" } : { groups: [] }; };
  const always = { id: "ann", isAlways: true, seats: [{ name: "Ann" }] };
  await assert.rejects(removeAll([alone, other], words, () => {}), /not alone/);
  await assert.rejects(removeAll([alone, always], words, () => {}), /Ann stays/);
  // Nor is that asked, as if it could be.
  assert.deepEqual([removalOf([other], [], words), removalOf([alone, always], [], words)], [{ cannot: "not alone" }, { cannot: "Ann stays" }]);
  assert.deepEqual(done, []);
  const gone: string[] = [];
  await removeAll([room, anew, alone], words, ({ id }: { id: string }) => gone.push(id));
  assert.deepEqual([gone, done.filter(name => name !== "bots.groups.list")], [["g", "a"], ["bots.groups.delete", "agentSession.delete"]]);
  assert.deepEqual([removalOf([room], [room, anew], words), removalOf([room, alone], [room, anew], words), removalOf([alone], [], words)], ["1", "2/1", undefined]);
  host.call = async () => ({ state: "stopped", helpers: [{ outcome: "stopped" }, { outcome: "unconfirmed" }] });
  await assert.rejects(stopHelper("d", words), /1 too/);
  host.call = async () => ({ state: "stopping", lastError: "no answer" });
  await assert.rejects(stopHelper("d", words), /still at it no answer/);
  // Orca waits a minute for an agent to start.
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const begun = Date.now(), over = async (stopped: Promise<unknown>) => { let is = ""; void stopped.then(() => { is = "stopped"; }, () => { is = "given up"; }); for (let n = 0; n < 1000 && !is; n++) { await settled(); t.mock.timers.tick(500); } return is; };
  const starts = (until: number) => { host.call = async () => { if (Date.now() < until) throw new Error("Dispatch d cannot stop from starting."); return { state: "stopped" }; }; };
  starts(begun + 50_000);
  assert.equal(await over(stopHelper("d", words)), "stopped", "one who is still starting is stopped once they have begun");
  starts(Infinity);
  assert.equal(await over(stopHelper("d", words)), "given up");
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

test("that a maker cannot be reached is said while it is asked again, and no longer once anything came of that", () => {
  const again = (attempt: number) => row("a", 120, { kind: "status", text: `One hit a temporary problem and is retrying. Retry ${attempt} of 10.`, failure: { kind: "providerRetrying", retry: { attempt, maxRetries: 10 } } } as unknown as ItemBody), rows = [turn("a", 110, "running"), row("a", 111, asked("Go on.")), again(4)];
  assert.deepEqual(retryIn(rows, say), { said: "One hit a temporary problem and is retrying. Retry 4 of 10.", times: 4 });
  assert.equal(retryIn([...rows, row("a", 130, words("One."))], say), undefined);
  assert.equal(retryIn([turn("a", 110, "interrupted"), ...rows.slice(1), turn("a", 300, "running"), row("a", 301, asked("Again."))], say), undefined, "nor in the turn after that");
  assert.deepEqual(told(read([turn("a", 110, "completed", { outcome: "failure" }), row("a", 111, asked("Go on.")), row("a", 115, { kind: "status", text: "Out of reach.", failure: { kind: "provider" } } as unknown as ItemBody), again(10)])).at(-1), "Writer failed: Out of reach.");
});

test("a turn that failed says why, once", () => {
  assert.deepEqual(told(read([turn("a", 110, "completed", { outcome: "failure" }), row("a", 111, asked("Go on.")), row("a", 120, { kind: "status", text: "Out of reach.", failure: { kind: "provider" } } as unknown as ItemBody)])), ["You: Go on.", "Writer failed: Out of reach."]);
  assert.deepEqual(told(read([turn("a", 110, "completed", { outcome: "failure" }), row("a", 111, asked("Go on."))])), ["You: Go on.", "Writer failed: It came to nothing."]);
});

test("that a mode holds only from the next words stands where the person chose it", () => {
  const notice = { kind: "status", text: "Ask applies from your next message.", providerFrame: { provider: "orca", kind: "notice:permission-next-message", payload: { head: JSON.stringify({ mode: "ask", agent: "claude" }), byteLength: 1, truncated: false } } } as unknown as ItemBody;
  assert.deepEqual(told(read([turn("a", 110, "running"), row("a", 120, words("One.")), row("a", 130, notice), row("a", 140, words("Two."))], { since: 110 })), ["Writer: One.", "From your next words: Asks every time", "Writer: Two.…"]);
  // Where there is no such mode it asks, and nobody has to choose another.
  assert.deepEqual(told(read([beside("orca:auto-permission-fallback%3A2", 105), turn("a", 110, "running"), row("a", 120, words("One."))], { since: 110 })), ["one asks every time", "Writer: One.…"]);
});

test("where another maker's agent took over, what the one before did stays there as its own", () => {
  const entries = read([turn("a", 110), row("a", 130, words("Written.")), beside("switch", 311, { harnessSwitch: { fromAgent: "one", toAgent: "two" } }), turn("b", 320), row("b", 330, words("Checked."))], { maker: "two" });
  assert.deepEqual(told(entries), ["Writer: Written.", "Writer done", "one -> two", "Writer: Checked.", "Writer done"]);
  assert.deepEqual(entries.flatMap(entry => entry.kind === "message" ? entry.message.from.maker ?? "" : []), ["one", "two"]);
});

test("in a room each one's work stands below the words it answers, what one asked another between them, and a turn that is over by what is kept of it", () => {
  const took = (botId: string, operationId: string, more = {}) => ({ botId, botName: botId, agent: "one", operationId, ...more }), said = (id: string, createdAt: number, author: object, text: string, turns: object[]) => ({ id, createdAt, author, text, turns });
  const lines = [said("1", 100, { kind: "owner" }, "Dinner on Friday.", [took("w", "t1", { reply: "Fish it is.\n@c Is Friday free?\nTell me.", outcome: "success", endedAt: 200, durationMs: 90 })]), said("2", 201, { kind: "bot", id: "w", name: "w" }, "w asked c", [took("c", "t2")])];
  const among = (turns: object, more = {}) => told(entriesOf({ room: { id: "g", group: {}, folder: "", seats: [{ ...seat, companion: "w" }, { ...checker, since: 202, ...more }] }, lines, sessions: { c: [turn("old", 50), row("old", 60, words("Before.")), turn("now", 202, "running"), row("now", 210, words("Let me look."))] }, turns, people, say }));
  assert.deepEqual(among({ t1: [row("x", 120, write("completed")), row("x", 190, words("Fish it is."))] }), ["You: Dinner on Friday.", "Writer edit D:\\work\\notice.md", "Writer: Fish it is.", "Writer done", "Writer asks Checker: Is Friday free? (working)", "Checker: Let me look.…"]);
  assert.deepEqual(among({}).slice(1, 3), ["Writer: Fish it is.\n@c Is Friday free?\nTell me.", "Writer done"], "before what is kept of it was read, what it said is there");

  // Stopped: its conversation says so first, and the room after that. What waits for the next turn has none of this one's.
  const rows = [turn("half", 301, "interrupted"), row("half", 310, words("Six plates, and"))], half = (more: object, waits: object[] = []) => told(entriesOf({ room: { id: "g", group: {}, folder: "", seats: [{ ...seat, companion: "w" }] }, lines: [said("3", 300, { kind: "owner" }, "Count them.", [took("w", "t3", more)]), ...waits], sessions: { w: rows }, turns: {}, people, say }));
  assert.deepEqual(half({}), ["You: Count them.", "Writer: Six plates, and"]);
  assert.deepEqual(half({ reply: null, outcome: "cancellation", endedAt: 320 }, [said("4", 330, { kind: "owner" }, "Then the cups.", [took("w", "t4")])]), ["You: Count them.", "Writer: Six plates, and", "Writer stopped", "You: Then the cups."]);
  // Words said into a turn go on with it.
  assert.deepEqual(half({ continuedBy: "t5" }, [said("5", 305, { kind: "owner" }, "And the cups.", [took("w", "t5")])]), ["You: Count them.", "You: And the cups.", "Writer: Six plates, and"]);
});
