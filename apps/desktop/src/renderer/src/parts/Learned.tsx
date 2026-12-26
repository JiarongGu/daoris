// What somebody, or everybody in a project, has learned: from whose words, how it came to be put as it is, and what no longer holds.
// The person can put it right, take it back, and add to it, here and from what was said.
import { useCallback, useEffect, useMemo, useState } from "react";
import { GuidanceComposer, MemoryLibrary, type GuidanceReach, type Memory, type Revision } from "@daoris/ui/context";
import { Dialog } from "@daoris/ui/navigation";
import { titleOf, useDesk } from "../core/desk.ts";
import { usePeople, type People } from "../core/people.ts";
import { call, useStore, type Room } from "../core/store.ts";
import { lineId } from "../core/talk.ts";
import { useSay, type Say } from "../core/words.ts";
import type { Result } from "../../../bridge.ts";

export type Owner = { companion: number } | { project: number };
export type Kept = Result<"memory.history">["memories"][number];
const PERSON = "the person";

function whoIs(name: string, people: People, say: Say) { return name === PERSON ? { id: "me", name: people.me.name, kind: "person" as const } : { id: name, name: name || say.learn.somebody, kind: "agent" as const }; }

/** One with all it was before it was put as it is now. */
function memoryOf(one: Kept, all: readonly Kept[], scope: Memory["scope"], rooms: readonly Room[], people: People, say: Say): Memory {
  const { from } = one, by = whoIs(one.by, people, say), room = rooms.find(({ id }) => id === from?.room), at = one.since;
  const revisions = (one: Kept): Revision[] => { const before = all.filter(({ replacedBy }) => replacedBy === one.id); return [{ id: String(one.id), text: one.text ?? "", action: before.length ? "corrected" : "created", at: one.since ?? 0, by: whoIs(one.by, people, say), reason: one.why }, ...before.flatMap(revisions)]; };
  return {
    id: String(one.id), text: one.text ?? "", kind: "lesson", scope, by, updatedAt: one.until ?? at, pinned: one.always, revisions: revisions(one), reason: one.whyEnded ?? one.why, trust: one.heardFrom === PERSON ? "stated" : "observed",
    status: one.until === undefined ? "active" : one.replacedBy === undefined ? "withdrawn" : "superseded",
    origin: from ? { id: one.message, kind: "conversation", title: titleOf(room) || say.find.talks, quote: from.text, at, by: whoIs(one.heardFrom, people, say) } : { id: "settings", kind: "person", title: say.learn.byHand, at },
  };
}

export function useKeptOf(owner: Owner): { memories: readonly Kept[] | undefined; read: () => Promise<void> } {
  const [memories, tell] = useState<readonly Kept[]>(), key = JSON.stringify(owner), read = useCallback(() => call("memory.history", JSON.parse(key) as Owner).then(({ memories }) => tell(memories)), [key]);
  useEffect(() => { void read(); }, [read]);
  return { memories, read };
}

export function Learned({ owner, name }: { owner: Owner; name: string }) {
  const say = useSay(), people = usePeople(), { go } = useDesk(), rooms = useStore(state => state.rooms), person = useStore(state => state.cast?.person), { memories, read } = useKeptOf(owner), [adding, add] = useState(false);
  const isOwn = "companion" in owner, scope = useMemo((): Memory["scope"] => ({ kind: isOwn ? "everywhere" : "project", label: name }), [isOwn, name]);
  const cards = useMemo(() => memories?.map(one => memoryOf(one, memories, scope, rooms, people, say)) ?? [], [memories, scope, rooms, people, say]);
  const find = ({ id }: { id: string }) => memories!.find(one => String(one.id) === id)!;
  const keep = async (one: Kept, text: string, replaces: number[], why?: string) => { await call("memory.keep", { ...owner, text, always: one.always, replaces, ...one.from && { message: Number(one.message) }, ...why && { why } }); await read(); };
  /** What stands in its place now, where something does. */
  const heir = (one: Kept): Kept | undefined => { const next = memories!.find(({ id }) => id === one.replacedBy); return next && (next.until === undefined ? next : heir(next)); };
  return <>
    <MemoryLibrary memories={cards} loading={!memories} onAdd={() => add(true)}
      onCorrect={(memory, { text, reason }) => { const one = find(memory); return keep(one, text, [one.id], reason); }}
      onWithdraw={async (list, why) => { for (const memory of list) await call("memory.end", { ...owner, id: find(memory).id, ...why && { why } }); await read(); }}
      onRestore={(memory, revision) => { const one = find(memory), now = one.until === undefined ? one : heir(one); return keep(one, revision?.text ?? one.text ?? "", now ? [now.id] : []); }}
      onOpenOrigin={({ kind }, memory) => { const { from, message } = find(memory); if (kind === "conversation" && from) go({ to: "room", room: from.room!, entry: from.by === person ? lineId(Number(message)) : `turn-${message}` }); }} />
    <Teach lesson={adding ? { reaches: [{ owner, name }] } : undefined} onClose={() => add(false)} onKept={read} />
  </>;
}

/** Whose it is to be, and where one of them keeps nothing here, why. */
export interface Lesson { reaches: readonly { owner: Owner; name: string; blocked?: string | undefined }[]; /** What it came of. */ message?: number | undefined; quote?: string | undefined }

/** Has somebody keep something in the person's own words. */
export function Teach({ lesson, onClose, onKept }: { lesson: Lesson | undefined; onClose: () => void; onKept?: () => unknown }) {
  const say = useSay().learn, reaches = useMemo(() => lesson?.reaches.map(({ owner, name, blocked }): GuidanceReach => ({ id: JSON.stringify(owner), label: name, description: "companion" in owner ? say.own : say.shared, icon: "companion" in owner ? "heart" : "folder", action: say.keep, ...blocked && { blocked } })) ?? [], [lesson, say]);
  return <Dialog open={!!lesson} title={say.title} description={lesson?.quote ? say.about(lesson.quote.length > 120 ? `${lesson.quote.slice(0, 120)}…` : lesson.quote) : undefined} onOpenChange={onClose}>
    {lesson && <GuidanceComposer reaches={reaches} onCancel={onClose} onSubmit={async ({ text, reach, reason }) => {
      await call("memory.keep", { ...JSON.parse(reach) as Owner, text, ...lesson.message !== undefined && { message: lesson.message }, ...reason && { why: reason } });
      await onKept?.();
      onClose();
    }} />}
  </Dialog>;
}
