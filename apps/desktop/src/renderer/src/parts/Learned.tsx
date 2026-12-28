// What a companion remembers, or what is known in a project: how it came to be put as it is, and what no longer holds. The person can put it right, take it
// back, and add to it, here and from what was said. Of a companion it also says what is on the page they have with them everywhere, what is not settled yet and
// what they went through, and goes back to the very words it came of.
import { useCallback, useEffect, useMemo, useState } from "react";
import { GuidanceComposer, MemoryLibrary, type GuidanceReach, type Memory, type MemoryKind, type Origin, type Revision } from "@daoris/ui/context";
import { Text } from "@daoris/ui/foundation";
import { Dialog } from "@daoris/ui/navigation";
import { placeOf, useDesk } from "../core/desk.ts";
import { usePeople, type People } from "../core/people.ts";
import { call, useStore } from "../core/store.ts";
import { useSay, type Say } from "../core/words.ts";
import type { Result } from "../../../bridge.ts";

type Kept = Result<"project.remembers">["memories"][number] & Partial<Result<"companion.remembers">["memories"][number]>;
export type Whose = { is: "companion" | "project"; id: string; name: string };
const PERSON = "the person";
export const kindOf: Record<Kept["is"], MemoryKind> = { fact: "note", dream: "dream", matter: "matter", lived: "lived" };
/** Who wrote it down, or whose word it is where that was somebody else's. */
const whoIs = ({ by: name, from }: Pick<Kept, "by" | "from">, people: People, say: Say) => from ? { id: from, name: from, kind: "person" as const } : name === PERSON ? { id: "me", name: people.me.name, kind: "person" as const } : { id: name, name: say.learn.by[name] ?? name, kind: "agent" as const };

const read = async ({ is, id }: Whose): Promise<readonly Kept[]> => (await (is === "companion" ? call("companion.remembers", { companion: id }) : call("project.remembers", { project: id }))).memories;
const end = ({ is, id: whose }: Whose, id: Kept["id"], reason?: string) => { const why = reason && { why: reason }; return is === "companion" ? call("companion.takeBack", { companion: whose, id, ...why }) : call("project.takeBack", { project: whose, id: Number(id), ...why }); };
/** Why it is put otherwise is told with it from then on, to the person and to whoever remembers it. */
const keep = ({ is, id }: Whose, text: string, was?: Kept, why?: string) => { const said = { text, ...why && { why } }, replaces = was?.until === undefined ? was?.id : undefined; return is === "companion" ? call("companion.keep", { companion: id, ...said, ...replaces !== undefined && { replaces } }) : call("project.keep", { project: id, ...said, ...replaces !== undefined && { replaces: Number(replaces) } }); };

const trails = new WeakMap<Kept, () => Promise<readonly Origin[]>>();
/** The words that one came of, each with the conversation it stands in. It is asked for once somebody looks. */
function trailOf(one: Kept, companion: string, people: People, say: Say): () => Promise<readonly Origin[]> {
  const known = trails.get(one) ?? (async () => (await call("companion.lines", { companion, ids: one.of })).map(({ id, isSaid, text, by, at, talk, line, title }): Origin => {
    const place = talk === undefined ? undefined : placeOf(talk, line);
    return { id: String(id), kind: isSaid ? "conversation" : "memory", title: title || (isSaid ? say.learn.said : say.learn.noted), quote: text, by: whoIs({ by }, people, say), at, ...talk === undefined ? { still: true } : !place && { missing: true } };
  }));
  trails.set(one, known);
  return known;
}

/** One with all it was before it was put as it is now. */
function memoryOf(one: Kept, all: readonly Kept[], { is, id, name }: Whose, people: People, say: Say): Memory {
  const at = (when: Date | string | undefined) => when === undefined ? undefined : new Date(when).getTime(), by = whoIs(one, people, say), why = one.why && (say.learn.by[one.why] ?? one.why);
  const revisions = (one: Kept): Revision[] => { const before = all.filter(({ replacedBy }) => replacedBy === one.id); return [{ id: String(one.id), text: one.text, action: before.length ? "corrected" : "created", at: at(one.since) ?? 0, by: whoIs(one, people, say), reason: before.find(({ why }) => why)?.why }, ...before.flatMap(revisions)]; };
  return {
    id: String(one.id), text: one.isBare ? say.learn.worked(one.about?.project ?? "") : one.text, kind: kindOf[one.is], scope: one.about?.project ? { kind: "project", label: one.about.project } : { kind: is === "companion" ? "everywhere" : "project", label: name }, by, /* A person there is whoever looks at it. */ origin: { id: "by", kind: one.from ? "conversation" : by.kind, title: by.name, still: true }, ...is === "companion" && one.of.length > 0 && { trail: trailOf(one, id, people, say) },
    updatedAt: one.until === undefined && one.is === "lived" ? /* Of that only the day is known. */ one.date : at(one.until ?? one.since), dueAt: at(one.opens), raisedAt: at(one.raised), pinned: is === "companion" ? one.isOnPage : one.always, revisions: revisions(one), reason: one.isGuess && one.until === undefined ? say.learn.guess(why) : why, trust: one.by === PERSON ? "stated" : one.is === "dream" ? "inferred" : undefined,
    status: one.until === undefined ? one.isGuess ? "questioned" : "active" : one.replacedBy === undefined ? "withdrawn" : "superseded",
  };
}

/** With `isShut` nothing new is to be kept there. What there is can still be taken back. */
export function Learned({ whose: { is, id, name }, isShut = false }: { whose: Whose; isShut?: boolean }) {
  const say = useSay(), people = usePeople(), { go } = useDesk(), whose = useMemo((): Whose => ({ is, id, name }), [is, id, name]), [memories, tell] = useState<readonly Kept[]>(), [adding, add] = useState(false), companions = useStore(state => state.companions);
  const again = useCallback(() => read(whose).then(tell), [whose]);
  // Something new of a companion can be that a night is over.
  useEffect(() => { void again(); }, [again, companions]);
  const cards = useMemo(() => memories?.map(one => memoryOf(one, memories, whose, people, say)) ?? [], [memories, whose, people, say]), find = ({ id }: { id: string }) => memories!.find(one => String(one.id) === id)!;
  /** What an earlier wording says takes the place of the one there is now. What was only taken back is there again as it was. */
  const restore = (one: Kept, revision?: Revision) => is === "companion" && !revision && one.until !== undefined ? call("companion.restore", { companion: id, id: one.id }) : keep(whose, revision?.text ?? one.text, one);
  const open = async ({ id: line }: Origin, memory: Memory) => { const from = (await call("companion.lines", { companion: id, ids: find(memory).of })).find(({ id }) => String(id) === line), place = from?.talk === undefined ? undefined : placeOf(from.talk, from.line); if (place) go(place); };
  return <>
    <MemoryLibrary heading={false} memories={cards} loading={!memories} defaultGroup={is === "companion" ? "kind" : "scope"} {...!isShut && { onAdd: () => add(true), onCorrect: async (memory: Memory, { text, reason }: { text: string; reason: string }) => { await keep(whose, text, find(memory), reason); await again(); } }}
      onWithdraw={async (list, why) => { for (const memory of list) await end(whose, find(memory).id, why); await again(); }} onRestore={async (memory, revision) => { await restore(find(memory), revision); await again(); }}
      {...is === "companion" && { onConfirm: async (memory: Memory) => { await call("companion.confirm", { companion: id, id: find(memory).id }); await again(); }, onOpenOrigin: (origin: Origin, memory: Memory) => void open(origin, memory) }}
      renderDetails={memory => <About of={find(memory)} />} />
    <Teach lesson={adding ? { whose: [whose] } : undefined} onClose={() => add(false)} onKept={again} />
  </>;
}

/** Of a piece of work: how it came out, who did it for them, and what was wanted. */
function About({ of: { about: { outcome, with: whom, wanted } = {} } }: { of: Kept }) {
  const say = useSay().learn, told = [outcome && (say.came[outcome] ?? outcome), whom && say.doneBy(whom), wanted && say.wanted(wanted)].filter(Boolean);
  return told.length > 0 && <Text as="p" size="sm" tone="subtle">{told.join(" · ")}</Text>;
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
