// What the host has said, as the page shows it. Orca's own words are kept as they came. What is made of them here is one list of conversations, whether
// with an agent alone, with a companion or with several in a room: see roomsOf.
import { useSyncExternalStore } from "react";
import type { Actions, Bridge, HostState, Notices, Page, Params, Question, Result } from "../../../bridge.ts";
import type { Automation, AutomationRun, Beside, BotItem, BotRequestStands, BotWorker, ConversationEvent, ConversationStatus, HistoryPage, Item, LimitWait, Queued, Room as Group, RoomMessage, SessionOptions, SharedTool, SlashCommand, StatusEvent, Submission, Suggestion } from "@daoris/refs/orca";
import { previewText } from "@daoris/documents";
import { saidThere } from "./calls.ts";
import type { Coming } from "./files.ts";
import { isWriting } from "./kept.ts";
import { isForPerson, isReached, workspaceOf } from "./plugins.ts";
import { joinHostModelListingWait, sessionWorkerIsRunning, usesModelSpecificAcpEfforts, withoutNativeChatVisualDirectiveLines } from "@daoris/refs/orca-tools";

declare global { interface Window { daoris: Bridge } }
export const bridge = window.daoris;

export type Companion = Result<"companion.list">[number];
export type Project = Result<"project.list">["projects"][number];
export type Settings = Result<"settings.read">;
export type PluginHere = Result<"plugin.list">[number];
export type Maker = Result<"makers.list">[number];
export type MakerAccounts = Result<"accounts.list">[number];
export type Account = MakerAccounts["accounts"][number];
/** What the person chose for somebody in one conversation. */
export type Choice = { maker?: string | undefined; model?: string | undefined; effort?: string | undefined; permissions?: string | undefined; /** How soon it answers: see paceOf in running.ts. */ pace?: string | undefined; /** It says what it would do, and does nothing yet. */ plans?: boolean | undefined };
export type Run = SessionOptions;
export type Changed = Result<"talk.changed">[number];
export type Spent = Result<"talk.spent">["replies"][number];
type Models = Result<"makers.models">;
export type Model = Models["models"][number];
/** That a maker's models are being read, or why nothing came of it when they last were. */
export type Reading = "reading" | "unread" | NonNullable<Models["unavailable"]>;

/** Somebody in a conversation. `session` is where their work is. */
export interface Seat {
  id: string; session: string; companion?: string | undefined; name: string; maker: string; /** Where they work. */ folder: string; model?: string | undefined; effort?: string | undefined; permissions?: string | undefined;
  /** Since when they have been at work. */
  since?: number | undefined;
  /** Their account is used up, and they go on by themselves. */
  waits?: LimitWait | undefined;
  asks?: true | undefined;
}
/** What one of them thought could be done next, as they looked around by themselves. */
export interface Idea extends Suggestion { companion: string }
/** How that went last, and when. */
export interface Looked { running: boolean; lastLookedAt?: number; error?: string }
/** One that was sent off `from` a conversation. `session` is where they work, once they are at it, `workspace` the folder of it, `came` how that ended, `said`
 *  what they gave back and `files` those they named as made or changed, as they wrote them. */
export interface Helper { id: string; from: string; title: string; maker: string; session?: string | undefined; workspace?: string | undefined; startedAt: number; endedAt?: number | undefined; came?: "done" | "failed" | "stopped" | undefined; said?: string | undefined; files?: readonly string[] | undefined }
export interface Spoken { at: number; isInto?: true | undefined }
/** A turn that was cut off as Daoris was closed and that Orca does not go on with by itself, or could not, for the `reason` it gives. `prompts` are what it
 *  waited to be told then. */
export interface Cut { sessionId: string; latestPrompt: string; recordedAt: number; activity?: { state: string; prompts: { kind: "approval" | "question"; label: string }[] }; reason?: string }
/** A conversation as a list shows it without opening it. `group` is there where several are in it. */
export interface Room { /** Whose helper is at work in it: the conversation that sent it off, and who that was. */ helps?: { from: string; name: string; companion?: string | undefined } | undefined; /** The person has spoken there themselves, and it is theirs as any other since. */ isSpokenIn?: true | undefined; /** Whom somebody here sent off who is not back yet. */ out?: readonly Helper[] | undefined; id: string; group?: Group | undefined; /** One of those its several have begun anew. `id` is its own then. */ thread?: string | undefined; /** From before Orca kept them. It can be read, and nobody goes on with it. */ isBefore?: true | undefined; /** The copy of a repository it was at work in is not there any more. It can be read, and nobody goes on with it. */ isGone?: true | undefined; /** The one that the person always has with a companion. */ isAlways?: true | undefined; /** It went back to before its first words, and nothing came of it. */ isTakenBack?: true | undefined; name?: string | undefined; first?: string | undefined; folder: string; project?: string | undefined; seats: readonly Seat[]; last?: { at: number; text: string; failed?: boolean } | undefined }
/** Something that waits for the person: an approval or a question, in the conversation of `seat`. With `of` it is on something a companion has under way,
 *  who need not be at work meanwhile. With `cut` it is whether that turn is to go on at all. With `asked` a page of the web asks it, and is answered there. */
export interface Waiting { id: string; at: number; room: Room; seat: Seat; item: Item; of?: BotItem | undefined; cut?: Cut | undefined; asked?: Question | undefined }

export interface State {
  host: HostState;
  /** Undefined until the host has told it. */
  settings?: Settings;
  companions: readonly Companion[];
  projects: readonly Project[];
  home?: Project | undefined;
  /** The folder that the copies of repositories are in. */
  copies?: string;
  /** The folder in which files are kept that came with somebody's words. */
  files?: string | undefined;
  makers: readonly Maker[];
  accounts: readonly MakerAccounts[];
  statuses: Readonly<Record<string, ConversationStatus>>;
  /** The conversations there are were told of. Until then none being there says nothing. */
  isListed?: boolean;
  groups: readonly Group[];
  /** What the companions have under way or had, also what only the person can decide, and whom they sent off to work. */
  items: readonly BotItem[];
  /** There are more that are done with than those. */
  hasOlderItems: boolean;
  helpers: readonly Helper[];
  /** When the person spoke by themselves in the conversation of one of those. `isInto` is there where that went into something they were at. */
  spoken: Readonly<Record<string, readonly Spoken[]>>;
  /** What came of all that was asked of a companion, or handed on to them, in the conversations that were opened: by the message it went with. */
  requests: Readonly<Record<string, BotRequestStands>>;
  cuts: readonly Cut[];
  ideas: readonly Idea[];
  looked: Readonly<Record<string, Looked | undefined>>;
  /** The tools from elsewhere that every agent can use. */
  tools: readonly SharedTool[];
  rooms: readonly Room[];
  waiting: readonly Waiting[];
  /** What is done when its time comes, and what came of each the last few times, the latest first. */
  times: readonly Automation[];
  ran: Readonly<Record<string, readonly AutomationRun[]>>;
  /** What was said in the rooms of several that were opened, and the rows of the conversations that are followed. */
  lines: Readonly<Record<string, readonly RoomMessage[]>>;
  sessions: Readonly<Record<string, readonly Item[]>>;
  /** What was done in a turn that somebody took in a room, once that is over. */
  turns: Readonly<Record<string, readonly Item[]>>;
  /** What each of those has going beside its turn, what waits to be said there, and what it runs on. */
  besides: Readonly<Record<string, Beside | null>>;
  queues: Readonly<Record<string, readonly Queued[] | null>>;
  runs: Readonly<Record<string, Run>>;
  /** What each agent can be told by its name, what the person may well say next to it, and what became of all they said. */
  commands: Readonly<Record<string, readonly SlashCommand[]>>;
  hints: Readonly<Record<string, string | undefined>>;
  sent: Readonly<Record<string, readonly Submission[]>>;
  /** What each reply in them took, as the makers' programs wrote it down. */
  spent: Readonly<Record<string, readonly Spent[]>>;
  /** The models of each maker that was asked for them, as the account it uses now has them. */
  models: Readonly<Record<string, readonly Model[]>>;
  /** How that went last, also where there are some from before. */
  readings?: Readonly<Record<string, Reading | undefined>>;
  /** The makers whose program is on this computer, once that was looked for. */
  installed?: readonly string[];
  /** That it could not be looked for the last time. */
  isInstalledUnread?: boolean;
  /** The models, by maker and id, that are being asked how hard they can think. */
  looks?: Readonly<Record<string, boolean>>;
  /** The files on their way into a draft. */
  coming: Readonly<Record<string, readonly Coming[]>>;
  /** The plugins there are, and how those that are open stand. */
  plugins: readonly PluginHere[];
  /** The pages of the web that somebody has open, whoever that is. */
  pages: readonly Page[];
  /** What stands beside a conversation, where that is not a file. */
  side: Side;
  /** The conversation beside which the person looks at pages, for as long as they do, whether one is open there or not. */
  pagesOf?: string;
}
export type Side = "overview" | "changes" | "folder" | "pages";

/** The conversation on screen. It is followed as long as it is, and so is every one that waits for the person. */
let shown: string | undefined;
let state: State = { host: { phase: "starting" }, companions: [], projects: [], makers: [], accounts: [], statuses: {}, groups: [], items: [], hasOlderItems: false, helpers: [], spoken: {}, requests: {}, cuts: [], ideas: [], looked: {}, tools: [], rooms: [], waiting: [], times: [], ran: {}, lines: {}, sessions: {}, turns: {}, besides: {}, queues: {}, runs: {}, commands: {}, hints: {}, sent: {}, spent: {}, models: {}, coming: {}, plugins: [], pages: [], side: "overview" };
const readers = new Set<() => void>();
/** An agent that writes is told of many times a second. The page is drawn once for all that came meanwhile, so that something else gets its turn too. */
const soon = 16;
let due = false;
function set(change: Partial<State>) {
  state = { ...state, ...change };
  if (change.statuses || change.groups || change.companions || change.projects || change.settings || change.helpers || change.spoken) state.rooms = roomsOf(state);
  const isMoved = state.rooms !== roomsWere;
  if (change.sessions || change.items || change.cuts || change.pages || isMoved) { state.waiting = waitingOf(state); roomsWere = state.rooms; }
  // Whoever waits for the person is heard as soon as it is known where they are, whichever of the two was told of first.
  if (isMoved && state.rooms.some(({ seats }) => seats.some(({ asks, session }) => asks && !followed.has(session)))) followAll();
  if (change.items) wakeItems();
  if (due) return;
  due = true;
  setTimeout(() => { due = false; for (const read of readers) read(); }, soon);
}
let roomsWere: readonly Room[] = state.rooms, alarm: ReturnType<typeof setTimeout> | undefined;
/** What was put off waits for the person again once its time has come, though nothing else tells of that. It is looked at each minute: a computer that slept
 *  counts no time. */
function wakeItems() {
  clearTimeout(alarm);
  const next = Math.min(...state.items.filter(isPutOff).map(({ snoozedUntil }) => snoozedUntil!));
  if (Number.isFinite(next)) alarm = setTimeout(() => set({ items: [...state.items] }), Math.min(Math.max(next - Date.now(), 0), 60_000));
}
export const put = (change: Pick<Partial<State>, "coming" | "side" | "pagesOf">) => set(change);
export const lookAtPages = (room: string) => put({ side: "pages", pagesOf: room });
export const follow = (read: () => void) => { readers.add(read); return () => { readers.delete(read); }; };

export const now = () => state;
/** `read` has to give the same thing back as long as nothing it reads has changed. */
export const useStore = <T>(read: (state: State) => T): T => useSyncExternalStore(follow, () => read(state));

export const call = <Name extends keyof Actions>(name: Name, ...params: Params<Name>): Promise<Result<Name>> => bridge.host.call(name, ...params);
/** Something Orca has a name for. */
export const orca = <T = unknown>(method: string, params?: unknown): Promise<T> => call("orca.call", { method, params });
/** Something that changes a conversation. */
export const act = <T = unknown>(method: string, sessionId: string, fields?: Record<string, unknown>): Promise<T> => call("orca.act", { method: `agentSession.${method}`, sessionId, fields });

const seatsMade = new WeakMap<ConversationStatus, { of: Companion | undefined; seat: Seat }>();
function seatOf(status: ConversationStatus, companion: Companion | undefined, makers: readonly Maker[]): Seat {
  const known = seatsMade.get(status);
  if (known && known.of === companion) return known.seat;
  const { sessionId, agent, model, effort, usageLimitContinue: waits } = status, isHeld = waits?.state === "scheduled";
  const seat: Seat = { id: sessionId, session: sessionId, companion: companion?.id, name: companion?.name ?? makers.find(maker => maker.agent === agent)?.name ?? agent, maker: agent, folder: companion?.folder ?? "", model, effort, permissions: status.permissionMode, since: status.status !== "idle" && status.status || isHeld ? status.statusStartedAt ?? status.updatedAt : undefined, waits: isHeld ? waits : undefined, ...status.status === "attention" && { asks: true as const } };
  seatsMade.set(status, { of: companion, seat });
  return seat;
}
/** One folder, however it is written. */
const tidy = (path: string) => path.replaceAll("\\", "/").replace(/\/+$/, "").toLowerCase();
const roomsMade = new Map<string, { of: readonly unknown[]; room: Room }>();
/** One that is made of the same things is the same one, so that what is drawn of it is not drawn again. */
function same(id: string, of: readonly unknown[], make: () => Room): Room {
  const before = roomsMade.get(id);
  if (before && before.of.length === of.length && before.of.every((one, at) => one === of[at])) return before.room;
  const room = make();
  roomsMade.set(id, { of, room });
  return room;
}
/** Another agent asked something there, and has the answer: nothing of it is said to the person. What was handed on to somebody they tell the person of themselves. */
const ASKED = /^─+ From: .{0,300}?\(question\) ─/;
/** Nothing is in it, or nothing any more. Orca says so of one that went back to before its first words only once it was opened anew, and until then tells it as any that rests,
 *  without words. So it tells one as well whose agent was made to forget all of it: that has a row to say so. */
const isEmpty = ({ sessionId, status, latestPrompt, lastAssistantMessage }: ConversationStatus, sessions: State["sessions"]) => status === null || status === "idle" && !latestPrompt && !lastAssistantMessage && !!sessions[sessionId]?.every(({ body }) => body.kind === "status" && !("contextClear" in body));
/** Those with several are Orca's rooms. Every other conversation has one in it: an agent of some maker's, or a companion wherever they are. */
function roomsOf({ statuses, sessions, groups, companions, helpers, spoken, projects, home, copies = "?", makers, settings }: State): readonly Room[] {
  const helping = new Map(helpers.flatMap(one => one.session ? [[one.session, one.from] as const] : [])), outOf = Map.groupBy(helpers.filter(one => isOut(one, statuses)), ({ from }) => from), lastBack = new Map<string, number>();
  // That somebody is back is something new there, also where nobody has said a word of it.
  for (const { from, endedAt = 0 } of helpers) lastBack.set(from, Math.max(lastBack.get(from) ?? 0, endedAt));
  const at = new Map(companions.map(one => [one.workspace, one])), known = new Map(companions.map(one => [one.id, one])), places = new Map([...projects, ...home ? [home] : []].flatMap(project => // What was begun before Orca had the projects is kept by its folder alone.
    project.workspaces.flatMap(place => [place.id, place.folder].map(key => [key, { project, place }] as const)))), about = (id: string) => { const its = settings?.about?.[id]?.project; return its === undefined ? undefined : projects.find(project => project.id === its); }, named = new Map(settings?.left?.rooms.flatMap(({ name, sessions }) => sessions.map(id => [id, name] as const)));
  const several = groups.flatMap(group => [{ ...group, title: group.name, thread: undefined }, ...(group.threads ?? []).map(one => ({ ...one, title: one.title ?? group.name, thread: one.id }))].map(({ id, thread, title, createdAt, members: all }) => {
    const members = all.map(({ botId, sessionId }) => ({ companion: known.get(botId), status: statuses[sessionId], botId, sessionId }));
    const its = about(group.id);
    const out = members.flatMap(({ sessionId }) => outOf.get(sessionId) ?? []), back = Math.max(...members.map(({ sessionId }) => lastBack.get(sessionId) ?? 0));
    return same(id, [group, makers, its, back, ...members.flatMap(({ companion, status }) => [companion, status]), ...out], () => {
      const seats = members.map(({ companion, status, botId, sessionId }): Seat => status ? { ...seatOf(status, companion, makers), id: botId } : { id: botId, session: sessionId, companion: botId, name: companion?.name ?? botId, maker: companion?.maker ?? "", folder: companion?.folder ?? "", model: companion?.model, effort: companion?.effort, permissions: companion?.permissions });
      const latest = members.flatMap(({ status }) => status?.lastAssistantMessage ? status : []).sort((one, other) => other.updatedAt - one.updatedAt)[0];
      return { id, group, thread, out, name: title, folder: its?.folder ?? "", project: its?.id, seats, last: { at: Math.max(createdAt, back, ...members.map(({ status }) => status?.updatedAt ?? 0)), text: latest?.lastAssistantMessage ?? "", failed: latest?.turnOutcome === "failure" } };
    });
  }));
  const inRooms = new Set(groups.flatMap(({ threads = [], ...group }) => [group, ...threads]).flatMap(({ members, formerSessionIds = [] }) => [...members.map(({ sessionId }) => sessionId), ...formerSessionIds]));
  const alone = Object.values(statuses).flatMap((status): Room[] => {
    // A helper can be at work in the home of whoever sent them off, and is not that one.
    const { sessionId, workspaceId } = status, from = helping.get(sessionId), sender = from === undefined ? undefined : statuses[from], whose = sender && at.get(sender.workspaceId), helps = from === undefined ? undefined : whose?.name ?? makers.find(({ agent }) => agent === sender?.agent)?.name ?? "", out = outOf.get(sessionId) ?? [], host = at.get(workspaceId), companion = helps === undefined ? host : undefined, where = places.get(workspaceId), its = companion && about(sessionId), isAlways = companion && sessionId === companion.chat || undefined, isSpokenIn = !!spoken[sessionId]?.length || undefined, back = lastBack.get(sessionId) ?? 0;
    // What nobody has spoken in yet is none, but for the one that is always there. One that went back to before its first words has them in its box, and is
    // not taken from under whoever is in it.
    const isTakenBack = !isAlways && isEmpty(status, sessions) || undefined, isNone = isTakenBack && sessionId !== shown && !isWriting(sessionId);
    // A companion's nights are conversations too, and nobody's to read.
    if (isNone || inRooms.has(sessionId) || helps === undefined && (companion ? !companion.chats.includes(sessionId) : workspaceId.startsWith("folder:"))) return [];
    const isBefore = !workspaceId.includes("::") && !workspaceId.startsWith("folder:") || undefined, [of, path = ""] = workspaceId.split("::"), isGone = !where && tidy(path).startsWith(`${tidy(copies)}/`) || undefined, mine = isGone && projects.find(({ id }) => id === of);
    return [same(sessionId, [status, companion, from, helps, whose?.id, host, where?.project, its, makers, named.get(sessionId), isGone, mine, isTakenBack, isSpokenIn, back, ...out], () => ({
      id: sessionId, helps: helps === undefined ? undefined : { from: from!, name: helps, companion: whose?.id }, isSpokenIn, out, isBefore, isGone, isAlways, isTakenBack, name: isAlways ? companion!.name : isBefore && status.conversationNameSource !== "user" ? named.get(sessionId) || undefined : // So Orca calls what is done at its time.
        status.conversationName?.replace(/ run (\d+)$/, " #$1"), first: isBefore ? saidThere(status.latestPrompt) : status.latestPrompt, folder: its?.folder ?? host?.folder ?? where?.place.folder ?? workspaceId.replace(/^[^:]{2,}::/, ""),
      project: its?.id ?? mine?.id ?? (where && where.project !== home ? where.project.id : undefined), seats: [seatOf(status, companion, makers)], last: status.status === null && isAlways ? undefined : { at: Math.max(status.updatedAt, back), text: ASKED.test(status.latestPrompt) ? "" : status.lastAssistantMessage ?? "", failed: status.turnOutcome === "failure" },
    }))];
  });
  return [...several, ...alone];
}
export const isPutOff = ({ status, snoozedUntil }: BotItem) => status === "needs_you" && (snoozedUntil ?? 0) > Date.now();
const asksMade = new WeakMap<BotItem, Item>();
/** What an answer to it is kept under while it is written, also while it is put off. */
export const askId = ({ uid, question }: BotItem) => `${uid}/${question?.eventId ?? ""}`;
/** What a companion wants decided, as a question like any other, so that it is shown and answered as one. */
function askOf(of: BotItem): Item {
  const { title, question, lastActivityAt } = of, { text = "", decisions = [] } = question ?? {}, open = !decisions.length;
  const item = asksMade.get(of) ?? { itemId: askId(of), revision: 1, sequence: 0, observedAt: lastActivityAt, body: { kind: "question", question: title, options: [], resolution: { state: "pending" },
    questions: open ? [{ id: "0", question: text.split("\n")[0] || title, options: [], freeTextQuestionId: "0" }] : decisions.map(({ question, replies }, at) => ({ id: String(at), question, options: replies.map(({ label }) => ({ id: label, label })), freeTextQuestionId: String(at) })) } } satisfies Item;
  asksMade.set(of, item);
  return item;
}
/** It stands in the conversation it came up in, or else in the one that the person always has with that companion. */
function waitsOn(of: BotItem, rooms: readonly Room[], companions: readonly Companion[]): Waiting[] {
  const whose = companions.find(({ id }) => id === of.owner.botId);
  if (!whose || !of.question || of.status !== "needs_you" || isPutOff(of)) return [];
  const item = askOf(of), seatIn = (id: string | undefined) => rooms.flatMap(room => room.seats.flatMap(seat => seat.session === id ? [{ room, seat }] : []))[0];
  const seat: Seat = { id: of.chat.id, session: of.chat.id, companion: whose.id, name: whose.name, maker: whose.maker, folder: whose.folder };
  return [{ id: item.itemId, at: item.observedAt, item, of, ...seatIn(of.chat.id) ?? seatIn(whose.chat) ?? { room: { id: whose.chat ?? of.chat.id, name: whose.name, folder: whose.folder, seats: [seat] }, seat } }];
}
const cutsMade = new WeakMap<Cut, Item>();
function waitsCut(cut: Cut, rooms: readonly Room[]): Waiting[] {
  const { sessionId, latestPrompt, recordedAt } = cut, item = cutsMade.get(cut) ?? { itemId: `cut/${sessionId}`, revision: 1, sequence: 0, observedAt: recordedAt, body: { kind: "approval", title: latestPrompt, detail: null, options: [], resolution: { state: "pending" } } } satisfies Item;
  cutsMade.set(cut, item);
  return rooms.flatMap(room => room.isGone ? [] : room.seats.flatMap(seat => seat.session === sessionId && seat.since === undefined ? [{ id: item.itemId, at: recordedAt, room, seat, item, cut }] : [])).slice(0, 1);
}
/** What a page asks waits in the conversation it was opened from. A companion has their pages in all of theirs: it is the one that somebody works in the page out of, or
 *  else where they are at work, or were last. There it stays. */
function waitsOnPage({ workspace, session }: Page, asked: Question, { rooms, waiting, statuses, companions }: State): Waiting[] {
  const id = `page/${asked.requestId}`, was = waiting.find(one => one.id === id), at = was?.at ?? Date.now();
  const here = rooms.flatMap(room => room.isBefore || room.isGone ? [] : room.seats.flatMap(seat => workspace !== undefined && workspaceOf(seat, { statuses, companions }) === workspace ? [{ room, seat }] : [])).sort((one, other) => (other.room.last?.at ?? 0) - (one.room.last?.at ?? 0));
  const found = here.find(({ room }) => room.id === was?.room.id) ?? here.find(({ seat }) => seat.session === session) ?? here.find(({ seat }) => seat.since !== undefined) ?? here[0];
  return found ? [{ id, at, ...found, asked, item: was?.item ?? { itemId: id, revision: 1, sequence: 0, observedAt: at, body: { kind: "approval", title: "", detail: null, options: [], resolution: { state: "pending" } } } }] : [];
}
/** What each one that waits for the person is waiting to be told. Its conversation is followed for as long as it does. */
function waitingOf(state: State): readonly Waiting[] {
  const { rooms, sessions, waiting, items, cuts, pages, companions } = state;
  const all = [...pages.flatMap(page => page.questions?.filter(isForPerson).flatMap(asked => waitsOnPage(page, asked, state)) ?? []), ...items.flatMap(one => waitsOn(one, rooms, companions)), ...cuts.flatMap(one => waitsCut(one, rooms)), ...rooms.flatMap(room => room.seats.flatMap(seat => seat.asks ? (sessions[seat.session] ?? []).flatMap((item): Waiting[] => (item.body.kind === "approval" || item.body.kind === "question") && item.body.resolution.state === "pending" ? [{ id: item.itemId, at: item.observedAt, room, seat, item }] : []) : []))].sort((one, other) => one.at - other.at);
  const next = all.map(one => waiting.find(was => was.item === one.item && was.room === one.room) ?? one);
  return next.length === waiting.length && next.every((one, at) => one === waiting[at]) ? waiting : next;
}

export const readCompanions = async () => { set({ companions: await call("companion.list") }); await Promise.all([readItems(), readIdeas()]); };
/** One that stands as it did stays the same object. */
async function readPlugins() {
  const read = await call("plugin.list"), plugins = read.map(one => { const was = state.plugins.find(({ id }) => id === one.id); return was && JSON.stringify(was) === JSON.stringify(one) ? was : one; });
  if (plugins.length !== state.plugins.length || plugins.some((one, at) => one !== state.plugins[at])) set({ plugins });
}
/** How it stands with what one of them was sent off for. Once that is over it stays so, whatever they are at in the same conversation since. */
export function helperStands({ session, came }: Helper, statuses: State["statuses"]) {
  const status = session ? statuses[session]?.status : undefined;
  return came ?? (status === "attention" ? "needs-you" as const : status === "working" ? "running" as const : "waiting" as const);
}
/** Until when they were at it. Orca has no end of one that only left off: that is as their conversation came to rest, or as the person began something of their own
 *  there. */
export function untilOf({ session, startedAt, endedAt, came }: Helper, { statuses, spoken }: Pick<State, "statuses" | "spoken">): number {
  if (endedAt !== undefined || !came) return endedAt ?? Infinity;
  const rest = session ? statuses[session] : undefined, own = session ? spoken[session]?.find(({ at, isInto }) => !isInto && at >= startedAt)?.at : undefined;
  return Math.min(rest?.statusStartedAt ?? rest?.updatedAt ?? startedAt, own ?? Infinity);
}
/** They are not back yet. */
export const isOut = (helper: Helper, statuses: State["statuses"]) => ["needs-you", "running", "waiting"].includes(helperStands(helper, statuses));
/** What the companions thought could be done next. */
export async function readIdeas() {
  const told = await Promise.all(state.companions.map(({ id: botId }) => orca<{ activity: { upNext?: { state: Looked; items: Suggestion[] } } }>("bots.activity", { botId }).then(({ activity }) => ({ botId, activity }), () => undefined))), known = told.filter(one => one !== undefined);
  const ideas = known.flatMap(({ botId, activity: { upNext } }) => upNext?.items.map((one): Idea => ({ ...one, companion: botId })) ?? []), looked = Object.fromEntries(known.map(({ botId, activity: { upNext } }) => [botId, upNext?.state]));
  if (JSON.stringify([ideas, looked]) !== JSON.stringify([state.ideas, state.looked])) set({ ideas, looked });
}
/** So long until something is read again that may change without a word of it, or that could not be read. */
const AGAIN = 3000;
interface Reads { isBusy: boolean; isStale: boolean; timer?: ReturnType<typeof setTimeout> }
const reads = new Map<string, Reads>();
/** Keeps up with something Orca has: one read at a time, and once more where it was told of meanwhile, so that what was read last is what holds. `take` says
 *  whether it is to be looked at again after a while. */
async function keepUp<What>(name: string, read: () => Promise<What>, take: (what: What) => boolean) {
  const mine = reads.get(name) ?? { isBusy: false, isStale: false };
  reads.set(name, mine);
  clearTimeout(mine.timer);
  if (mine.isBusy) { mine.isStale = true; return; }
  mine.isBusy = true;
  let isOpen = true;
  do {
    mine.isStale = false;
    try { const what = await read(); if (reads.get(name) !== mine) return; isOpen = take(what); } catch { isOpen = true; }
  } while (mine.isStale && reads.get(name) === mine);
  mine.isBusy = false;
  if (isOpen && reads.get(name) === mine) mine.timer = setTimeout(() => void keepUp(name, read, take), AGAIN);
}
/** What is still on its way then is not taken any more. */
function leaveOff(names: readonly string[] = [...reads.keys()]) { for (const name of names) { clearTimeout(reads.get(name)?.timer); reads.delete(name); } }

/** What each gave back once they were done, by the dispatch. A list has only the beginning of that. */
const reports = new Map<string, Pick<Helper, "said" | "files">>();
function reportOf(result: string | null | undefined, state: string): Pick<Helper, "said" | "files"> {
  try {
    const { outcome, subject, body, filesModified = [], reportPath } = JSON.parse(result ?? "") as { outcome?: string; subject?: string; body?: string; filesModified?: string[]; reportPath?: string | null };
    // What was tried twice has one result, which is the later one's.
    return outcome === (state === "completed" ? "succeeded" : "failed") ? { said: body || subject, files: [...filesModified, ...reportPath ? [reportPath] : []] } : {};
  } catch { return {}; }
}
/** Whom somebody sent off from that conversation, the latest first. As long as one of them is out it is looked at again: that they left off is not always told. */
const readSent = (from: string) => keepUp(`sent/${from}`, async () => {
  const { workers } = await orca<{ workers: BotWorker[] }>("orchestration.sessionWorkers", { session: from }), back = workers.filter(({ dispatchId, state }) => (state === "completed" || state === "failed") && !reports.has(dispatchId));
  // How they stand is told also where what they said cannot be read yet.
  const isWhole = await Promise.all([...Map.groupBy(back, ({ runId }) => runId)].map(async ([run, all]) => {
    const { tasks } = await orca<{ tasks: { id: string; result: string | null }[] }>("orchestration.taskList", { run, brief: true });
    for (const { dispatchId, taskId, state } of all) reports.set(dispatchId, reportOf(tasks.find(({ id }) => id === taskId)?.result, state));
  })).then(() => true, () => false);
  return { workers, isWhole };
}, ({ workers, isWhole }) => {
  const sent = workers.map(({ dispatchId, title, agent, chatSessionId, worktreeId, summary, startedAt, settledAt, state }): Helper => ({ id: dispatchId, from, title, maker: agent ?? "", session: chatSessionId ?? undefined, workspace: worktreeId ?? undefined, startedAt, endedAt: settledAt ?? undefined, came: state === "completed" ? "done" : state === "failed" || state === "stopped" ? state : undefined, said: reports.get(dispatchId)?.said ?? summary ?? undefined, files: reports.get(dispatchId)?.files }));
  if (JSON.stringify(sent) !== JSON.stringify(state.helpers.filter(one => one.from === from))) set({ helpers: [...sent, ...state.helpers.filter(one => one.from !== from)] });
  // One that is gone has nothing to be read. One that is not told of yet is read once it is.
  for (const session of new Set(sent.flatMap(({ session }) => session ?? []))) if (state.statuses[session] && !reads.has(`spoken/${session}`)) void readSpoken(session);
  // One who left off without an end, and is at work: Orca had them go on, and says so in a moment.
  return !isWhole || workers.some(sessionWorkerIsRunning) || sent.some(one => one.came === "stopped" && one.endedAt === undefined && one.session !== undefined && (state.statuses[one.session]?.status ?? "idle") !== "idle");
});
/** What the person wrote there. Orca leaves out all that came from an agent, from a time that was set, or from itself. */
const readSpoken = (session: string) => keepUp(`spoken/${session}`, () => orca<{ entries: { timestamp?: number | null; turnKey?: string }[] }>("agentSession.conversationOutline", { sessionId: session }), ({ entries }) => {
  const all = entries.map(({ timestamp, turnKey }): Spoken => ({ at: timestamp ?? 0, ...turnKey !== undefined && { isInto: true } }));
  if (JSON.stringify(all) !== JSON.stringify(state.spoken[session] ?? [])) set({ spoken: { ...state.spoken, [session]: all } });
  return false;
});

/** The companion that each was asked of, by the message it went with. */
const askedOf = new Map<string, string>();
const requestIn = ({ body }: Item) => body.kind === "status" && body.botRequest?.messageId !== undefined ? [{ id: body.botRequest.messageId, companion: body.botRequest.toBotId }] : [];
/** Orca writes down that nobody answered a moment after whoever was asked is done. */
const readRequest = (id: string) => keepUp(`request/${id}`, () => orca<BotRequestStands>("bots.request.outcome", { messageId: id }), stands => {
  if (JSON.stringify(stands) !== JSON.stringify(state.requests[id])) set({ requests: { ...state.requests, [id]: stands } });
  const there = stands.chatId ? state.statuses[stands.chatId] : undefined;
  return stands.outcome === null && there?.status === "idle" && Date.now() - there.updatedAt < 60_000;
});
/** Reads what came of all that was asked in these rows for the first time, and of all in the conversation where another agent has written since. */
function hearRequests(items: readonly Item[], all: readonly Item[] = items) {
  const isWritten = items.some(({ body }) => body.kind === "message" && body.from !== undefined);
  for (const { id, companion } of (isWritten ? all : items).flatMap(requestIn)) if (isWritten || !askedOf.has(id)) { askedOf.set(id, companion); void readRequest(id); }
}
/** Each conversation is asked for that once, the latest first. From then on Orca tells of every one in which it has changed. */
const senders = new Set<string>();
async function readSenders() {
  for (const { sessionId } of Object.values(state.statuses).toSorted((one, other) => other.updatedAt - one.updatedAt)) if (!senders.has(sessionId)) { senders.add(sessionId); await readSent(sessionId); }
}
/** Something of a companion that is not written with the rest of them, but holds at once. */
export const setCompanion = async (botId: string, updates: object) => { await orca("bots.update", { botId, updates }); await readCompanions(); };
/** The one conversation the person always has with them, where what comes of their set times is told. It is begun with the first words there. */
export async function homeOf(botId: string): Promise<string> {
  const { sessionId } = await orca<{ sessionId: string }>("bots.chat.open", { botId });
  await readCompanions();
  return sessionId;
}
/** While they rest nothing is begun by them: no time of theirs is kept, they look around at nothing and tidy nothing up. */
export const letRest = (id: string, paused: boolean) => setCompanion(id, { paused });
/** So many pages of what is done with are read. */
let pages = 1, readings = 0;
/** What was there already stays the same object, so that an answer that is being written stays with it, and all that is known of a companion stays where it
 *  could not be read now. */
export async function readItems() {
  const mine = ++readings;
  const all = await Promise.all(state.companions.map(async ({ id: botId }) => {
    type Page = { items?: BotItem[]; nextClosedCursor?: string };
    try {
      const read = await orca<Page>("bots.items.owner.list", { botId, everyone: true }), items = [...read.items ?? []];
      let next = read.nextClosedCursor;
      for (let page = 1; page < pages && next; page++) { const more = await orca<Page>("bots.items.owner.list", { botId, everyone: true, closedOnly: true, closedCursor: next }); items.push(...more.items ?? []); next = more.nextClosedCursor; }
      return { items, hasOlder: !!next };
    } catch { return { items: state.items.filter(({ owner }) => owner.botId === botId), hasOlder: false }; }
  }));
  // Asked once more meanwhile, that answer is the newer one.
  if (mine !== readings) return;
  const items = [...new Map(all.flatMap(({ items }) => items).map(one => [one.uid, one])).values()].map(one => { const was = state.items.find(({ uid }) => uid === one.uid); return was && JSON.stringify(was) === JSON.stringify(one) ? was : one; }), hasOlderItems = all.some(({ hasOlder }) => hasOlder);
  if (hasOlderItems !== state.hasOlderItems || items.length !== state.items.length || items.some((one, at) => one !== state.items[at])) set({ items, hasOlderItems });
}
export const readOlderItems = () => { pages++; return readItems(); };
/** What was cut off as Daoris was closed, and is not gone on with. */
export async function readCuts() {
  const { sessions, failed } = await orca<{ sessions: Cut[]; failed: Cut[] }>("agentSession.restartResumable", {});
  set({ cuts: [...new Map([...sessions, ...failed].map(one => [one.sessionId, one])).values()] });
}
/** What is done when its time comes, with the last few times of each. */
export async function readTimes() {
  const { automations } = await orca<{ automations: Automation[] }>("automation.list", {}), ran = await Promise.all(automations.map(async ({ id: automationId }) => [automationId, (await orca<{ runs: AutomationRun[] }>("automation.runs", { automationId, preview: true, limit: 8 }).catch(() => ({ runs: [] }))).runs] as const));
  set({ times: automations, ran: Object.fromEntries(ran) });
}
export const readTools = async () => set({ tools: (await orca<{ servers: SharedTool[] }>("mcpServers.list", {})).servers });
export const readProjects = async () => set(await call("project.list"));
export const readMakers = async () => set({ makers: await call("makers.list") });
/** Which programs are on this computer. One can be installed while the window is open. */
export async function readInstalled() {
  try { const { agents } = await orca<{ agents: string[] }>("preflight.installedAgents", {}); set({ installed: agents, isInstalledUnread: false }); } catch (why) { set({ isInstalledUnread: true }); throw why; }
}
/** A room as Orca wants it named. */
export const roomIn = ({ id, group, thread }: Pick<Room, "id" | "group" | "thread">) => ({ groupId: group?.id ?? id, ...thread && { threadId: thread } });
export const readGroups = async () => set({ groups: (await orca<{ groups: Group[] }>("bots.groups.list")).groups });
export const readSettings = async () => set({ settings: await call("settings.read") });
/** What everybody may do from now on, where neither a companion nor a conversation says otherwise, and who does what. */
export async function changeSettings(what: Params<"settings.change">[0]) {
  await call("settings.change", what);
  await readSettings();
}

/** The makers whose models somebody asked for, each with how to hear no more of what was asked last. */
const asked = new Map<string, () => void>();
let times = 0;

/** Asks a maker for its models, which can start its program and take a while. What was read before is there meanwhile. With `again` the
 *  person is looking for one. With `anew` the program is asked whatever is known, as the person wants it, or since nothing came of it last. */
export function readModels(agent: string, again = false, anew = !!state.readings?.[agent]) {
  if (state.readings?.[agent] !== "reading" && (again || !asked.has(agent))) ask(agent, anew);
}
function ask(agent: string, anew = false) {
  asked.get(agent)?.();
  // What was asked about one of them belongs to the list from before, and can be asked again.
  for (const [key, leave] of looked) if (key.startsWith(`${agent}/`)) { leave(); looked.delete(key); if (state.looks?.[key]) set({ looks: { ...state.looks, [key]: false } }); }
  const told = (how: Reading | undefined) => ({ readings: { ...state.readings, [agent]: how } });
  set(told("reading"));
  asked.set(agent, wait({ agent, ...anew && { relist: true, waitForListing: true } }, answer => {
    const { listingInProgress, unavailable, unread } = answer ?? { unread: true };
    set({ ...take(agent, answer), ...told(listingInProgress ? "reading" : unavailable ?? (unread ? "unread" : undefined)) });
  }));
}
/** The first answer is what is known, and those after it wait for more. Each time has a name of its own: under the same one Orca would go on with
 *  what was asked before, for another account maybe. Gives back how to hear no more. */
function wait({ agent, ...first }: Params<"makers.models">[0], hear: (answer: Models | null) => void) {
  let how = first;
  return joinHostModelListingWait(`${agent} ${++times}`, () => { const params = { agent, ...how }; how = { ...first.model !== undefined && { model: first.model }, waitForListing: true }; return call("makers.models", params) as Promise<Models & { listingInProgress?: true }>; }, hear);
}
/** What was known goes on being there where an answer has none. */
const take = (agent: string, answer: Models | null) => answer?.models.length ? { models: { ...state.models, [agent]: answer.models } } : {};

/** The models somebody looked at that had not been said to think harder or less, by maker and id, each with how to hear no more. */
const looked = new Map<string, () => void>();
/** Asks how hard a model can think, once, where its maker says that of one at a time. */
export function readLevels(agent: string, model: string) {
  const key = `${agent}/${model}`, row = state.models[agent]?.find(({ id }) => id === model), told = (is: boolean) => ({ looks: { ...state.looks, [key]: is } });
  if (!row || row.efforts || looked.has(key) || state.readings?.[agent] === "reading" || !usesModelSpecificAcpEfforts(agent)) return;
  set(told(true));
  looked.set(key, wait({ agent, model }, answer => set({ ...take(agent, answer), ...told(!!answer?.listingInProgress) })));
}

/** Whose models a maker has: another account, or another person in the same one, has others. */
const whose = (agent: string, makers: readonly MakerAccounts[]) => { const one = makers.find(maker => maker.agent === agent)?.accounts.find(({ selected }) => selected); return one && [one.accountId, one.email, one.workspace].join("\n"); };
/** What was read for another account is no longer there to choose from, and is read for this one. After the host began anew `all` are asked for again. */
function hearAccounts(accounts: readonly MakerAccounts[], all = false) {
  const others = [...asked.keys()].filter(agent => whose(agent, accounts) !== whose(agent, state.accounts));
  set({ accounts, ...others.length && { models: Object.fromEntries(Object.entries(state.models).filter(([agent]) => !others.includes(agent))) } });
  for (const agent of all ? [...asked.keys()] : others) ask(agent);
}

export interface Found { room: Room; /** What was said there that has the words, and where it stands. */ said?: string | undefined; entry?: string | undefined }
/** The conversations in which all of these words were said, by anybody, the latest first: of all there are, or `among` these. */
export async function searchSaid(query: string, among?: readonly Room[]): Promise<readonly Found[]> {
  const found = new Map<string, Found>();
  for (const { session, said, line } of await call("talk.search", { query, ...among && { among: among.flatMap(({ seats, group }) => [...seats.map(({ session }) => session), ...group?.formerSessionIds ?? []]) } })) {
    const room = state.rooms.find(room => room.id === session || room.seats.some(one => one.session === session)) ?? state.rooms.find(({ group }) => group?.formerSessionIds?.includes(session));
    if (room && !found.has(room.id)) found.set(room.id, { room, said: previewText(said), entry: line });
  }
  return [...found.values()];
}

/** What an agent can be told by its name. It is asked again while its program is still putting that together. */
export async function readCommands(sessionId: string) {
  for (let tries = 0; tries < 5; tries++) {
    const { commands, commandsPending } = await orca<{ commands?: SlashCommand[]; commandsPending?: boolean }>("agentSession.commands", { sessionId });
    if (commands) set({ commands: { ...state.commands, [sessionId]: commands } });
    if (!commandsPending) return;
    await new Promise(next => setTimeout(next, 2000));
  }
}

/** How each conversation stood when it was last asked what it runs on, and when its replies were last counted. */
const stood = new Map<string, string>(), counted = new Map<string, number>();
function readMore({ sessionId, status, model, effort, permissionMode, updatedAt }: ConversationStatus) {
  const stands = JSON.stringify([status, model, effort, permissionMode]);
  if (stood.get(sessionId) !== stands) {
    stood.set(sessionId, stands);
    void orca<Run>("agentSession.options", { sessionId }).then(run => set({ runs: { ...state.runs, [sessionId]: run } }), () => stood.delete(sessionId));
  }
  if (status !== "idle" || counted.get(sessionId) === updatedAt) return;
  counted.set(sessionId, updatedAt);
  // What was known already stays the same object, so what is drawn of it is not drawn again.
  void call("talk.spent", { sessionId }).then(({ replies }) => { const before = state.spent[sessionId]; set({ spent: { ...state.spent, [sessionId]: replies.map((one, at) => { const was = before?.[at]; return was?.at === one.at && was.output === one.output ? was : one; }) } }); }, () => counted.delete(sessionId));
}

/** What it runs on now, where that was changed in a way that its status does not tell. */
export const readRun = async (sessionId: string) => set({ runs: { ...state.runs, [sessionId]: await orca<Run>("agentSession.options", { sessionId }) } });

const followed = new Set<string>();
function followAll() {
  const room = state.rooms.find(({ id }) => id === shown), wanted = new Set([...shown !== undefined && !room?.group ? [shown] : [], ...room?.seats.filter(({ session }) => state.statuses[session]).map(({ session }) => session) ?? [], ...state.rooms.flatMap(({ seats }) => seats.flatMap(({ asks, session }) => asks ? session : []))]);
  for (const sessionId of followed) if (!wanted.has(sessionId)) { followed.delete(sessionId); void call("orca.leave", { id: `talk/${sessionId}` }); }
  for (const sessionId of wanted) if (!followed.has(sessionId)) { followed.add(sessionId); call("orca.follow", { id: `talk/${sessionId}`, method: "agentSession.subscribe", params: { sessionId, capabilities: { promptSuggestions: 1 } } }).catch(() => followed.delete(sessionId)); }
  for (const { session } of room?.seats ?? []) if (state.statuses[session]) readMore(state.statuses[session]);
}

async function readLines(id: string) {
  const at = roomIn(state.rooms.find(room => room.id === id)!), { messages } = await orca<{ messages: RoomMessage[] }>("bots.groups.read", { ...at, includeReplies: true }), before = new Map(state.lines[id]?.map(one => [one.id, one]));
  // What was said stays the same object, so what is drawn of it is not drawn again.
  set({ lines: { ...state.lines, [id]: messages.map(one => { const was = before.get(one.id); return was && JSON.stringify(was) === JSON.stringify(one) ? was : one; }) } });
  for (const { operationId, reply, error } of messages.flatMap(({ turns }) => turns)) {
    if ((reply === undefined && !error) || state.turns[operationId]) continue;
    set({ turns: { ...state.turns, [operationId]: [] } });
    void orca<{ items: Item[] }>("bots.groups.turnRows", { ...at, operationId }).then(({ items }) => { set({ turns: { ...state.turns, [operationId]: items.toSorted(order) } }); hearRequests(items); }, () => {});
  }
}

export function showRoom(id: string | undefined) {
  shown = id;
  // One that is empty is there only for as long as they are in it.
  set({ statuses: state.statuses });
  followAll();
  if (state.rooms.find(room => room.id === id)?.group) void readLines(id!);
}

const order = (one: Item, other: Item) => one.sequence - other.sequence || (one.sequenceIndex ?? 0) - (other.sequenceIndex ?? 0);
function hearTalk(sessionId: string, event: ConversationEvent) {
  if (event.type === "end" || event.type === "failed") return void followed.delete(sessionId);
  const page = "page" in event ? event.page : event.batch;
  let rows = state.sessions[sessionId];
  if ("page" in event) {
    rows = page.items.toSorted(order);
  } else if (page.items.length || page.removedItemIds.length) {
    const all = new Map(rows?.map(row => [row.itemId, row]));
    for (const id of page.removedItemIds) all.delete(id);
    for (const item of page.items) all.set(item.itemId, item);
    rows = [...all.values()].sort(order);
  }
  const { queuedMessages, backgroundTasks, promptSuggestion } = event, { submissions = [] } = page;
  // A page has what became of all, and what comes after it only what is new.
  const sent = "page" in event || submissions.length ? [...new Map([..."page" in event ? [] : state.sent[sessionId] ?? [], ...submissions].map(one => [one.clientMessageId, one])).values()] : undefined;
  set({ ...sent && { sent: { ...state.sent, [sessionId]: sent } }, ...promptSuggestion !== undefined && { hints: { ...state.hints, [sessionId]: promptSuggestion?.text } }, ...rows !== state.sessions[sessionId] && { sessions: { ...state.sessions, [sessionId]: rows! } }, ...backgroundTasks !== undefined && { besides: { ...state.besides, [sessionId]: backgroundTasks } }, ...queuedMessages !== undefined && { queues: { ...state.queues, [sessionId]: queuedMessages } } });
  hearRequests(page.items, rows);
  if ("page" in event && event.page.hasOlder) void readOlder(sessionId, event.page.epoch).catch(() => {});
}
/** What came before the first that is kept, until all of it is there. */
async function readOlder(sessionId: string, epoch: string) {
  for (let more = true; more && followed.has(sessionId); ) {
    const first = state.sessions[sessionId]?.[0];
    if (!first) return;
    const { page } = await orca<{ page: HistoryPage }>("agentSession.history", { sessionId, direction: "before", cursor: { epoch, sequence: first.sequence } }), known = new Set(state.sessions[sessionId]?.map(({ itemId }) => itemId)), older = page.items.filter(({ itemId }) => !known.has(itemId));
    more = page.hasOlder && older.length > 0;
    if (older.length) set({ sessions: { ...state.sessions, [sessionId]: [...older, ...state.sessions[sessionId]!].sort(order) } });
    hearRequests(older);
  }
}

/** The conversations with whoever is reached elsewhere that were looked at once more as they began to work, and as they were done. That one was begun there is
 *  written down in between, and Orca tells nobody of it. */
const placed = new Set<string>();
function hearStatus(event: StatusEvent) {
  if (event.type === "end" || event.type === "failed") return;
  // A snapshot is what there is to add, and not all there is: one comes with nothing but the names that were found meanwhile.
  const { sessionIds = [] } = event.type === "removed" ? event : {}, news = event.type === "snapshot" ? event.sessions : event.type === "status" ? [event.session] : [], names = event.type === "snapshot" ? event.conversationNames ?? [] : [];
  const was = state.statuses, statuses = { ...was }, turned = new Set(news.flatMap(({ sessionId, status }) => was[sessionId]?.status === status ? [] : sessionId));
  // One that is told of again, as one is whose copy was taken away, is asked for all of it again.
  for (const id of sessionIds) { delete statuses[id]; senders.delete(id); }
  leaveOff(sessionIds.flatMap(id => [`sent/${id}`, `spoken/${id}`]));
  // The last that was said is told in lists, on a line, without marks and pages.
  for (const one of news) statuses[one.sessionId] = one.lastAssistantMessage ? { ...one, lastAssistantMessage: previewText(withoutNativeChatVisualDirectiveLines(one.lastAssistantMessage)) } : one;
  for (const { sessionId, conversationName } of names) { const one = statuses[sessionId]; if (one) statuses[sessionId] = { ...one, conversationName: conversationName ?? undefined }; }
  set({ statuses, isListed: true, ...sessionIds.length && { helpers: state.helpers.filter(({ from }) => !sessionIds.includes(from)) } });
  if (event.type === "snapshot" && news.length) void readSenders();
  // How somebody stands who was sent off, and what came of something that was asked, can be another once their conversation goes on or comes to rest.
  for (const from of new Set(state.helpers.flatMap(({ session, from }) => session !== undefined && turned.has(session) ? from : []))) void readSent(from);
  for (const { sessionId, latestPrompt } of news) if (was[sessionId]?.latestPrompt !== latestPrompt && state.helpers.some(({ session }) => session === sessionId)) void readSpoken(sessionId);
  const turnedThere = new Set(news.flatMap(({ sessionId, workspaceId }) => turned.has(sessionId) ? state.companions.find(({ workspace }) => workspace === workspaceId)?.id ?? [] : []));
  for (const [id, companion] of askedOf) if (turnedThere.has(companion)) void readRequest(id);
  // One that a companion has begun meanwhile, by themselves or with somebody.
  if (news.filter(({ sessionId, workspaceId, status }) => { const one = state.companions.find(({ workspace }) => workspace === workspaceId); return one && (!one.chats.includes(sessionId) || status !== null && !one.elsewhere[sessionId] && isReached(one, state.plugins) && !placed.has(`${sessionId} ${status}`) && placed.add(`${sessionId} ${status}`)); }).length) void readCompanions();
  if (state.cuts.some(({ sessionId }) => sessionIds.includes(sessionId) || news.some(one => one.sessionId === sessionId))) void readCuts();
  followAll();
  for (const hear of others) for (const status of event.type === "status" ? news : []) hear(status);
}
/** What Orca tells its own window of what has changed. */
function hearOrca(event: { type: string; kinds?: string[]; groupIds?: string[]; sessionId?: string }) {
  if (event.type === "reposChanged" || event.type === "worktreesChanged") void readProjects();
  if (event.type === "automationsChanged") void readTimes();
  if (event.type === "mcpServersChanged") void readTools();
  if (event.type === "orchestrationSessionWorkersChanged") void readSent(event.sessionId!);
  if (event.type !== "botsChanged") return;
  if (!event.kinds || event.kinds.includes("bot") || event.kinds.includes("settings")) void readCompanions();
  else { if (event.kinds.includes("items")) void readItems(); if (event.kinds.includes("lookAround")) void readIdeas(); }
  if (event.kinds && !event.kinds.includes("groups")) return;
  void readGroups();
  const group = state.rooms.find(({ id }) => id === shown)?.group;
  if (group && (!event.groupIds || event.groupIds.includes(group.id))) void readLines(shown!);
}

type Heard = (status: ConversationStatus) => void;
const others = new Set<Heard>();
/** Told of every conversation that stands otherwise than before, for what is done about it once and not shown. */
export const onStatus = (hear: Heard) => { others.add(hear); return () => { others.delete(hear); }; };

async function begin() {
  leaveOff();
  for (const known of [followed, stood, counted, senders, askedOf]) known.clear();
  set({ statuses: {}, isListed: false });
  await Promise.all([readSettings(), readPlugins(), readCompanions(), readProjects(), readGroups(), readTimes(), readMakers(), call("accounts.subscribe").then(accounts => hearAccounts(accounts, true))]);
  void Promise.all([readInstalled(), readTools()]).catch(() => {});
  await Promise.all([call("orca.follow", { id: "status", method: "agentSession.subscribeStatus" }), call("orca.follow", { id: "orca", method: "runtime.clientEvents.subscribe", params: {} })]);
  showRoom(shown);
  // Orca goes on by itself with what was only at work, and answers once that is settled.
  void orca("agentSession.restartLaunchSettled", {}).then(readCuts).catch(() => {});
}
function stands(host: HostState) {
  set({ host });
  if (host.phase === "ready") void begin(); else leaveOff();
}

bridge.host.onNotice((name, params) => {
  if (name === "accounts.event") return hearAccounts((params as Notices["accounts.event"]).makers);
  if (name === "plugins.changed") return void readPlugins();
  if (name !== "orca.told") return;
  const { id, event } = params as Notices["orca.told"];
  if (id === "status") hearStatus(event);
  else if (id === "orca") hearOrca(event);
  else if (id.startsWith("talk/")) hearTalk(id.slice(5), event);
});
bridge.pages.onChanged(pages => set({ pages }));
void bridge.pages.list().then(pages => set({ pages }));
bridge.host.onState(stands);
void bridge.host.state().then(stands);
