// What this window keeps for itself on this computer: how it was left, never what was said in it.
import { useCallback, useSyncExternalStore } from "react";
import type { ConversationListView, ReadingPlace } from "@daoris/ui/conversation";
import type { SplitLayout } from "@daoris/ui/navigation";
import type { PromptDraft, PromptQuote, QuestionAnswer } from "@daoris/ui/prompt";
import type { Start } from "./desk.ts";
import type { KeptFile } from "./files.ts";
import type { Choice } from "./store.ts";

/** Something said of lines of a file, with those lines as they were then. */
export interface Remark { id: string; file: string; anchor: { side: "old" | "new"; line: number; startLine?: number }; lines: string; body: string; at: number }
/** What the person has marked a conversation with. `read` is up to when they have seen it. */
export interface Marks { pinned?: boolean | undefined; archived?: boolean | undefined; read?: number | undefined; /** Nothing that comes there is told of while the window is not in front. */ quiet?: boolean | undefined }

/** What one field was as the person began to change it, and what they made of it. */
export interface Change { from: unknown; to: unknown }

export interface Kept {
  language: "system" | "zh-CN" | "en";
  marks: Readonly<Record<string, Marks>>;
  /** Since when it has kept them. */
  since: number;
  /** What was chosen for the next words of a conversation, where another maker's agent is to take over with them. */
  next: Readonly<Record<string, Choice>>;
  /** What the person is told of while the window is not in front: that something waits for them, and that something is done. */
  tells: { needs: boolean; done: boolean };
  /** The computer stays awake while somebody is at work, and the window goes on beside the clock once it is closed. */
  awake: boolean;
  stays: boolean;
  /** The person has read that what is written here does not go to where the conversation was begun. */
  staysHere: boolean;
  /** The limit that is close to used up and that the person has put away the notice of, until it has begun anew. */
  near: string;
  drafts: Readonly<Record<string, PromptDraft>>;
  /** What the person has seen or done with of what came from before Orca kept the rooms: the notice of it, and words that nobody had heard yet. */
  before: { seen?: true | undefined; done: readonly string[] };
  /** What the new work is to begin with whose words are among them. */
  start: Start;
  /** What was quoted into them out of the conversation. */
  quotes: Readonly<Record<string, readonly PromptQuote[]>>;
  /** What the person said of lines of a change and has not told anybody yet, by the folder it is in. */
  remarks: Readonly<Record<string, readonly Remark[]>>;
  /** What sends the words. The other way of pressing Enter begins a line. */
  sendKey: "enter" | "mod+enter";
  /** What the person has written somewhere and not handed in, by where that is, with how it was there before. */
  unsaid: Readonly<Record<string, { from: string; value: unknown }>>;
  /** What they have changed of something that is set up and not saved, field by field: see useChanges. */
  changed: Readonly<Record<string, Readonly<Record<string, Change>>>>;
  /** The words a conversation was to go back to before, until it is known whether it did: then they are in its box. */
  goingBack: Readonly<Record<string, { item: string; text: string; files: readonly string[] }>>;
  /** The projects whose skills the person has taken from a companion, who does not learn them again by working there. */
  unlearned: Readonly<Record<string, readonly string[]>>;
  /** Answers that were begun, by the id of what they answer. */
  replies: Readonly<Record<string, QuestionAnswer>>;
  /** What is to go with them. */
  files: Readonly<Record<string, readonly KeptFile[]>>;
  places: Readonly<Record<string, ReadingPlace>>;
  /** The list of conversations: how it is put together, and which of its headings are folded. */
  list: ConversationListView;
  folded: Readonly<Record<string, boolean>>;
  /** Which side the person keeps open, and which groups of the overview are folded. */
  sidebar: boolean;
  beside: boolean;
  rail: Readonly<Record<string, boolean>>;
  layout: SplitLayout | null;
}

const first: Kept = {
  language: "system", marks: {}, since: Date.now(), next: {}, tells: { needs: true, done: true }, awake: true, stays: false, staysHere: false, near: "", drafts: {}, before: { done: [] }, start: { people: [] }, quotes: {}, remarks: {}, sendKey: "enter", unsaid: {}, changed: {}, goingBack: {}, unlearned: {}, replies: {}, files: {}, places: {}, list: { groupBy: "time", sort: "recent", show: "all", projects: [] }, folded: {}, sidebar: true, beside: false, rail: {}, layout: null,
};
const held = new Map<keyof Kept, unknown>(), readers = new Set<() => void>();

export function kept<Name extends keyof Kept>(name: Name): Kept[Name] {
  if (!held.has(name)) {
    let value: unknown;
    try { value = JSON.parse(localStorage.getItem(`daoris.${name}`) ?? "null"); } catch { /* unreadable, it is as if it had never been kept */ }
    held.set(name, value ?? first[name]);
  }
  return held.get(name) as Kept[Name];
}

export function keep<Name extends keyof Kept>(name: Name, value: Kept[Name]) {
  held.set(name, value);
  localStorage.setItem(`daoris.${name}`, JSON.stringify(value));
  for (const read of readers) read();
}

/** What is written in the box of a conversation, or put with it, is kept under this. */
export const roomDraft = (room: string) => `room/${room}`;
export const isWriting = (room: string) => !!kept("drafts")[roomDraft(room)] || !!kept("files")[roomDraft(room)]?.length || !!kept("goingBack")[room];

// Everything that was there before this is not new to the person.
if (localStorage.getItem("daoris.since") === null) keep("since", first.since);
// Before Orca kept the rooms, whom new work was with was by numbers that nothing has any more. Its words stay, and so do those of every room: see before.ts.
if (kept("start").people.some(one => typeof one !== "string")) keep("start", first.start);

export function useKept<Name extends keyof Kept>(name: Name): [Kept[Name], (value: Kept[Name]) => void] {
  const value = useSyncExternalStore(read => { readers.add(read); return () => { readers.delete(read); }; }, () => kept(name));
  return [value, useCallback(next => keep(name, next), [name])];
}
const same = (one: unknown, other: unknown) => JSON.stringify(one ?? null) === JSON.stringify(other ?? null), bare = (one: unknown) => typeof one === "string" ? one.trim() : one;
const putChanged = (id: string, all: Readonly<Record<string, Change>>) => { const { [id]: _, ...rest } = kept("changed"); keep("changed", Object.keys(all).length ? { ...rest, [id]: all } : rest); };
/** What the person has changed of something that is set up, as it is `now`. Only that is theirs to save, and all else is shown as it is, whoever changed it. `others`
 *  are the fields that somebody else has changed as well since the person began. It is there again however they left it. */
export function changesOf<What extends object>(id: string, now: What) {
  const all = kept("changed")[id] ?? {}, is = now as Record<string, unknown>, mine = Object.keys(all).filter(key => !same(all[key]!.to, is[key]));
  return { draft: { ...now, ...Object.fromEntries(mine.map(key => [key, all[key]!.to ?? undefined])) } as What, mine: mine as (keyof What)[], others: mine.filter(key => !same(bare(all[key]!.from), bare(is[key]))) as (keyof What)[] };
}
export const changeOf = {
  set<What extends object>(id: string, now: What, next: Partial<What>) { const all = { ...kept("changed")[id] }, is = now as Record<string, unknown>; for (const [key, to] of Object.entries(next)) if (same(to, is[key])) delete all[key]; else all[key] = { from: all[key] ? all[key].from : is[key] ?? null, to: to ?? null }; putChanged(id, all); },
  /** These were saved. What was written on in one of them meanwhile is still to be saved. */
  saved(id: string, sent: object) { const all = { ...kept("changed")[id] }; for (const [key, to] of Object.entries(sent)) if (all[key]) { if (same(all[key].to, to)) delete all[key]; else all[key] = { ...all[key], from: to ?? null }; } putChanged(id, all); },
  /** The person has seen what they are now, and keeps their own. */
  mine<What extends object>(id: string, now: What) { putChanged(id, Object.fromEntries(Object.entries(kept("changed")[id] ?? {}).map(([key, one]) => [key, { ...one, from: (now as Record<string, unknown>)[key] ?? null }]))); },
  drop: (id: string) => putChanged(id, {}),
};
export function useChanges<What extends object>(id: string, now: What) { useKept("changed"); return changesOf(id, now); }

/** Something that is being written, there again however the person left it. Nothing is kept of it once it is as it was at `first`, or given up with
 *  `undefined`. Where that is not what it was any more, what was written was about something else and is not brought back. */
export function useUnsaid<What>(id: string, first: What): [What, (value: What | undefined) => void] {
  useKept("unsaid");
  const from = JSON.stringify(first);
  return [unsaidAt(id, first), useCallback(value => leaveUnsaid(id, from, value), [id, from])];
}
export function unsaidAt<What>(id: string, first: What): What {
  const one = kept("unsaid")[id];
  return one?.from === JSON.stringify(first) ? one.value as What : first;
}
export function leaveUnsaid(id: string, from: string, value: unknown) {
  const { [id]: was, ...rest } = kept("unsaid"), isSame = value === undefined || JSON.stringify(value) === from;
  if (was || !isSame) keep("unsaid", isSame ? rest : { ...rest, [id]: { from, value } });
}
