// Somebody as one of their own: the face they have everywhere, a name for one who has only worked in a role, and what they have at hand.
import { useEffect, useMemo, useState } from "react";
import { base64 } from "@daoris/documents";
import { ContextInventory, type ContextEntry } from "@daoris/ui/context";
import { ParticipantMark, type Participant } from "@daoris/ui/conversation";
import { Field, FileButton, TextArea, TextField } from "@daoris/ui/forms";
import { Avatar, Button, Row, Stack, type AvatarSize } from "@daoris/ui/foundation";
import { Cropper } from "@daoris/ui/media";
import { Dialog } from "@daoris/ui/navigation";
import { tokensIn } from "../../../../../host/src/tokens.ts";
import { useDesk } from "../core/desk.ts";
import { usePicture } from "../core/files.ts";
import { runsOf } from "../core/running.ts";
import { call, readCast, useStore, type Seat } from "../core/store.ts";
import { lineId } from "../core/talk.ts";
import { useSay } from "../core/words.ts";
import { useKeptOf, type Kept, type Owner } from "./Learned.tsx";
import type { Result } from "../../../bridge.ts";

export function Face({ who, size }: { who: Participant; size: AvatarSize }) {
  return <Avatar name={who.name} src={usePicture(who.face!)} size={size} kind="agent" decorative />;
}

/** Large enough for the largest it is drawn, and no more. */
const drawn = { type: "image/png", longest: 256 } as const, square = [{ id: "1:1", label: "1:1", value: 1 }];

export function FacePicker({ who, face, onChange }: { who: Participant; face: string | undefined; onChange: (face: string | undefined) => void }) {
  const say = useSay().cast, [picked, pick] = useState<string>();
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked); }, [picked]);
  const { face: _, ...plain } = who;
  return <Row>
    <ParticipantMark who={face ? { ...plain, face } : plain} size="xl" />
    <FileButton size="sm" icon="image" accept="image/png,image/jpeg,image/webp" multiple={false} onFiles={([file]) => { if (file) pick(URL.createObjectURL(file)); }}>{say.facePick}</FileButton>
    {face && <Button size="sm" variant="ghost" onClick={() => onChange(undefined)}>{say.faceDrop}</Button>}
    <Dialog open={!!picked} title={say.face} onOpenChange={() => pick(undefined)}>
      {picked && <Cropper src={picked} alt={who.name} ratios={square} adjust={false} output={drawn} onCancel={() => pick(undefined)} onApply={async image => {
        onChange((await call("file.keep", { name: "face.png", base64: base64(new Uint8Array(await image.arrayBuffer())) })).path);
        pick(undefined);
      }} />}
    </Dialog>
  </Row>;
}

/** Whoever works in a role alone gets a name, and is that companion from here on. */
export function Naming({ seat, onClose }: { seat: Seat | undefined; onClose: () => void }) {
  const all = useSay(), say = all.become, [name, call_] = useState(""), [nature, shape] = useState(""), [busy, work] = useState(false), [error, fail] = useState<string>();
  useEffect(() => { call_(""); shape(""); fail(undefined); }, [seat]);
  const save = async () => {
    if (!name.trim()) return;
    work(true);
    try { await call("companion.become", { seat: seat!.id, name: name.trim(), nature: nature.trim() }); await readCast(); onClose(); } catch (why) { fail((why as Error).message); } finally { work(false); }
  };
  return <Dialog open={!!seat} title={say.title} description={say.note} onOpenChange={onClose} busy={busy} error={error} onSubmit={() => void save()} footer={<Button type="submit" variant="solid" busy={busy} disabled={!name.trim()}>{say.go}</Button>}>
    <Stack gap={4}>
      <Field label={all.cast.name}><TextField autoFocus value={name} onChange={call_} /></Field>
      <Field label={all.cast.nature} description={all.cast.natureHelp}><TextArea value={nature} onChange={shape} /></Field>
    </Stack>
  </Dialog>;
}

const entryOf = (one: Kept, part: string, why: string): ContextEntry => ({ id: `${part}/${one.id}`, part, title: one.text ?? "", tokens: tokensIn(one.text ?? ""), why, at: one.since, origin: one.from ? { id: `${one.from.room}/${one.message}`, kind: "conversation", title: one.from.text } : undefined });

/** All that somebody goes by here, and where each of it can be changed. */
export function AtHand({ seat, project, onClose }: { seat: Seat | undefined; project: number | undefined; onClose: () => void }) {
  const say = useSay().hands;
  return <Dialog open={!!seat} width="lg" title={seat && say.title(seat.name)} onOpenChange={onClose}>{seat && <Hands seat={seat} project={project} onLeave={onClose} />}</Dialog>;
}

const nobodys: Owner = { companion: 0 };
function Hands({ seat, project: at, onLeave }: { seat: Seat; project: number | undefined; onLeave: () => void }) {
  const all = useSay(), say = all.hands, { go } = useDesk(), cast = useStore(state => state.everybody)!, [along, tell] = useState<Result<"room.handing">>();
  const role = cast.roles.find(({ id }) => id === seat.role)!, project = cast.projects.find(({ id }) => id === at), companion = cast.companions.find(({ id }) => id === seat.companion), { maker } = runsOf(role, seat.choice);
  const own = useKeptOf(companion ? { companion: companion.id } : nobodys).memories, shared = useKeptOf(project ? { project: project.id } : nobodys).memories, person = cast.person;
  useEffect(() => { void call("room.handing", { seat: seat.id, maker }).then(tell, () => {}); }, [seat.id, maker]);
  const entries = useMemo((): ContextEntry[] => {
    const holds = (all: readonly Kept[] | undefined) => all?.filter(({ until }) => until === undefined) ?? [], told = shared && project && (project.memory ?? "daoris") === "daoris" ? holds(shared) : [];
    const setting = (part: string, section: string, id: number, title: string, text: string | undefined): ContextEntry[] => text?.trim() ? [{ id: part, part, title, text, tokens: tokensIn(text), why: say.setting, origin: { id: `${section}/${id}`, kind: "setting", title } }] : [];
    return [
      ...setting("role", "roles", role.id, role.name, role.work), ...project ? setting("project", "projects", project.id, project.name, project.rules) : [], ...companion ? setting("self", "companions", companion.id, companion.name, companion.nature) : [],
      ...companion ? holds(own).map(one => entryOf(one, "own", say.own)) : [], ...told.filter(({ always }) => always).map(one => entryOf(one, "shared", say.shared)), ...told.filter(({ always }) => !always).map(one => entryOf(one, "later", say.later)),
      ...along && along.said + along.steps ? [{ id: "talk", part: "talk", title: [all.moved.said(along.said), along.steps && all.moved.steps(along.steps)].filter(Boolean).join(" · "), tokens: along.tokens, why: say.talk }] : [],
    ];
  }, [role, project, companion, own, shared, along, all, say]);
  const parts = Object.entries(say.parts).flatMap(([id, label]) => entries.some(({ part }) => part === id) ? { id, label } : []);
  return <ContextInventory parts={parts} entries={entries} onOpen={({ kind, id }) => {
    const [where, which] = id.split("/") as [string, string];
    onLeave();
    if (kind === "setting") return go({ to: "settings", section: where, id: Number(which) });
    const one = [...own ?? [], ...shared ?? []].find(({ message }) => message === which);
    go({ to: "room", room: Number(where), entry: one?.from?.by === person ? lineId(Number(which)) : `turn-${which}` });
  }} />;
}
