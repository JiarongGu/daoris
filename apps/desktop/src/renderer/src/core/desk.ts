// Where the person is in the window, where they have been, and what can be done from every place.
import { createContext, use } from "react";
import type { ConversationListItem, ReadingPlace } from "@daoris/ui/conversation";
import { draftText, isBlank, tokensIn, type PromptDraft, type PromptSource, type Recipient } from "@daoris/ui/prompt";
import { structuredAgentSessionSendBody } from "@daoris/refs/orca-tools";
import { imageType } from "@daoris/documents";
import { wantOf } from "./calls.ts";
import { keep, kept, type Marks } from "./kept.ts";
import type { People } from "./people.ts";
import { act, call, now, orca, readCompanions, readGroups, readProjects, readSettings, type Choice, type Room, type Seat, type State, type Waiting } from "./store.ts";
import { withFiles } from "./talk.ts";
import type { Say } from "./words.ts";

export type Stop =
  | { to: "start" | "home" | "inbox" | "times" | "members" }
  | { to: "room"; room: string; /** The line to stand at. */ entry?: string }
  | { to: "settings"; section?: string; /** The one of its kind that is open there, or `new`. */ id?: string; /** The account to stand at. */ account?: string };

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
}
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = () => use(DeskContext)!;

export const baseName = (path: string) => path.replace(/[\\/]+$/, "").split(/[\\/]/).at(-1) || path;
export const roomDraft = (room: string) => `room/${room}`;
export const setDraft = (id: string, draft: PromptDraft) => {
  const { [id]: _, ...rest } = kept("drafts");
  keep("drafts", isBlank(draft) ? rest : { ...rest, [id]: draft });
};
/** Changes that much of what new work is to begin with. The rest stays, as its words do, until it has begun. */
export const startWith = (change: { [Name in keyof Start]?: Start[Name] | undefined }) => keep("start", { ...kept("start"), ...change } as Start);
export const setPlace = (id: string, place: ReadingPlace) => keep("places", { ...kept("places"), [id]: place });
/** What the person has marked a conversation with: pinned, put away, or read up to when. */
export const mark = (ids: readonly string[], what: Marks) => keep("marks", { ...kept("marks"), ...Object.fromEntries(ids.map(id => [id, { ...kept("marks")[id], ...what }])) });

/** What a conversation is called: as the person or Orca named it, or how it began. */
export function titleOf(room: Room | undefined): string {
  const [line] = (room?.name || room?.first || "").trim().split("\n");
  return line!.length > 80 ? `${line!.slice(0, 80)}…` : line!;
}
export const waitsIn = (room: Room, waiting: readonly Waiting[]) => waiting.filter(one => one.room.id === room.id);
/** What was there before this window kept any marks is not new. */
export const isUnread = ({ id, last, seats }: Room, marks: Readonly<Record<string, Marks>>) => !!last?.text && !seats.some(({ since }) => since !== undefined) && last.at > (marks[id]?.read ?? kept("since"));

/** When somebody whose accounts are used up goes on. */
export function heldUntil(waits: NonNullable<Seat["waits"]>, say: Say) {
  const until = goesOnAt(waits), far = until - Date.now() > 86_400_000;
  return say.talk.waits(new Intl.DateTimeFormat(document.documentElement.lang, { hour: "2-digit", minute: "2-digit", ...far && { month: "short", day: "numeric" } }).format(until));
}
export const goesOnAt = ({ switchResetAt = Infinity, continueAt, resetsAt }: NonNullable<Seat["waits"]>) => Math.min(switchResetAt, continueAt ?? resetsAt);

/** How a room stands. Where everybody at work in it waits for an account, `held` says until when. */
function standsAt({ seats, last }: Room, asked: boolean) {
  const working = seats.filter(({ since }) => since !== undefined), held = working.every(({ waits }) => waits) ? working[0]?.waits : undefined;
  return { state: asked ? "needs-you" as const : held ? "waiting" as const : working.length ? "running" as const : last?.failed ? "failed" as const : "idle" as const, held };
}

/** A room as a line of the list. */
export function itemOf(room: Room, { waiting }: Pick<State, "waiting">, marks: Readonly<Record<string, Marks>>, people: People, drafts: Readonly<Record<string, PromptDraft>>, say: Say): ConversationListItem {
  const [asks] = waitsIn(room, waiting), draft = drafts[roomDraft(room.id)], { state, held } = standsAt(room, !!asks || room.seats.some(({ asks }) => asks)), { pinned, archived } = marks[room.id] ?? {};
  return {
    id: room.id, title: titleOf(room), at: room.last?.at, project: room.project, pinned, archived,
    state, now: asks ? wantOf(asks, room.folder, say) : held ? heldUntil(held, say) : room.isBefore ? say.before.listed : undefined, preview: room.isBefore ? say.before.listed : room.last?.text, unread: isUnread(room, marks) ? 1 : 0, draft: !!draft, draftText: draft && draftText(draft), participants: room.seats.map(people.seat),
  };
}

export const rename = async ({ id, group }: Room, name: string) => { await (group ? orca("bots.groups.update", { groupId: id, revision: group.revision, name }) : orca("agentSession.rename", { sessionId: id, title: name })); };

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
/** Those who can be called by name while writing, by their companion's id, and all of them at once by the word Orca knows for it. */
export const callable = (people: readonly { id: string; who: Recipient["who"] }[], say: Say): readonly PromptSource[] => [{ id: CALLED, trigger: "@", title: say.talk.here, items: [...people.map(({ id, who }) => ({ id, label: who.name, icon: "person" as const, ...who.maker && { description: who.maker } })), { id: EVERYONE, label: EVERYONE, icon: "people" as const, description: say.talk.everyone, keywords: say.talk.everyoneToo }] }];
const CALLED = "people", EVERYONE = "everyone";
/** Those who were picked from there, of all these. */
export const pickedIn = (draft: PromptDraft, people: readonly string[]) => [...new Set(tokensIn(draft).flatMap(({ kind, id }) => kind !== CALLED ? [] : id === EVERYONE ? people : id))];

/** Pictures are shown to an agent, and any other file it is told of by where it is. */
const parted = (files: readonly string[]) => ({ pictures: files.filter(path => imageType(path)), rest: files.filter(path => !imageType(path)) });
/** Says something there. `to` are the companions it is for where there are several, `picked` those who were called by name in it, and `queue` has it wait until the turn at hand is over. */
export async function speak(room: Pick<Room, "id" | "group" | "seats">, text: string, files: readonly string[], { to = [], picked = [], queue = false, next }: { to?: readonly string[]; picked?: readonly string[]; queue?: boolean; /** Another maker's agent is to take over with these words. */ next?: Choice | undefined } = {}) {
  const { pictures, rest } = parted(files), words = withFiles(text, rest);
  if (!room.group) return act("send", room.id, { body: structuredAgentSessionSendBody(words, pictures.map(path => ({ path }))), ...queue && { delivery: "queue-if-active" }, ...next && { targetSelection: { agent: next.maker, options: optionsOf(next, false), ...next.permissions && { permissionMode: next.permissions } } } });
  const chosen = choosing.get(room.id);
  choosing.delete(room.id);
  await chosen;
  return call("room.say", { groupId: room.id, text: words, to, picked, followUps: queue ? "queue" : "steer", ...pictures.length && { images: pictures } });
}
export const optionsOf = ({ model, effort, permissions }: Choice, withPermissions = true) => ({ ...model && { model }, ...effort && { effort }, ...withPermissions && permissions && { permissionMode: permissions } });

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
  // A companion works from their own home, so they are told where this is to be done.
  const path = folder ?? at?.folder, about = async (id: string) => { const its = opened?.project ?? at?.id; await call("project.about", { id, ...its !== undefined && { project: its, ...alone && { alone } } }); await readSettings(); }, words = path ? `${say.talk.inFolder(path)}\n\n${text}` : text;
  if (people.length === 1) {
    const { sessionId } = await orca<{ sessionId: string }>("bots.session.start", { botId: people[0] });
    await about(sessionId);
    await speak({ id: sessionId, seats: [] }, words, files);
    await readCompanions();
    return sessionId;
  }
  const { group } = await orca<{ group: NonNullable<Room["group"]> }>("bots.groups.create", { name: text.trim().split("\n")[0]!.slice(0, 40) || say.talk.room, botIds: people });
  // Orca has the first of them answer alone. Here everybody does, until the person says otherwise.
  await orca("bots.groups.update", { groupId: group.id, revision: group.revision, replyMode: { kind: "all" } satisfies Answering });
  await about(group.id);
  await speak({ id: group.id, group, seats: [] }, words, files, { picked });
  return group.id;
}
/** The first maker somebody is signed in with. */
export const usualMaker = () => now().accounts.find(({ accounts }) => accounts.some(({ needsSignIn }) => !needsSignIn))?.agent ?? "claude";
