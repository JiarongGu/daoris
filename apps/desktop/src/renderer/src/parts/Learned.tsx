// What a companion remembers, or what is known in a project: how it came to be put as it is, and what no longer holds. The person can put it right, take it
// back, and add to it, here and from what was said. Of a companion it also says what is on the page they have with them everywhere.
import { useCallback, useEffect, useMemo, useState } from "react";
import { GuidanceComposer, MemoryLibrary, type GuidanceReach, type Memory, type Revision } from "@daoris/ui/context";
import { Dialog } from "@daoris/ui/navigation";
import { usePeople, type People } from "../core/people.ts";
import { call } from "../core/store.ts";
import { useSay, type Say } from "../core/words.ts";
import type { Result } from "../../../bridge.ts";

type Kept = Result<"project.remembers">["memories"][number] & Partial<Result<"companion.remembers">["memories"][number]>;
export type Whose = { is: "companion" | "project"; id: string; name: string };
const PERSON = "the person";
/** Who wrote it down, or whose word it is where that was somebody else's. */
const whoIs = ({ by: name, from }: Kept, people: People, say: Say) => from ? { id: from, name: from, kind: "person" as const } : name === PERSON ? { id: "me", name: people.me.name, kind: "person" as const } : { id: name, name: say.learn.by[name] ?? name, kind: "agent" as const };

const read = async ({ is, id }: Whose): Promise<readonly Kept[]> => (await (is === "companion" ? call("companion.remembers", { companion: id }) : call("project.remembers", { project: id }))).memories;
const end = ({ is, id: whose }: Whose, id: number, reason?: string) => { const why = { id, ...reason && { why: reason } }; return is === "companion" ? call("companion.takeBack", { companion: whose, ...why }) : call("project.takeBack", { project: whose, ...why }); };
/** Why it is put otherwise is told with it from then on, to the person and to whoever remembers it. */
const keep = ({ is, id }: Whose, text: string, was?: Kept, why?: string) => { const said = { text, ...why && { why }, ...was && was.until === undefined && { replaces: was.id } }; return is === "companion" ? call("companion.keep", { companion: id, ...said }) : call("project.keep", { project: id, ...said }); };

/** One with all it was before it was put as it is now. */
function memoryOf(one: Kept, all: readonly Kept[], { is, name }: Whose, people: People, say: Say): Memory {
  const at = (when: Date | string | undefined) => when === undefined ? undefined : new Date(when).getTime(), by = whoIs(one, people, say);
  const revisions = (one: Kept): Revision[] => { const before = all.filter(({ replacedBy }) => replacedBy === one.id); return [{ id: String(one.id), text: one.text, action: before.length ? "corrected" : "created", at: at(one.since) ?? 0, by: whoIs(one, people, say), reason: before.find(({ why }) => why)?.why }, ...before.flatMap(revisions)]; };
  return {
    id: String(one.id), text: one.text, kind: "lesson", scope: { kind: is === "companion" ? "everywhere" : "project", label: name }, by, updatedAt: at(one.until ?? one.since), pinned: is === "companion" ? one.isOnPage : one.always, revisions: revisions(one), reason: one.why && (say.learn.by[one.why] ?? one.why), trust: one.by === PERSON ? "stated" : "observed",
    status: one.until === undefined ? "active" : one.replacedBy === undefined ? "withdrawn" : "superseded",
  };
}

export function Learned({ whose: { is, id, name } }: { whose: Whose }) {
  const say = useSay(), people = usePeople(), whose = useMemo((): Whose => ({ is, id, name }), [is, id, name]), [memories, tell] = useState<readonly Kept[]>(), [adding, add] = useState(false);
  const again = useCallback(() => read(whose).then(tell), [whose]);
  useEffect(() => { void again(); }, [again]);
  const cards = useMemo(() => memories?.map(one => memoryOf(one, memories, whose, people, say)) ?? [], [memories, whose, people, say]), find = ({ id }: { id: string }) => memories!.find(one => String(one.id) === id)!;
  return <>
    <MemoryLibrary memories={cards} loading={!memories} onAdd={() => add(true)} onCorrect={async (memory, { text, reason }) => { await keep(whose, text, find(memory), reason); await again(); }}
      onWithdraw={async (list, why) => { for (const memory of list) await end(whose, find(memory).id, why); await again(); }} onRestore={async (memory, revision) => { await keep(whose, revision?.text ?? find(memory).text); await again(); }} />
    <Teach lesson={adding ? { whose: [whose] } : undefined} onClose={() => add(false)} onKept={again} />
  </>;
}

/** Whose it is to be, and what it came of. */
export interface Lesson { whose: readonly Whose[]; quote?: string | undefined }

/** Has somebody keep something in the person's own words. */
export function Teach({ lesson, onClose, onKept }: { lesson: Lesson | undefined; onClose: () => void; onKept?: () => unknown }) {
  const say = useSay().learn, reaches = useMemo(() => lesson?.whose.map(({ is, id, name }): GuidanceReach => ({ id, label: name, description: is === "companion" ? say.own : say.shared, icon: is === "companion" ? "heart" : "folder", action: say.keep })) ?? [], [lesson, say]);
  return <Dialog open={!!lesson} title={say.title} description={lesson?.quote ? say.about(lesson.quote.length > 120 ? `${lesson.quote.slice(0, 120)}…` : lesson.quote) : undefined} onOpenChange={onClose}>
    {lesson && <GuidanceComposer reaches={reaches} onCancel={onClose} onSubmit={async ({ text, reach, reason }) => {
      await keep(lesson.whose.find(({ id }) => id === reach)!, text, undefined, reason);
      await onKept?.();
      onClose();
    }} />}
  </Dialog>;
}
