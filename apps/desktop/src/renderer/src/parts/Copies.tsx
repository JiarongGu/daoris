// The copies of a repository that its helpers work in: how each stands, who is at work in it, and what the person can do with it. Whoever made it takes it
// back in by themselves. Here it is told whether that was done, and what would go with a copy that is taken away.
import { useEffect, useState } from "react";
import type { Cleanup } from "@daoris/refs/orca";
import { Field } from "@daoris/ui/forms";
import { Button, Loading, Row, Stack, Text, Timestamp } from "@daoris/ui/foundation";
import { ConfirmDialog, Dialog, MenuButton } from "@daoris/ui/navigation";
import { SettingsRow, SettingsRows } from "@daoris/ui/preferences";
import { branchName, lossOf, removeCopy, useStands, type Loss, type Tree } from "../core/copies.ts";
import { titleOf, useDesk } from "../core/desk.ts";
import { orca, readProjects, useStore, type Project } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { Changes, standing, useWays } from "./Changes.tsx";

/** Before a copy goes it is looked at once more, and the person is told by name of what would go with it. */
function Remove({ project, tree, busy, onClose }: { project: Project; tree: Tree; /** Who is at work in it. */ busy: string | undefined; onClose: () => void }) {
  const all = useSay(), say = all.copies, [told, tell] = useState<{ loss?: Loss | undefined; /** Something came to it since they were told. */ isMore?: true }>(), loss = told?.loss;
  useEffect(() => { void lossOf(project, tree).then(loss => tell({ loss }), () => tell({})); }, []);
  const names = (what: string, files: string[], isMore = false) => files.length > 0 && <Stack gap={1}><Text size="sm">{what}</Text><Text as="pre" size="sm" className="rest">{[...files, ...isMore ? [say.andMore] : []].join("\n")}</Text></Stack>;
  return <ConfirmDialog open onOpenChange={open => { if (!open) onClose(); }} tone="danger" title={say.ask(branchName(tree.branch))} description={[busy && say.stops(busy), loss && loss.ahead > 0 && say.keeps(loss.ahead), say.stays].filter(Boolean).join(say.gap)} confirmLabel={say.remove}
    onConfirm={async () => { if (!told) throw new Error(say.looking); const more = await removeCopy(project, tree, loss); if (more) { tell({ loss: more, isMore: true }); throw new Error(say.moreNow); } await readProjects(); }}>
    {!told ? <Loading label={say.looking} /> : <Stack gap={3}>{!loss && <Text size="sm" tone="danger">{say.unknown}</Text>}{loss && names(say.loses(loss.files.length), loss.files)}{loss && names(say.losesApart, loss.apart, loss.more)}{loss && !loss.files.length && !loss.apart.length && <Text size="sm" tone="subtle">{say.losesNone}</Text>}</Stack>}
  </ConfirmDialog>;
}

function Copy({ project, tree }: { project: Project; tree: Tree }) {
  const all = useSay(), say = all.copies, { go } = useDesk(), { stands, error } = useStands(project, tree), ways = useWays(tree.folder), [looking, look] = useState(false), [removing, ask] = useState(false);
  const statuses = useStore(state => state.statuses), rooms = useStore(state => state.rooms), companions = useStore(state => state.companions), [room, ...others] = rooms.filter(({ seats }) => seats.some(({ session }) => statuses[session]?.workspaceId === tree.id)).toSorted((one, other) => (other.last?.at ?? 0) - (one.last?.at ?? 0));
  const isBusy = [room, ...others].some(one => one?.seats.some(({ since }) => since !== undefined)), who = room && (companions.find(({ id }) => id === room.helps)?.name ?? room.seats[0]?.name);
  return <>
    <SettingsRow title={branchName(tree.branch)} description={<>{error ?? (stands ? standing(stands, tree, all.changes) : all.changes.reading)}{who && ` · ${isBusy ? say.busy(who) : say.was(who)}`}{tree.at !== undefined && <> · <Timestamp at={tree.at} /></>}</>}
      control={<Row gap={1}><Button size="sm" variant="outline" onClick={() => look(true)}>{say.look}</Button><MenuButton label={all.changes.ways} entries={[...room ? [{ id: "talk", label: all.work.talk, icon: "chat" as const, onSelect: () => go({ to: "room", room: room.id }) }] : [], ...ways, { type: "separator" }, { id: "remove", label: say.remove, icon: "trash", danger: true, onSelect: () => ask(true) }]} /></Row>} />
    <Dialog open={looking} onOpenChange={look} width="xl" flush title={say.in(project.name)}><div className="copy-read"><Changes project={project} tree={tree} room={room} /></div></Dialog>
    {removing && <Remove project={project} tree={tree} busy={isBusy ? who : undefined} onClose={() => ask(false)} />}
  </>;
}

export function Copies({ project }: { project: Project }) {
  const all = useSay(), say = all.copies, trees = project.workspaces.filter(({ isMain }) => !isMain), [gone, tell] = useState<{ at: number; names: string[] }>(), count = trees.length;
  useEffect(() => { void orca<Cleanup>("workspaceCleanup.report", {}).then(({ runs }) => tell(runs.flatMap(({ startedAt: at, rows }) => { const names = rows.flatMap(({ outcome, repoId, displayName }) => outcome === "removed" && repoId === project.id ? displayName ?? [] : []); return names.length ? [{ at, names }] : []; })[0]), () => {}); }, [project.id, count]);
  return <Field label={say.title} description={say.note} group>
    {trees.length ? <SettingsRows className="copies" label={say.title}>{trees.map(tree => <Copy key={tree.id} project={project} tree={tree} />)}</SettingsRows> : <Text as="p" tone="subtle">{say.none}</Text>}
    {gone && <Text as="p" size="sm" tone="subtle"><Timestamp at={gone.at} /> {say.cleaned(gone.names.join(all.talk.kept.and))}</Text>}
  </Field>;
}
