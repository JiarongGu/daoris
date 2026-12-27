// What a companion remembers: how it came to be put as it is, what no longer holds, and what is on the page they have with them everywhere. The person
// can put it right, take it back, and add to it, here and from what was said.
import { useCallback, useEffect, useMemo, useState } from "react";
import { GuidanceComposer, MemoryLibrary, type GuidanceReach, type Memory, type Revision } from "@daoris/ui/context";
import { Dialog } from "@daoris/ui/navigation";
import { usePeople, type People } from "../core/people.ts";
import { call, orca, type Companion } from "../core/store.ts";
import { useSay, type Say } from "../core/words.ts";
import type { Result } from "../../../bridge.ts";

type Kept = Result<"companion.remembers">["memories"][number];
type Whose = Pick<Companion, "id" | "name">;
const PERSON = "the person";
const whoIs = (name: string, people: People, say: Say) => name === PERSON ? { id: "me", name: people.me.name, kind: "person" as const } : { id: name, name: say.learn.by[name] ?? name, kind: "agent" as const };

/** One with all it was before it was put as it is now. */
function memoryOf(one: Kept, all: readonly Kept[], { name }: Whose, people: People, say: Say): Memory {
  const at = (when: Date | string | undefined) => when === undefined ? undefined : new Date(when).getTime(), by = whoIs(one.by, people, say);
  const revisions = (one: Kept): Revision[] => { const before = all.filter(({ replacedBy }) => replacedBy === one.id); return [{ id: String(one.id), text: one.text, action: before.length ? "corrected" : "created", at: at(one.since) ?? 0, by: whoIs(one.by, people, say) }, ...before.flatMap(revisions)]; };
  return {
    id: String(one.id), text: one.text, kind: "lesson", scope: { kind: "everywhere", label: name }, by, updatedAt: at(one.until ?? one.since), pinned: one.isOnPage, revisions: revisions(one), reason: one.why && (say.learn.by[one.why] ?? one.why), trust: one.by === PERSON ? "stated" : "observed",
    status: one.until === undefined ? "active" : one.replacedBy === undefined ? "withdrawn" : "superseded",
  };
}

export function Learned({ whose }: { whose: Whose }) {
  const say = useSay(), people = usePeople(), { id: companion } = whose, [memories, tell] = useState<readonly Kept[]>(), [adding, add] = useState(false);
  const read = useCallback(() => call("companion.remembers", { companion }).then(({ memories }) => tell(memories)), [companion]);
  useEffect(() => { void read(); }, [read]);
  const cards = useMemo(() => memories?.map(one => memoryOf(one, memories, whose, people, say)) ?? [], [memories, whose, people, say]), find = ({ id }: { id: string }) => memories!.find(one => String(one.id) === id)!;
  /** What is on the page is put right there. What is not is said anew, and the one before it goes. */
  const keep = async (text: string, was?: Kept) => {
    await orca("bots.memory.edit", { botId: companion, text, ...was?.isOnPage && { fact: was.text } });
    if (was && !was.isOnPage && was.until === undefined) await call("companion.takeBack", { companion, id: was.id });
    await read();
  };
  return <>
    <MemoryLibrary memories={cards} loading={!memories} onAdd={() => add(true)} onCorrect={(memory, { text }) => keep(text, find(memory))}
      onWithdraw={async list => { for (const memory of list) await call("companion.takeBack", { companion, id: find(memory).id }); await read(); }} onRestore={(memory, revision) => keep(revision?.text ?? find(memory).text)} />
    <Teach lesson={adding ? { whose: [whose] } : undefined} onClose={() => add(false)} onKept={read} />
  </>;
}

/** Whose it is to be, and what it came of. */
export interface Lesson { whose: readonly Whose[]; quote?: string | undefined }

/** Has somebody keep something in the person's own words. */
export function Teach({ lesson, onClose, onKept }: { lesson: Lesson | undefined; onClose: () => void; onKept?: () => unknown }) {
  const say = useSay().learn, reaches = useMemo(() => lesson?.whose.map(({ id, name }): GuidanceReach => ({ id, label: name, description: say.own, icon: "heart", action: say.keep })) ?? [], [lesson, say]);
  return <Dialog open={!!lesson} title={say.title} description={lesson?.quote ? say.about(lesson.quote.length > 120 ? `${lesson.quote.slice(0, 120)}…` : lesson.quote) : undefined} onOpenChange={onClose}>
    {lesson && <GuidanceComposer reaches={reaches} onCancel={onClose} onSubmit={async ({ text, reach }) => {
      await orca("bots.memory.edit", { botId: reach, text });
      await onKept?.();
      onClose();
    }} />}
  </Dialog>;
}
