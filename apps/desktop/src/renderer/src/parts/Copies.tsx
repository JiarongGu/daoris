// The copies of a repository that its helpers work in: how each stands, who is at work in it, and what the person can do with it. Whoever made it takes it
// back in by themselves. Here it is told whether that was done, and what would go with a copy that is taken away.
import { useEffect, useState } from "react";
import type { Cleanup } from "@daoris/refs/orca";
import { Field } from "@daoris/ui/forms";
import { Button, Row, Text, Timestamp } from "@daoris/ui/foundation";
import { ConfirmDialog, Dialog, MenuButton } from "@daoris/ui/navigation";
import { SettingsRow, SettingsRows } from "@daoris/ui/preferences";
import { branchName, removeCopy, useStands, type Tree } from "../core/copies.ts";
import { titleOf, useDesk } from "../core/desk.ts";
import { orca, readProjects, useStore, type Project } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { Changes, standing, useWays } from "./Changes.tsx";

function Copy({ project, tree }: { project: Project; tree: Tree }) {
  const all = useSay(), say = all.copies, { go } = useDesk(), { stands, error } = useStands(project, tree), ways = useWays(tree.folder), [looking, look] = useState(false), [removing, ask] = useState(false);
  const statuses = useStore(state => state.statuses), rooms = useStore(state => state.rooms), companions = useStore(state => state.companions), [room, ...others] = rooms.filter(({ seats }) => seats.some(({ session }) => statuses[session]?.workspaceId === tree.id)).toSorted((one, other) => (other.last?.at ?? 0) - (one.last?.at ?? 0));
  const isBusy = [room, ...others].some(one => one?.seats.some(({ since }) => since !== undefined)), who = room && (companions.find(({ id }) => id === room.helps)?.name ?? room.seats[0]?.name), files = new Set(stands?.uncommitted.map(({ path }) => path)).size, ahead = stands?.branched?.summary.commitsAhead ?? 0;
  return <>
    <SettingsRow title={branchName(tree.branch)} description={<>{error ?? (stands ? standing(stands, tree, all.changes) : all.changes.reading)}{who && ` · ${isBusy ? say.busy(who) : say.was(who)}`}{tree.at !== undefined && <> · <Timestamp at={tree.at} /></>}</>}
      control={<Row gap={1}><Button size="sm" variant="outline" onClick={() => look(true)}>{say.look}</Button><MenuButton label={all.changes.ways} entries={[...room ? [{ id: "talk", label: all.work.talk, icon: "chat" as const, onSelect: () => go({ to: "room", room: room.id }) }] : [], ...ways, { type: "separator" }, { id: "remove", label: say.remove, icon: "trash", danger: true, onSelect: () => ask(true) }]} /></Row>} />
    <Dialog open={looking} onOpenChange={look} width="xl" flush title={say.in(project.name)}><div className="copy-read"><Changes project={project} tree={tree} room={room} /></div></Dialog>
    <ConfirmDialog open={removing} onOpenChange={ask} tone="danger" title={say.ask(branchName(tree.branch))} description={[isBusy && say.stops(who!), files > 0 && say.loses(files), ahead > 0 && say.keeps(ahead), say.stays].filter(Boolean).join(say.gap)} confirmLabel={say.remove} onConfirm={async () => { await removeCopy(tree); await readProjects(); }} />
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
