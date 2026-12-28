// Where the person is in the window, where they have been, and what can be done from every place.
import { createContext, use } from "react";
import type { ConversationListItem, ReadingPlace } from "@daoris/ui/conversation";
import type { OutputItem } from "@daoris/ui/outputs";
import { draftText, isBlank, tokensIn, type PromptDraft, type PromptSource, type Recipient } from "@daoris/ui/prompt";
import { structuredAgentSessionSendBody } from "@daoris/refs/orca-tools";
import { imageType } from "@daoris/documents";
import { wantOf, whole as inPlace } from "./calls.ts";
import { keep, kept, roomDraft, type Marks } from "./kept.ts";
import { branchName } from "./copies.ts";
import { giveFiles } from "./files.ts";
import { readyMakers, type People } from "./people.ts";
import { begunElsewhere } from "./plugins.ts";
import { paceAs } from "./running.ts";
import type { SlashCommand } from "@daoris/refs/orca";
import { act, call, follow, now, orca, readCompanions, readGroups, readProjects, readSettings, roomIn, type Choice, type Project, type Room, type Run, type Seat, type State, type Waiting } from "./store.ts";
import { withFiles } from "./talk.ts";
import type { Say } from "./words.ts";

export type Stop =
  | { to: "start" | "home" | "inbox" | "times" | "members" }
  | { to: "room"; room: string; /** The line to stand at. */ entry?: string }
  | { to: "settings"; section?: string; /** The one of its kind that is open there, or `new`. */ id?: string; /** The account to stand at. */ account?: string; /** The setting to stand at, by the words it goes by there. */ setting?: string };

/** What new work begins with, beside its words. */
export interface Start {
  /** The companions it is with, by id. With none it is an agent's of whichever maker was chosen. */
  people: readonly string[];
  /** A project there is, or a folder for a new one. */
  place?: { project?: string; folder?: string };
  /** What an agent alone is to run on, and what it may do. */
  choice?: Choice;
  /** The companions go without what is known in the project. */
  alone?: boolean | undefined;
}

export interface Desk {
  at: Stop;
  go: (stop: Stop) => void;
  back?: () => void;
  forward?: () => void;
  start: Start;
  /** Lets the person choose a folder, and begins there. */
  openFolder: () => void;
  search: () => void;
  /** Has a file at hand that nobody made here, to be opened beside the conversation by its id. */
  look: (file: OutputItem) => void;
}
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = () => use(DeskContext)!;

export const baseName = (path: string) => path.replace(/[\\/]+$/, "").split(/[\\/]/).at(-1) || path;
export const setDraft = (id: string, draft: PromptDraft) => {
  const { [id]: _, ...rest } = kept("drafts");
  keep("drafts", isBlank(draft) ? rest : { ...rest, [id]: draft });
};
/** Changes that much of what new work is to begin with. The rest stays, as its words do, until it has begun. */
export const startWith = (change: { [Name in keyof Start]?: Start[Name] | undefined }) => keep("start", { ...kept("start"), ...change } as Start);
export const setPlace = (id: string, place: ReadingPlace) => keep("places", { ...kept("places"), [id]: place });
/** What the person has marked a conversation with: pinned, put away, or read up to when. */
export const mark = (ids: readonly string[], what: Marks) => keep("marks", { ...kept("marks"), ...Object.fromEntries(ids.map(id => [id, { ...kept("marks")[id], ...what }])) });

/** Puts words behind those that are being written somewhere already, and never in their place. */
export function addToDraft(id: string, words: PromptDraft) {
  const had = kept("drafts")[id] ?? [];
  if (!isBlank(words)) setDraft(id, isBlank(had) ? words : [...had, "\n\n", ...words]);
}
/** Puts words that were said already, and what came with them, behind those that are being written in a conversation. Gives back how to undo that. */
export function putBack(room: string, text: string, files: readonly string[]) {
  const id = roomDraft(room), words = kept("drafts")[id] ?? [], had = kept("files")[id] ?? [];
  addToDraft(id, [text]);
  giveFiles(id, files);
  return () => { setDraft(id, words); keep("files", { ...kept("files"), [id]: had }); };
}
/** Where something stands that was said in a conversation, by the row it was heard as: see the host's companions.ts. Nothing where that conversation is gone. */
export function placeOf(talk: string, line?: string): Extract<Stop, { to: "room" }> | undefined {
  const { rooms } = now(), room = rooms.find(({ id, seats }) => id === talk || seats.some(({ session }) => session === talk)) ?? rooms.find(({ group }) => group?.formerSessionIds?.includes(talk));
  return room && { to: "room", room: room.id, ...line !== undefined && { entry: !room.group ? line : line.startsWith("turn/") ? `turn-${line.slice(5)}` : `said-${line}` } };
}
/** What a conversation is called: as the person or Orca named it, or how it began. */
export function titleOf(room: Room | undefined): string {
  const [line] = (room?.name || room?.first || "").trim().split("\n");
  return line!.length > 80 ? `${line!.slice(0, 80)}…` : line!;
}
export const waitsIn = (room: Room, waiting: readonly Waiting[]) => waiting.filter(one => one.room.id === room.id);
/** Somebody there is at work, or whoever they sent off is. */
export const isAtIt = ({ seats, out }: Room) => seats.some(({ since }) => since !== undefined) || !!out?.length;
/** Of a helper and whoever sent them off alone. Once the person has spoken there themselves it is a conversation of theirs, and what is answered there is for them. */
export const isHelpers = ({ helps, isSpokenIn }: Room) => !!helps && !isSpokenIn;
/** Put away. A helper's own conversation is as soon as they are done: what came of it is told by whoever sent them off, and there it is opened from. */
export const isAway = (room: Room, marks: Readonly<Record<string, Marks>>) => marks[room.id]?.archived ?? (isHelpers(room) && !isAtIt(room));
/** What was there before this window kept any marks is not new, nor is what a helper said to whoever sent them off. */
export const isUnread = (room: Room, marks: Readonly<Record<string, Marks>>) => !!room.last?.text && !isHelpers(room) && !isAtIt(room) && room.last.at > (marks[room.id]?.read ?? kept("since"));

/** Whoever is back wakes the one who sent them off, who goes on then. Until so long after nobody is said to be done. */
const waking = 1500;
/** Tells of each conversation once all are done who were at work in it, also those they sent off, whichever of them was the last. */
export function onDone(hear: (room: Room) => void): () => void {
  const atIt = new Set<string>(), due = new Map<string, ReturnType<typeof setTimeout>>();
  const drop = (id: string) => { clearTimeout(due.get(id)); due.delete(id); };
  const look = () => {
    const { rooms } = now(), there = new Set(rooms.map(({ id }) => id));
    for (const id of [...atIt, ...due.keys()]) if (!there.has(id)) { atIt.delete(id); drop(id); }
    for (const room of rooms) {
      if (isAtIt(room)) { atIt.add(room.id); drop(room.id); }
      else if (atIt.delete(room.id)) due.set(room.id, setTimeout(() => { due.delete(room.id); const is = now().rooms.find(({ id }) => id === room.id); if (is) hear(is); }, waking));
    }
  };
  look();
  const leave = follow(look);
  return () => { leave(); for (const id of [...due.keys()]) drop(id); };
}

/** When somebody whose accounts are used up goes on. */
export function heldUntil(waits: NonNullable<Seat["waits"]>, say: Say) {
  const until = goesOnAt(waits), far = until - Date.now() > 86_400_000;
  return say.talk.waits(new Intl.DateTimeFormat(document.documentElement.lang, { hour: "2-digit", minute: "2-digit", ...far && { month: "short", day: "numeric" } }).format(until));
}
export const goesOnAt = ({ switchResetAt = Infinity, continueAt, resetsAt }: NonNullable<Seat["waits"]>) => Math.min(switchResetAt, continueAt ?? resetsAt);

/** How a room stands. Where everybody at work in it waits for an account, `held` says until when. */
function standsAt(room: Room, asked: boolean) {
  const { seats, last } = room, working = seats.filter(({ since }) => since !== undefined), held = working.every(({ waits }) => waits) ? working[0]?.waits : undefined;
  return { state: asked ? "needs-you" as const : held ? "waiting" as const : isAtIt(room) ? "running" as const : last?.failed ? "failed" as const : "idle" as const, held };
}

/** A room as a line of the list. */
export function itemOf(room: Room, { waiting, companions, plugins, times, ran }: Pick<State, "waiting" | "companions" | "plugins" | "times" | "ran">, marks: Readonly<Record<string, Marks>>, people: People, drafts: Readonly<Record<string, PromptDraft>>, say: Say): ConversationListItem {
  const [asks] = waitsIn(room, waiting), elsewhere = begunElsewhere(room, { companions, plugins }), draft = drafts[roomDraft(room.id)], { state, held } = standsAt(room, !!asks || room.seats.some(({ asks }) => asks)), { pinned = room.isAlways } = marks[room.id] ?? {};
  return {
    ...room.helps !== undefined ? { origin: say.talk.sentBy(room.helps.name) } : elsewhere !== undefined ? { origin: say.elsewhere.from(people.app(elsewhere)), originIcon: "phone" } : // One in which it is only told of was begun by somebody.
      times.some(({ id, bot }) => bot?.runsIn !== "chat" && ran[id]?.some(({ chatSessionId }) => chatSessionId === room.id)) && { origin: say.talk.timed },
    id: room.id, title: titleOf(room), at: room.last?.at, project: room.project, pinned, archived: isAway(room, marks),
    state, now: asks ? wantOf(asks, room.folder, say) : held ? heldUntil(held, say) : room.out?.length ? say.talk.out(room.out.map(({ title }) => title)) : room.isBefore ? say.before.listed : undefined, preview: room.isBefore ? say.before.listed : room.last?.text, unread: isUnread(room, marks) ? 1 : 0, draft: !!draft, draftText: draft && draftText(draft), participants: room.seats.map(people.seat),
  };
}

export const rename = async (room: Room, name: string) => { const { id, group, thread } = room; await (thread ? orca("bots.groups.renameThread", { ...roomIn(room), title: name }) : group ? orca("bots.groups.update", { groupId: id, revision: group.revision, name }) : orca("agentSession.rename", { sessionId: id, name })); };

/** Those that go by themselves: what was begun anew in a room goes with the room. */
const ownOf = (rooms: readonly Room[]) => rooms.filter(({ group, thread }) => !thread || !rooms.some(room => !room.thread && room.group?.id === group!.id));
/** Why one of these cannot go. What was begun anew in a room does not go without it, and a companion always has the one conversation. */
export function keptFrom(rooms: readonly Room[], say: Say): string | undefined {
  if (ownOf(rooms).some(({ thread }) => thread)) return say.remove.thread;
  const always = rooms.find(({ isAlways }) => isAlways);
  return always && say.remove.home(always.seats[0]?.name ?? "");
}
/** What is said before these go, where that is more than their number tells: a room goes with all that was begun anew in it. */
export function removalOf(rooms: readonly Room[], all: readonly Room[], say: Say): string | { cannot: string } | undefined {
  const cannot = keptFrom(rooms, say);
  if (cannot) return { cannot };
  const whole = rooms.filter(({ group, thread }) => group && !thread), anew = all.filter(({ group, thread }) => thread && whole.some(room => room.group!.id === group!.id)).length;
  return whole.length ? rooms.length === 1 ? say.remove.sureRoom(anew) : say.remove.sureRooms(rooms.length, whole.length) : undefined;
}
/** Several of them. Nothing goes where one of them cannot. */
export async function removeAll(rooms: readonly Room[], say: Say, gone: (room: Room) => void) {
  const cannot = keptFrom(rooms, say);
  if (cannot) throw new Error(cannot);
  for (const room of ownOf(rooms)) { await remove(room, say); gone(room); }
}
/** All that was said there is gone, with whatever goes on in it. A room goes with all that was begun anew in it. */
export async function remove(room: Room, say: Say) {
  const { id, group, thread, seats } = room;
  // Orca has no way to end one of them alone.
  if (thread) throw new Error(say.remove.thread);
  if (group) { await orca("bots.groups.delete", { groupId: id }); await readGroups(); }
  else {
    const { outcome, reason } = await orca<{ outcome: string; reason?: string }>("agentSession.delete", { sessionId: id });
    if (outcome !== "deleted") throw new Error(reason === "home" ? say.remove.home(seats[0]?.name ?? "") : reason === "workers" ? say.remove.helpers : say.remove.busy);
    if (seats[0]?.companion !== undefined) await readCompanions();
  }
  setDraft(roomDraft(id), []);
}
/** The same several again, with nothing of what was said before. Gives back which room that is. */
export async function beginAnew(room: Room): Promise<string> {
  const { threadId } = await orca<{ threadId: string }>("bots.groups.newThread", { groupId: room.group!.id });
  await readGroups();
  return threadId;
}
/** So long Orca waits for an agent to start, unless it is told otherwise. */
const STARTING = 60_000;
/** Has somebody who was sent off stop, with whomever they sent off themselves. One who is still starting cannot be stopped yet, and is as soon as they have begun.
 *  What did not stop is said. */
export async function stopHelper(dispatch: string, say: Say) {
  type Stopped = { state: string; lastError?: string | null; helperStopError?: string; helpers?: { outcome: string }[] };
  const until = Date.now() + STARTING, stop = async (): Promise<Stopped> => { try { return await orca<Stopped>("orchestration.workerStop", { dispatch }); } catch (why) { if (Date.now() > until || !/cannot stop from starting/.test((why as Error).message)) throw why; await new Promise(next => setTimeout(next, 500)); return stop(); } };
  const { state, lastError, helperStopError, helpers = [] } = await stop();
  const isOver = /^(succeeded|failed|stopped|abandoned)$/.test(state), left = helpers.filter(({ outcome }) => !/^(stopped|already_finished)$/.test(outcome)).length, why = lastError || helperStopError;
  if (!isOver || left || helperStopError) throw new Error([!isOver && say.overview.unstopped, (left > 0 || helperStopError) && say.overview.unstoppedToo(left), why].filter(Boolean).join(" "));
}
/** Who is in a room from now on. Whoever answered there alone and is not in it any more leaves nobody to answer what names nobody. */
export async function seat(groupId: string, botIds: readonly string[]): Promise<{ isNobodys: boolean }> {
  const { revision, replyMode: was } = now().groups.find(({ id }) => id === groupId)!;
  await orca("bots.groups.update", { groupId, revision, botIds });
  await readGroups();
  return { isNobodys: was?.kind === "bot" && !botIds.includes(was.botId) };
}

/** Who answers in a room what names nobody. Orca keeps it with the room. */
export type Answering = NonNullable<NonNullable<Room["group"]>["replyMode"]>;
const choosing = new Map<string, Promise<void>>();
/** One choice after the other, so that the last holds. What is said there next waits for it, and is not sent where nothing came of it. */
export function letAnswer(groupId: string, replyMode: Answering, say: Say): Promise<void> {
  const done = (choosing.get(groupId) ?? Promise.resolve()).catch(() => {}).then(async () => {
    try {
      await readGroups();
      await orca("bots.groups.update", { groupId, revision: now().groups.find(({ id }) => id === groupId)!.revision, replyMode });
      await readGroups();
    } catch (cause) { throw new Error(say.talk.unchanged((cause as Error).message), { cause }); }
  });
  choosing.set(groupId, done);
  return done;
}
/** What the agent there can be told by its name, and what can be done to the conversation itself. Codex tells its skills by another sign than its commands. */
export function commandsFor(commands: readonly SlashCommand[] = [], run: Run | undefined, maker: string | undefined, say: Say): readonly PromptSource[] {
  const own = (run?.conversationCommands ?? []).map(name => ({ id: `own/${name}`, label: `/${name}`, icon: "terminal" as const, description: say.box.commands[name], token: { text: `/${name}` } })), taken = new Set<string>(run?.conversationCommands);
  const items = [...own, ...commands.filter(({ name }) => !taken.has(name)).map(({ name, displayName, description, argumentHint, kind, path, unavailableReason }) => ({ id: `${kind}/${path ?? name}`, label: displayName ?? `/${name}`, keywords: [name], icon: kind === "skill" ? "sparkle" as const : "terminal" as const, ...description && { description }, ...argumentHint && { args: argumentHint }, ...unavailableReason && { unavailable: unavailableReason }, token: { label: `/${name}`, text: `${kind === "skill" && maker === "codex" ? "$" : "/"}${name}` } }))];
  return items.length ? [{ id: "commands", trigger: "/", aliases: ["、"], where: "start", title: say.box.does, items }] : [];
}
/** A project's own folder or a copy of it, and what it is called. */
export interface Files { id: string; folder: string; name: string }
export const filesIn = (project: Project | undefined, say: Say, tree = project?.workspaces.find(({ isMain }) => isMain)): Files | undefined => project && tree && { id: tree.id, folder: tree.folder, name: tree.isMain ? project.name : `${project.name} · ${say.overview.copy(branchName(tree.branch))}` };
/** The files there whose names have these letters in them. */
export async function findFiles({ id }: Files, query: string) {
  const { files } = await orca<{ files: { relativePath: string; basename: string }[] }>("files.searchPaths", { worktree: `id:${id}`, query, limit: 12 });
  return files;
}
/** The lines of the files there that have these words in them, the first of each file. */
export async function findLines({ id }: Files, query: string) {
  const { files } = await orca<{ files: { relativePath: string; matches: { line: number; lineContent: string }[] }[] }>("files.search", { worktree: `id:${id}`, query, maxResults: 60 });
  return files.slice(0, 12).flatMap(({ relativePath, matches: [first] }) => first ? [{ relativePath, line: first.line, text: first.lineContent.trim().slice(0, 160) }] : []);
}
/** The files of the folder that all of this is about. An agent that works there knows them from there, and a companion by the whole of their path. */
export const filesFor = (there: Files | undefined, whole: boolean, say: Say): readonly PromptSource[] => {
  return !there ? [] : [{ id: "files", trigger: "@", title: say.box.files(there.name), empty: say.box.noFile, items: async ({ text }) => {
    return (await findFiles(there, text)).map(({ relativePath, basename }) => ({ id: relativePath, label: basename, icon: "file" as const, description: relativePath === basename ? undefined : relativePath.slice(0, -basename.length - 1), token: { text: `@${whole ? inPlace(relativePath, there.folder) : relativePath}` } }));
  } }];
};
/** Goes on from one of the answers there in a conversation of its own. What was there stays as it was. */
export async function branch(room: Room, throughItemId: string, say: Say): Promise<string> {
  const { id, seats: [seat], project } = room, next = crypto.randomUUID(), { workspaceId, agent } = now().statuses[id]!;
  await act("create", next, { worktree: `id:${workspaceId}`, agent, forkFrom: { sessionId: id, throughItemId } });
  // Both would have one name otherwise, and all that is copied would count as new.
  mark([next], { read: Date.now() });
  await orca("agentSession.rename", { sessionId: next, name: say.talk.branched(titleOf(room)) });
  if (seat?.companion !== undefined) { await call("project.about", { id: next, ...project !== undefined && { project } }); await Promise.all([readSettings(), readCompanions()]); }
  return next;
}
/** Those who can be called by name while writing, by their companion's id, and all of them at once by the word Orca knows for it. */
export const callable = (people: readonly { id: string; who: Recipient["who"] }[], say: Say): readonly PromptSource[] => [{ id: CALLED, trigger: "@", title: say.talk.here, items: [...people.map(({ id, who }) => ({ id, label: who.name, icon: "person" as const, ...who.maker && { description: who.maker } })), { id: EVERYONE, label: EVERYONE, icon: "people" as const, description: say.talk.everyone, keywords: say.talk.everyoneToo }] }];
const CALLED = "people", EVERYONE = "everyone";
/** One of them called, as if picked from there. */
export const calling = ({ id, who }: { id: string; who: Recipient["who"] }): PromptDraft => [{ id, kind: CALLED, label: who.name, text: `@${who.name}` }, " "];
/** Those who were picked from there, of all these. */
export const pickedIn = (draft: PromptDraft, people: readonly string[]) => [...new Set(tokensIn(draft).flatMap(({ kind, id }) => kind !== CALLED ? [] : id === EVERYONE ? people : id))];

/** Pictures are shown to an agent, and any other file it is told of by where it is. */
const parted = (files: readonly string[]) => ({ pictures: files.filter(path => imageType(path)), rest: files.filter(path => !imageType(path)) });
/** Says something there. `to` are the companions it is for where there are several, `picked` those who were called by name in it, and `queue` has it wait until the turn at hand is over. */
export async function speak(room: Pick<Room, "id" | "group" | "thread" | "seats">, text: string, files: readonly string[], { to = [], picked = [], queue = false, next }: { to?: readonly string[]; picked?: readonly string[]; queue?: boolean; /** Another maker's agent is to take over with these words. */ next?: Choice | undefined } = {}) {
  const { pictures, rest } = parted(files), words = withFiles(text, rest);
  // What is asked of the conversation itself is no word to the agent in it.
  const [, command, instructions = ""] = !room.group && !next && /^\/(clear|compact)(?:\s+([^]+))?$/.exec(words.trim()) || [];
  if (command && now().runs[room.id]?.conversationCommands?.includes(command as "clear")) return tellTalk(room.id, command as "clear", instructions);
  if (!room.group) return act("send", room.id, { body: structuredAgentSessionSendBody(words, pictures.map(path => ({ path })), now().commands[room.id]?.flatMap(({ kind, name, path }) => kind === "skill" && path ? [{ name, path }] : [])), ...queue && { delivery: "queue-if-active" }, ...next && { targetSelection: { agent: next.maker, options: optionsOf(next, false), ...next.permissions && { permissionMode: next.permissions } } } });
  const { id: group } = room.group, chosen = choosing.get(group);
  choosing.delete(group);
  await chosen;
  return call("room.say", { ...roomIn(room), text: words, to, picked, followUps: queue ? "queue" : "steer", ...pictures.length && { images: pictures } });
}
/** Has a turn that was cut off go on where it stopped, as long as nothing has come after it. */
export async function goOn(sessionId: string, turnItemId: string, say: Say) {
  const { outcome } = await orca<{ outcome: string }>("agentSession.continueInterrupted", { sessionId, turnItemId });
  if (outcome === "superseded" || outcome === "refused") throw new Error(say.box.over);
}
/** Has the conversation put in short what was said, or begin anew without it. While somebody is at work the first waits its turn. */
export const tellTalk = (id: string, command: "clear" | "compact", instructions = "") => act("conversationCommand", id, { command, ...instructions && { instructions }, ...command === "compact" && now().statuses[id]?.status === "working" && { delivery: "queue-if-active" } });
export const optionsOf = ({ model, effort, permissions, pace, plans }: Choice, withPermissions = true, at?: string) => ({ ...model && { model }, ...effort && { effort }, ...paceAs(pace, at), ...plans !== undefined && { interactionMode: plans ? "plan" : "default" }, ...withPermissions && permissions && { permissionMode: permissions } });

/** Where something is to be done, in words that are kept for a time to come: a companion does it in a conversation that is about no project then. A folder is written as every system reads it: a stroke the other way hides the sign after it. */
export const inFolder = (path: string, say: Say) => say.talk.inFolder(path.replaceAll("\\", "/"));

/** Begins it, and says the first words there. With several companions it is a room of theirs, and with one a new conversation with them. */
export async function begin(text: string, files: readonly string[], { people, place: { project, folder } = {}, choice = {}, alone = false }: Start, say: Say, picked: readonly string[] = []): Promise<string> {
  const opened = folder ? await call("project.open", { path: folder }) : undefined, { projects, home } = now(), at = opened ? undefined : projects.find(({ id }) => id === project), workspace = opened?.workspace ?? (at ?? home)!.workspaces.find(({ isMain }) => isMain)!.id;
  if (opened) await readProjects();
  if (!people.length) {
    const id = crypto.randomUUID(), agent = choice.maker ?? usualMaker();
    await act("create", id, { worktree: `id:${workspace}`, agent, options: optionsOf({ ...choice, permissions: choice.permissions ?? now().settings?.permissions }) });
    await speak({ id, seats: [] }, text, files);
    return id;
  }
  // What a project has taught its agents they learn as well, though they work from their own home.
  if (at) await bringSkills(people, at.id).catch(() => {});
  // A companion works from their own home. By this the host tells them where it is to be done, ahead of the words, which stay the person's.
  const about = async (id: string) => { const its = opened?.project ?? at?.id; await call("project.about", { id, ...its !== undefined && { project: its, ...alone && { alone } } }); await readSettings(); };
  if (people.length === 1) {
    const { sessionId } = await orca<{ sessionId: string }>("bots.session.start", { botId: people[0] });
    await about(sessionId);
    await speak({ id: sessionId, seats: [] }, text, files);
    await readCompanions();
    return sessionId;
  }
  const { group } = await orca<{ group: NonNullable<Room["group"]> }>("bots.groups.create", { name: text.trim().split("\n")[0]!.slice(0, 40) || say.talk.room, botIds: people });
  // Orca has the first of them answer alone. Here everybody does, until the person says otherwise.
  await orca("bots.groups.update", { groupId: group.id, revision: group.revision, replyMode: { kind: "all" } satisfies Answering });
  await about(group.id);
  await speak({ id: group.id, group, seats: [] }, text, files, { picked });
  return group.id;
}
async function bringSkills(people: readonly string[], project: string) {
  const without = now().companions.filter(({ id, skills }) => people.includes(id) && !skills.includes(project) && !kept("unlearned")[id]?.includes(project));
  if (!without.length) return;
  const { projects: [scanned] } = await orca<{ projects: { skills: object[] }[] }>("bots.skillProjects.scan", { repoIds: [project] });
  if (scanned?.skills.length) await Promise.all(without.map(({ id, skills }) => orca("bots.update", { botId: id, updates: { skillProjects: [...skills, project] } })));
}
/** The one that was chosen for new work, or the first whose agent can be put to work. */
export const usualMaker = () => kept("start").choice?.maker ?? readyMakers(now())[0]?.agent ?? "claude";
