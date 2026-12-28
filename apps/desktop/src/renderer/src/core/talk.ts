// What was said and done, as one conversation. With one agent it is the rows of its conversation. In a room of several it is what was said there, and
// how each turn went is put in from the conversation that member works in, below the words it answers.
import type { BotRequestStands, Item, ItemBody, RoomMessage, RoomTurn, Submission } from "@daoris/refs/orca";
import { createElement } from "react";
import { actWords, type ConversationEntry, type ConversationWords, type Participant } from "@daoris/ui/conversation";
import { answeredElsewhere, connectorMessageShownText, cutShort, isAskUserQuestionTool, isCommittedAgentSessionAttachmentPath, isStructuredAgentSessionStopNote, normalizeToolInput, quietBotAnswer, readAgentPermissionNextMessageFrame, readCodexAutoReviewDenialFrame, toolFilePath, undelivered } from "@daoris/refs/orca-tools";
import { previewText } from "@daoris/documents";
import { Offered } from "../parts/Offered.tsx";
import { Refused } from "../parts/Refused.tsx";
import { when } from "./accounts.ts";
import { callOf, gistOf, heldBy, isCall, leaveIn, saidOnItems, saidThere, within, type CallItem } from "./calls.ts";
import { attached } from "./files.ts";
import type { People } from "./people.ts";
import { isMe } from "./plugins.ts";
import { keepsSteps } from "./steps.ts";
import { piecesOf, wordsOf } from "./visuals.ts";
import { spentIn, tookOf } from "./spent.ts";
import type { Helper, helperStands, Room, Seat, Spent, State } from "./store.ts";
import type { Say } from "./words.ts";

type Row<Kind extends ItemBody["kind"]> = Item & { body: Extract<ItemBody, { kind: Kind }> };
const is = <Kind extends ItemBody["kind"]>(item: Item, kind: Kind): item is Row<Kind> => item.body.kind === kind;
interface Turn { id: string; row?: Row<"turn">; rows: Item[] }

/** Claude writes a plan into a file of its own first, away from the work. */
const isPlan = (path: string | null, folder: string) => !!path && /[\\/]plans[\\/][^\\/]+\.md$/i.test(path) && within(path, folder) === path;
/** Looking for a tool of its own and writing its steps down is nothing anybody asked for, and a question stands for itself, as a plan does that waits for the
 *  person. */
const aside = ({ body }: CallItem, folder: string) => body.kind === "tool-call" && (body.name === "ToolSearch" || body.name === "ExitPlanMode" || keepsSteps(body.name) || isAskUserQuestionTool(body.name) || isPlan(toolFilePath(normalizeToolInput(body.input)), folder));
const textOf = ({ body }: Row<"message">) => body.blocks.map(({ text }) => text ?? "").join("");
/** A companion with nothing to say ends with a mark that Orca gave them for it. It is no word to anybody. */
const saidBy = ({ id }: Participant, item: Row<"message">, streaming: boolean) => id.startsWith("companion/") ? quietBotAnswer(textOf(item), { botAnswer: true, streaming, inAutomationTurn: false, inActingTurn: false }).words : textOf(item);
const speaks = (item: Item): item is Row<"message"> => is(item, "message") && (item.body.role === "assistant" || item.body.role === "reasoning");
const isTold = (item: Item): item is Row<"message"> => is(item, "message") && item.body.role === "user" && !item.agentId;

type Made = WeakMap<object, { of: readonly unknown[]; entry: ConversationEntry }>;
const entries: Made = new WeakMap(), ends: Made = new WeakMap(), heads: Made = new WeakMap();
/** An entry is made again only when what it is made of is another. Two that are made of the same thing are kept apart by `made`. */
function once(key: object, of: readonly unknown[], make: () => ConversationEntry, made = entries): ConversationEntry {
  const before = made.get(key);
  if (before && before.of.length === of.length && before.of.every((one, at) => one === of[at])) return before.entry;
  const entry = make();
  made.set(key, { of, entry });
  return entry;
}

/** What goes with the words as a line of its own is a file that the agent cannot be shown. See desk.ts. */
const FILE = /\n*\[A file that came with this: (.+?)\]/g;
export const withFiles = (text: string, files: readonly string[]) => [text, ...files.map(path => `[A file that came with this: ${path}]`)].filter(Boolean).join("\n");
/** Where words came from that were not written here, and the folder in which all files are that came with any. */
interface Elsewhere { via: string; files: string | undefined }
const folderOf = (path: string) => path.split(/[\\/]/).slice(0, -2).join("/").toLowerCase();
/** The words without the lines that stand for files, and those files. Orca writes a line for each that came from elsewhere, also for what is shown to the agent as a
 *  picture. Whoever wrote there can write such a line too: only what is kept among those files is one, and all else stands as it was written. */
function apart(text: string, elsewhere: Elsewhere | undefined): { text: string; files: readonly string[] } {
  if (!elsewhere) return { text: text.replace(FILE, ""), files: [...text.matchAll(FILE)].map(([, path]) => path!) };
  const files: string[] = [], rest = text.split("\n").filter(line => {
    const path = /^\[(?:image|file): .+, saved at (.+)\]$/.exec(line)?.[1];
    if (path === undefined || elsewhere.files === undefined || !isCommittedAgentSessionAttachmentPath(path) || folderOf(path) !== folderOf(`${elsewhere.files}/_/_`)) return true;
    files.push(path);
    return false;
  });
  return { text: files.length ? rest.join("\n").trimEnd() : text, files };
}

function personSays(key: object, id: string, at: number, said: string, pictures: readonly string[], me: Participant, to?: Participant, failed?: string, elsewhere?: Elsewhere): ConversationEntry {
  return once(key, [me.id, me.name, to, failed, elsewhere?.via, elsewhere?.files], () => { const { text, files: its } = apart(said, elsewhere), files = [...new Set([...pictures, ...its])]; return { kind: "message", id, at, message: { id, from: me, text, at, ...elsewhere && { via: elsewhere.via }, ...to && { to }, ...failed !== undefined && { state: "failed", error: failed }, ...files.length && { attachments: files.map(attached) } } }; });
}

/** Where a companion lives, whatever they work on. */
export const homeOf = ({ companion, folder }: Pick<Seat, "companion" | "folder">) => companion === undefined ? undefined : folder;
/** What one did and said, row by row. `other` is asked first, for the rows that stand for something else, and says whether it took one. `home` is a companion's. */
export function entriesFrom(rows: readonly Item[], running: boolean, from: Participant, folder: string, say: Say, other: (item: Item, put: (item: Item, entry: ConversationEntry) => void, close: () => void) => boolean = () => false, home?: string): ConversationEntry[] {
  const found: ConversationEntry[] = [], put = (_: Item, entry: ConversationEntry) => { found.push(entry); };
  // What leave is still asked for has not begun, whatever its maker says.
  const under = rows.filter(isCall).filter(({ body }) => body.kind === "tool-call" && body.state === "running");
  const held = new Set(rows.map(item => is(item, "approval") && item.body.resolution.state === "pending" ? heldBy(item.body, under) : undefined));
  let calls: CallItem[] = [];
  const close = () => {
    const [first] = calls;
    if (first) put(first, once(first, [from, say, ...calls, ...calls.map(call => held.has(call))], () => ({ kind: "work", id: first.itemId, at: first.observedAt, work: { id: first.itemId, from, calls: calls.map(call => held.has(call) ? { ...callOf(call, folder, say, home), state: "queued" } : callOf(call, folder, say, home)) } })));
    calls = [];
  };
  for (const [at, item] of rows.entries()) {
    if (other(item, put, close)) continue;
    if (isCall(item)) { if (!aside(item, folder)) calls.push(item); }
    else if (speaks(item)) {
      const live = running && at === rows.length - 1, text = wordsOf(item.itemId, saidBy(from, item, live), live);
      if (!text.trim() && !piecesOf(item.itemId)) continue;
      close();
      put(item, once(item, [from, live], () => item.body.role === "reasoning"
        ? { kind: "reasoning", id: item.itemId, at: item.observedAt, reasoning: { id: item.itemId, from, text, state: live ? "running" : "done", startedAt: item.observedAt, endedAt: item.body.completedAt } }
        : { kind: "message", id: item.itemId, at: item.observedAt, message: { id: item.itemId, from, text, at: item.observedAt, state: live ? "streaming" : undefined } }));
    } else if (is(item, "status") && item.body.presentation === "plan-document") {
      close();
      put(item, once(item, [from], () => ({ kind: "message", id: item.itemId, at: item.observedAt, message: { id: item.itemId, from, text: item.body.text, at: item.observedAt } })));
    } else if (is(item, "status") && item.body.text && !item.body.providerFrame && !item.body.harnessSwitch && !item.body.failure && !isStructuredAgentSessionStopNote(item.itemId)) {
      close();
      put(item, once(item, [from], () => ({ kind: "step", id: item.itemId, at: item.observedAt, title: item.body.text, from })));
    }
  }
  close();
  return found;
}

/** What the maker's side says beside an answer, in the person's language as far as it is known. */
function noteOf(text: string, say: Say): string {
  for (const [says, told] of say.talk.notes) { const names = says.exec(text); if (names) return told(...names.slice(1)); }
  return text;
}
/** What Orca writes down beside what was said, on one line: a time that was kept, how something stands that a companion has under way. What is not known
 *  here is told in Orca's own words, so that nobody takes it that the person has seen what they have not. Empty for what says nothing to anybody. */
function lineOf({ itemId, body }: Item, say: Say): string {
  const says = say.talk.kept, title = (text: string, most = 90) => { const all = previewText(text.trim().split("\n")[0]!, most + 1); return all.length > most ? `${all.slice(0, most)}…` : all; };
  switch (body.kind) {
    // Of what is done once the next time is that one, whatever Orca has beside it.
    case "automation-saved": { const { name, nextRunAt, once } = body.automation, next = once ? once.by : nextRunAt; return says.time(name, body.change === "created", next ? when(next) : ""); }
    case "wait-ended": return says.waited[body.ending.kind](body.automation.name);
    case "automation-run-not-started": return says.notBegun(body.run.automation.name, title(body.error));
    case "tool-added": return says.tool(body.tool.name);
    // All that was done with one of them at once is one thing to say, by what tells the most.
    // Whom it was linked to stands there by themselves.
    case "bot-item-note": return [...new Set(body.entries.flatMap(({ uid, event }) => event === "linked" ? [] : uid))].map(uid => {
      const last = (which: string) => body.entries.findLast(one => one.uid === uid && one.event === which), { title: name } = body.entries.findLast(one => one.uid === uid)!, stood = last("status"), wrote = last("commented"), words = title(wrote?.question?.text ?? wrote?.text ?? stood?.note ?? "");
      return last("made") ? says.took(name) : stood ? says.stands(name, say.work.states[stood.status], words) : wrote ? says.said(body.by === "owner", name, words) : says.changed(name);
    }).join(says.and);
    case "status": {
      const { text, providerFrame, harnessSwitch, failure, automationResult: came, tidyUp, compaction, orcaStop, presentation, botMemoryUpdated: noted } = body;
      if (providerFrame || harnessSwitch || failure || isStructuredAgentSessionStopNote(itemId)) return "";
      // What was only added is told as it stands there. Anything else is told by how much of it there was.
      if (noted?.added.length && !noted.removed.length && !noted.topics.length && !noted.otherChanges) return says.noted(noted.added.slice(0, 3).map(one => title(one, 60)), noted.added.length);
      return orcaStop ? says.closed[orcaStop.cause] ?? text : came ? says.came(came.automationName, came.outcome === "finished", title(came.result, 200)) : tidyUp ? says.tidied(tidyUp.changes) : presentation === "compaction" ? says.short(compaction?.tokensBefore, compaction?.tokensAfter) : noteOf(text, say);
    }
    default: return "";
  }
}

/** Each that was sent off, by the dispatch: how it stands, and the project it works in where that is another one. */
export type Stands = ReadonlyMap<string, Pick<Helper, "maker" | "said" | "endedAt"> & { is: ReturnType<typeof helperStands>; where?: string | undefined }>;
const handedOn = { "needs-you": "needs-you", running: "working", waiting: "waiting", done: "returned", failed: "failed", stopped: "stopped" } as const;
/** What came of each thing that was asked of a companion or handed on to them, by the message it went with, and whether they wait for the person meanwhile. */
export type Requests = ReadonlyMap<string, BotRequestStands & { isAsking: boolean }>;
/** How Orca's own window tells it: whoever was handed something and has ended their turn has it still, and only a question can go without an answer. */
function requestStands(asks: boolean, isSent: boolean, is: BotRequestStands & { isAsking: boolean } | undefined) {
  const outcome = is?.outcome ?? null;
  return !isSent || outcome === "dropped" || asks && outcome === "unanswered" ? "failed" as const : outcome === "answered" || outcome === "posted" ? "returned" as const : outcome === "unanswered" ? "accepted" as const : is?.isAsking ? "needs-you" as const : "working" as const;
}
interface Around { rows?: readonly Item[]; stands?: Stands | undefined; requests?: Requests | undefined; folder: string; files?: string | undefined; people: People; say: Say; isBefore?: true | undefined; sent?: readonly Submission[] | undefined }

const answersMade = new WeakMap<Item, readonly { to: string; text: string }[]>();
/** What companions answered in the messages that such a row brought, by the message that each answers. Orca marks where in the words each part of them stands. */
function answersIn(row: Row<"message">): readonly { to: string; text: string }[] {
  let answers = answersMade.get(row);
  if (!answers) {
    const text = textOf(row);
    answers = row.body.from?.orchestration?.messages?.flatMap(({ content: { body, payload } = {} }) => {
      try { const { requestId, botAnswer } = JSON.parse(text.slice(...payload!)) as { requestId?: string; botAnswer?: object }; return requestId !== undefined && botAnswer ? [{ to: requestId, text: body ? text.slice(...body) : "" }] : []; } catch { return []; }
    }) ?? [];
    answersMade.set(row, answers);
  }
  return answers;
}
/** The rows that are more than words and steps: what was asked of the person and how they answered, and what somebody was sent off to do. */
const othersOf = (from: Participant, { folder, people, say, stands, requests, rows = [] }: Around, session = "") => (item: Item, put: (item: Item, entry: ConversationEntry) => void, close: () => void): boolean => {
  const told = (entry: () => ConversationEntry) => { close(); put(item, once(item, [from, say], entry)); return true; };
  const later = is(item, "status") ? readAgentPermissionNextMessageFrame(item.body.providerFrame) : null;
  if (later) return told(() => ({ kind: "step", id: item.itemId, at: item.observedAt, title: say.talk.fromNext(say.cast.permissions[later.mode]?.[0] ?? later.mode), from }));
  const stand = is(item, "agent-start") ? stands?.get(item.body.dispatchId ?? "") : undefined;
  if (is(item, "agent-start")) { close(); put(item, once(item, [from, say, people, stand?.is, stand?.maker, stand?.where, stand?.said, stand?.endedAt], () => { const who = stand?.maker ? people.seat({ name: "", maker: stand.maker }) : { id: item.itemId, name: say.talk.helper }; return { kind: "handoff", id: item.itemId, at: item.observedAt, handoff: { id: item.itemId, from, // Orca names a helper by what it is to do.
    to: stand?.where ? { ...who, name: `${who.name} · ${stand.where}` } : who, title: item.body.worker.name || previewText(item.body.task ?? "", 90), note: item.body.task, state: stand ? handedOn[stand.is] : "accepted", outcome: stand?.said, at: item.observedAt, endedAt: stand?.endedAt, actions: stand ? ["open"] : [] } }; })); return true; }
  if (is(item, "status") && item.body.botRequest) {
    // One companion was asked by another agent, or has it from there on. What they answered stands here, and whoever asked is not told to say it again.
    const { toBotId, toBotName: name, subject, purpose, messageId } = item.body.botRequest, asks = purpose === "question", is = messageId === undefined ? undefined : requests?.get(messageId), state = requestStands(asks, messageId !== undefined, is);
    // They can take it on first and answer later. Orca finds no answer that came to somebody who has helpers of their own, though it is in their conversation.
    const back = messageId === undefined ? undefined : rows.findLast((row): row is Row<"message"> => isTold(row) && answersIn(row).some(({ to }) => to === messageId)), answer = (back && answersIn(back).findLast(({ to }) => to === messageId)?.text) || is?.answer || undefined;
    close();
    put(item, once(item, [from, say, people, state, answer, back], () => ({ kind: "handoff", id: item.itemId, at: item.observedAt, handoff: { id: item.itemId, from, to: people.seat({ name, companion: toBotId, maker: "" }), title: subject, asks, state, outcome: answer, at: item.observedAt, endedAt: state === "returned" ? back?.observedAt : undefined, actions: messageId === undefined ? [] : ["open"] } })));
    return true;
  }
  if (is(item, "approval")) {
    const { options, resolution: { state, selectedOptionId, feedback, resolvedAt, resolvedBy } } = item.body, choice = options.find(({ id }) => id === selectedOptionId), there = answeredElsewhere(resolvedBy);
    // What still waits stands over the box. Nobody answered one that was withdrawn: where the agent was only cut off, it asks again.
    if (state === "pending" || !choice) return true;
    return told(() => ({ kind: "permission", id: item.itemId, at: item.observedAt, permission: { id: item.itemId, from, title: gistOf(item.body.title, leaveIn(item.body), folder, say),
      state: choice.intent?.startsWith("allow") ? "allowed" : "refused", answer: { label: say.leave.answers[choice.label] ?? choice.label, by: !there ? people.me.name : there === "phone" ? say.elsewhere.answered : say.elsewhere.answeredBy(there.name), at: resolvedAt ?? undefined, note: feedback } } }));
  }
  const refused = is(item, "status") && readCodexAutoReviewDenialFrame(item.body.providerFrame);
  if (refused) return told(() => ({ kind: "custom", id: item.itemId, at: item.observedAt, from, text: refused.summary, render: () => createElement(Refused, { session, item: item.itemId, ...refused }) }));
  const offer = is(item, "status") && (item.body.botCreateOffer ?? item.body.botCreateOfferWithAgent);
  if (offer) return told(() => ({ kind: "custom", id: item.itemId, at: item.observedAt, from, text: `${offer.proposal.name}\n${offer.proposal.purpose}`, render: () => createElement(Offered, { offer }) }));
  const line = !(is(item, "status") && item.body.presentation === "plan-document") && lineOf(item, say);
  if (line) return told(() => ({ kind: "step", id: item.itemId, at: item.observedAt, title: line, from }));
  if (!is(item, "question")) return false;
  const { question, questions, options, resolution: { answers, state, resolvedBy } } = item.body, there = answeredElsewhere(resolvedBy);
  if (state !== "pending") for (const one of questions ?? [{ id: "q1", question, options }]) {
    const given = answers?.find(({ questionId }) => questionId === one.id), id = `${item.itemId}/${one.id}`;
    if (!given) continue;
    close();
    put(item, once(given, [from], () => ({ kind: "question", id, at: item.observedAt, question: { id, from, title: one.question, options: one.options.map(({ id, label }) => ({ id, label })), state: "answered", answer: { options: [...given.optionIds], text: given.other, ...typeof there === "object" && { by: say.elsewhere.answeredBy(there.name) } } } })));
  }
  return true;
};

/** How a turn ended, with what it took. */
function endOf(turn: Turn, from: Participant, replies: readonly Spent[], { say }: Around, resumable = false): ConversationEntry {
  const { row, rows } = turn, { state, outcome, startedAt = row!.observedAt, completedAt = rows.at(-1)?.observedAt ?? row!.observedAt } = row!.body, took = spentIn(replies, startedAt, completedAt), why = rows.findLast((item): item is Row<"status"> => is(item, "status") && !!item.body.failure && item.body.failure.kind !== RETRYING);
  return once(row!, [from, say, why, resumable, rows.length, ...took], () => {
    const used = took.length ? tookOf(took, say) : undefined, isFailed = outcome === "failure", isWhole = state === "completed" && outcome !== "cancellation" && outcome !== "interruption";
    return { kind: "turn", id: `turn-${row!.itemId}`, at: completedAt, turn: { id: `turn-${row!.itemId}`, from, state: isFailed ? "failed" : isWhole ? "done" : "stopped", resumable, startedAt, endedAt: completedAt, ran: used?.runs ?? from.model, facts: used?.facts, error: isFailed ? noteOf(why?.body.text ?? "", say) || say.talk.failed : undefined } };
  }, ends);
}

const shownIn = (rows: readonly Item[]) => rows.filter(item => !item.agentId && !isTold(item));

/** With one agent, whichever maker's it was meanwhile. */
function aloneIn(rows: readonly Item[], seat: Seat, spent: readonly Spent[], about: Around): ConversationEntry[] {
  const around = { ...about, rows }, { people, say, sent = [] } = around, found: ConversationEntry[] = [], turns = new Map<string, Turn>(), switches = rows.filter((item): item is Row<"status"> => is(item, "status") && !!item.body.harnessSwitch);
  // Whoever did it is told by the last change before it. What came before the first was another's.
  const makerAt = ({ sequence }: Item) => switches.findLast(one => one.sequence <= sequence)?.body.harnessSwitch?.toAgent ?? (switches.length ? switches[0]!.body.harnessSwitch!.fromAgent : undefined) ?? seat.maker;
  const whoAt = (item: Item) => { const maker = makerAt(item); return people.seat(maker === seat.maker ? seat : { ...seat, maker, model: undefined }); };
  for (const item of rows) if (!item.agentId) {
    const id = is(item, "turn") ? item.itemId : item.turnScope?.turnItemId;
    if (!id) continue;
    const turn = turns.get(id) ?? { id, rows: [] };
    turns.set(id, turn);
    if (is(item, "turn")) turn.row = item;
    else turn.rows.push(item);
  }
  // What never reached the agent says so, until it was sent again.
  const { shown: unsent, resent } = undelivered(sent, new Set(rows.flatMap(item => is(item, "message") && item.body.command ? item.itemId : [])), []), whyNot = (id: string) => sent.find(({ clientMessageId }) => id.includes(encodeURIComponent(clientMessageId)))?.reason ?? "";
  const cut = seat.since === undefined ? cutShort(rows, sent)?.turnItemId : undefined;
  /** What was done since the last words of the person's, of one turn. More words in the middle of it stand where they were said. */
  let stretch: Item[] = [], of: Turn | undefined;
  const close = (isLast = false) => {
    if (stretch.length) found.push(...entriesFrom(stretch, isLast && (of?.row?.body.state ?? "running") === "running" && seat.since !== undefined, whoAt(stretch[0]!), around.folder, say, othersOf(whoAt(stretch[0]!), around, seat.session), homeOf(seat)));
    stretch = [];
  };
  const end = () => {
    close();
    if (of?.row && of.row.body.state !== "running" && !of.row.body.steered && !of.rows.some(item => isTold(item) && item.body.command?.idle)) found.push(endOf(of, whoAt(of.rows.at(-1) ?? of.row), spent, around, of.id === cut));
    of = undefined;
  };
  /** Whoever was cut off is told by Orca to go on as Daoris is opened again, and what came of that stands in a row behind its words. The two are one thing to say. */
  const goesOn = (item: Item): item is Row<"status"> => is(item, "status") && /^Orca asked this agent to continue/.test(item.body.text), behind = new Map(rows.flatMap((item, at) => { const next = isTold(item) && item.body.origin ? rows.slice(at + 1).find(one => isTold(one) || goesOn(one)) : undefined; return next && goesOn(next) ? [[item as Item, next] as const] : []; })), saidWith = new Set<Item>(behind.values()), wentOn = (item: Item) => { const row = behind.get(item); return row && noteOf(row.body.text, say); };
  for (const item of rows) {
    if (item.agentId || is(item, "turn") || resent.has(item.itemId) || saidWith.has(item)) continue;
    const id = item.turnScope?.turnItemId, turn = id ? turns.get(id) : undefined;
    if (of && turn !== of) end();
    of = turn;
    if (isTold(item)) {
      close();
      const { from, automationRun, origin, command, asker } = item.body, text = textOf(item), sender = from?.senders?.map(({ name }) => name).filter(Boolean).join(", "), asks = command && say.talk.commands[command.name];
      // Orca puts a long conversation in short by itself while nobody is there. What came of it is told, and nobody is said to have asked.
      if (command?.idle) continue;
      // Written in another application, by the person or by somebody they let in.
      if (asker) {
        const app = people.app(asker.source), who = asker.name ?? asker.userId;
        found.push(personSays(item, item.itemId, item.observedAt, connectorMessageShownText(text) ?? text, item.body.blocks.flatMap(({ path }) => path ?? []), isMe(asker) ? people.me : { id: `guest/${asker.userId}`, name: who, kind: "person" }, undefined, undefined, { via: isMe(asker) ? say.elsewhere.mine(app) : say.elsewhere.theirs(who, app), files: around.files }));
      // Words that are not the person's own: another agent's, those of a time that was kept, or Orca's.
      } else if (from || automationRun || origin || asks) found.push(once(item, [seat, say, wentOn(item)], () => {
        const answered = saidOnItems(text).map(({ title, said }) => say.talk.kept.said(true, title, previewText(said, 200))).join(say.talk.kept.and);
        return { kind: "step", id: item.itemId, at: item.observedAt, title: asks || answered || (automationRun ? say.talk.kept.due(automationRun.automation.name) : sender ? say.talk.cameFrom(sender) : wentOn(item) ?? say.talk.came), from: people.seat(seat), wakes: true };
      }));
      else found.push(personSays(item, item.itemId, item.observedAt, around.isBefore ? saidThere(text) : text, item.body.blocks.flatMap(({ path }) => path ?? []), people.me, undefined, unsent.has(item.itemId) ? noteOf(whyNot(item.itemId), say) : undefined));
    } else if (is(item, "status") && item.body.harnessSwitch) {
      close();
      found.push(once(item, [seat, say], () => ({ kind: "step", id: item.itemId, at: item.observedAt, title: say.talk.switched(people.seat({ ...seat, maker: item.body.harnessSwitch!.fromAgent ?? "", model: undefined }).maker ?? "", people.seat({ ...seat, maker: item.body.harnessSwitch!.toAgent ?? seat.maker, model: undefined }).maker ?? ""), from: whoAt(item) })));
    } else if (!turn && item.itemId.includes("auto-permission-fallback")) {
      close();
      found.push(once(item, [seat, say], () => ({ kind: "step", id: item.itemId, at: item.observedAt, title: say.talk.noAuto(whoAt(item).maker ?? seat.name), from: whoAt(item) })));
    } else stretch.push(item);
  }
  // The turn at hand goes on below its last row.
  if (of?.row && of.row.body.state !== "running") end(); else close(true);
  return found;
}

/** The rows of the turn that a member of a room began between the two, as its conversation has them. */
function begunIn(rows: readonly Item[] = [], from: number, until = Infinity): Item[] {
  const id = rows.findLast((item): item is Row<"turn"> => is(item, "turn") && (item.body.startedAt ?? item.observedAt) >= from && (item.body.startedAt ?? item.observedAt) <= until)?.itemId;
  return id ? shownIn(rows.filter(item => item.turnScope?.turnItemId === id)) : [];
}

function amongIn(lines: readonly RoomMessage[], { seats }: Room, { sessions, turns }: Pick<State, "sessions" | "turns">, around: Around): ConversationEntry[] {
  const { people, say } = around, seatOf = (id: string, name: string, maker: string): Seat => seats.find(seat => seat.companion === id) ?? { id, session: "", companion: id, name, maker, folder: "" }, found: ConversationEntry[] = [];
  /** More words said into a turn go on with it, and it began with the first of them. */
  const saidAt = (turn: RoomTurn, line: RoomMessage): number => { const before = lines.find(({ turns }) => turns.some(({ continuedBy }) => continuedBy === turn.operationId)); return before && before !== line ? saidAt(before.turns.find(({ continuedBy }) => continuedBy === turn.operationId)!, before) : line.createdAt; };
  /** Of one who was named in another's answer Orca writes here only that they were asked. What it was stands after their name there. */
  const askedOf = (line: RoomMessage): string => {
    const { author, text, turns: [turn] } = line;
    if (!text && line.serves?.text) return previewText(line.serves.text, 90);
    if (author.kind === "owner" || !turn || text !== `${author.name} asked ${turn.botName}`) return "";
    const name = `@${turn.botName}`, said = lines.slice(0, lines.indexOf(line)).flatMap(({ turns }) => turns).findLast(({ botId, reply }) => botId === author.id && reply?.includes(name))?.reply;
    return said ? previewText(said.slice(said.indexOf(name) + name.length).trim().split("\n")[0]!, 90) : "";
  };
  for (const line of lines) {
    const { author, turns: taken } = line, whom = taken.map(turn => people.seat(seatOf(turn.botId, turn.botName, turn.agent)));
    if (author.kind === "owner") found.push(personSays(line, `said-${line.id}`, line.createdAt, line.text, line.images?.map(({ path }) => path) ?? [], people.me, seats.length > 1 && whom.length === 1 ? whom[0] : undefined));
    // One asked another. What they say is the other's answer, and stands below.
    else if (whom[0] && author.id !== taken[0]!.botId) found.push(once(line, [say, whom[0], ...taken], () => { const isOver = taken.every(isDone); return { kind: "handoff", id: `said-${line.id}`, at: line.createdAt, handoff: { id: `said-${line.id}`, from: people.seat(seatOf(author.id, author.name, "")), to: whom[0]!, title: askedOf(line) || previewText(line.text, 90), asks: true, note: line.text.length > 90 ? line.text : undefined, at: line.createdAt, endedAt: taken[0]!.endedAt, state: isOver ? "returned" : "working", actions: [] } }; }));
    for (const turn of taken) found.push(...takenIn(turn, seatOf(turn.botId, turn.botName, turn.agent), saidAt(turn, line)));
  }
  return found;

  function takenIn(turn: RoomTurn, seat: Seat, from: number): ConversationEntry[] {
    if (turn.continuedBy || turn.openerKeepsTurn) return [];
    // What is kept of it is there a moment after it is over. Until then it stands as it was. Where the room has no folder each works in their own, and a
    // file is told by the whole of its path.
    const who = people.seat(seat), isOver = isDone(turn), kept = shownIn(turns[turn.operationId] ?? []), rows = kept.length ? kept : begunIn(sessions[seat.session], from, turn.endedAt), done = entriesFrom(rows, !isOver && seat.since !== undefined, who, around.folder, say, othersOf(who, around, seat.session), homeOf(seat));
    if (!isOver) return done;
    const text = turn.answer || turn.reply;
    // Before its rows are read, or where they are too long ago to be kept, what it said in the end stands alone.
    if (text && !done.some(entry => entry.kind === "message")) done.push(once(turn, [who], () => ({ kind: "message", id: `reply-${turn.operationId}`, at: turn.endedAt, message: { id: `reply-${turn.operationId}`, from: who, text, at: turn.endedAt } }), heads));
    const { error, outcome, endedAt, durationMs } = turn, isFailed = !!error || outcome === "failure";
    return [...done, once(turn, [who, say], () => ({ kind: "turn", id: `turn-${turn.operationId}`, at: endedAt, turn: { id: `turn-${turn.operationId}`, from: who, state: isFailed ? "failed" : outcome === "cancellation" || outcome === "interruption" ? "stopped" : "done", startedAt: endedAt !== undefined && durationMs !== undefined ? endedAt - durationMs : undefined, endedAt, ran: who.model, error: isFailed ? error ?? say.talk.failed : undefined } }))];
  }
}
const isDone = ({ reply, error }: RoomTurn) => reply !== undefined || !!error;

/** The words of the person's for which each was sent off, as they stand in the conversation, by the dispatch. Whoever is back wakes the one who sent them, and whoever
 *  is sent off then is so for the same words, whatever the person has asked meanwhile. */
export function askedIn({ group, seats }: Pick<Room, "group" | "seats">, { lines = [], sessions }: Pick<State, "sessions"> & { lines?: readonly RoomMessage[] | undefined }): Map<string, string> {
  const found = new Map<string, string>();
  /** In a room each is told in words of Orca's what was said there. The row has the number by which the room knows that turn. Named by another, it is for what that one was asked. */
  const saidIn = ({ itemId }: Item) => { const at = lines.findIndex(({ turns }) => turns.some(({ operationId }) => itemId.includes(encodeURIComponent(operationId)))), line = lines.slice(0, at + 1).findLast(({ author }) => author.kind === "owner"); return line && `said-${line.id}`; };
  for (const { session } of seats) {
    const helpers = new Map<string, string>();
    let ask: string | undefined;
    for (const item of sessions[session] ?? []) if (is(item, "agent-start")) {
      const there = item.body.worker.party?.orcaSessionId;
      if (ask === undefined) continue;
      found.set(item.body.dispatchId, ask);
      if (there) helpers.set(there, ask);
    } else if (isTold(item) && !item.body.command) {
      const { from, automationRun, origin, asker } = item.body;
      if (from) ask = from.senders?.map(({ party }) => helpers.get(party?.orcaSessionId ?? "")).findLast(one => one !== undefined) ?? ask;
      else if (automationRun || asker || !origin) ask = group ? saidIn(item) : item.itemId;
    }
  }
  return found;
}

export function entriesOf({ room, lines, sessions, turns, spent, sent, stands, requests, files, people, say }: Pick<State, "sessions" | "turns" | "files"> & { room: Room; stands?: Stands | undefined; requests?: Requests | undefined; lines?: readonly RoomMessage[] | undefined; spent?: State["spent"]; sent?: State["sent"]; people: People; say: Say }): ConversationEntry[] {
  const [seat] = room.seats, around = { stands, requests, folder: room.folder, files, people, say, isBefore: room.isBefore, sent: sent?.[seat?.session ?? ""] };
  return room.group ? amongIn(lines ?? [], room, { sessions, turns }, around) : seat ? aloneIn(sessions[seat.session] ?? [], seat, spent?.[seat.session] ?? [], around) : [];
}

const RETRYING = "providerRetrying";
/** That its maker could not be reached and is asked again, and how often it was. It is over once anything comes behind it. */
export function retryIn(rows: readonly Item[] | undefined, say: Say): { said: string; times: number } | undefined {
  const turn = rows?.findLast((item): item is Row<"turn"> => is(item, "turn")), last = rows?.findLast(item => !item.agentId && !is(item, "turn") && !isTold(item));
  return turn?.body.state === "running" && last && last.observedAt >= (turn.body.startedAt ?? turn.observedAt) && is(last, "status") && last.body.failure?.kind === RETRYING ? { said: noteOf(last.body.text, say), times: last.body.failure.retry?.attempt ?? 1 } : undefined;
}
/** What one who is at work does right now, in a few words. `helper` is given for the rows of a helper alone, and `home` is a companion's. */
export function doing(rows: readonly Item[] | undefined, folder: string, say: Say, words: ConversationWords, { helper = false, home }: { helper?: boolean; home?: string | undefined } = {}): string {
  const item = rows?.findLast(item => !!item.agentId === helper && (isCall(item) || speaks(item)));
  if (item && isCall(item) && item.body.kind === "tool-call" && item.body.state === "running" && !aside(item, folder)) {
    const call = callOf(item, folder, say, home);
    return call.says ?? [actWords(call, words), call.target?.split("\n")[0]].filter(Boolean).join(" ");
  }
  return item && speaks(item) && item.body.role === "assistant" && item.body.completedAt === undefined ? say.talk.writing : say.talk.thinking;
}
