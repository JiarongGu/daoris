// What is in the folder that a conversation is about, whoever put it there. A file is read beside the conversation, as what was made in it is.
import { useEffect, useState } from "react";
import { FileGlyph, FolderTree, kindOf, type FolderNode } from "@daoris/ui/files";
import { InlineMessage, Loading, Text } from "@daoris/ui/foundation";
import type { MenuEntryList } from "@daoris/ui/navigation";
import { useOutputs } from "@daoris/ui/outputs";
import type { Tree } from "../core/copies.ts";
import { useDesk } from "../core/desk.ts";
import { fileAt } from "../core/results.ts";
import { bridge, orca, useStore, type Room } from "../core/store.ts";
import { useSay } from "../core/words.ts";


type Entry = { name: string; isDirectory: boolean };
const inOrder = new Intl.Collator(undefined, { numeric: true });
/** One folder of it. What git keeps for itself is nobody's to read. */
async function read(tree: string, relativePath: string): Promise<FolderNode[]> {
  const entries = await orca<Entry[]>("files.readDir", { worktree: `id:${tree}`, relativePath });
  return entries.filter(({ name }) => name !== ".git").sort((one, other) => Number(other.isDirectory) - Number(one.isDirectory) || inOrder.compare(one.name, other.name))
    .map(({ name, isDirectory }) => ({ id: relativePath ? `${relativePath}/${name}` : name, name, ...isDirectory ? { hasChildren: true } : { icon: <FileGlyph kind={kindOf({ name })} size={18} /> } }));
}

export function Folder({ room, tree }: { room: Room; tree: Tree }) {
  const say = useSay(), { open, view } = useOutputs(), { look } = useDesk(), [top, set] = useState<{ of: string; nodes?: FolderNode[]; error?: string }>(), [unfolded, unfold] = useState<readonly string[]>([]);
  // It is read again once somebody at work there is done.
  const moved = useStore(state => room.seats.map(({ session }) => state.statuses[session]).map(one => one?.status === "working" ? "" : one?.updatedAt).join());
  useEffect(() => { let gone = false; read(tree.id, "").then(nodes => ({ of: tree.id, nodes }), (why: Error) => ({ of: tree.id, error: why.message })).then(next => { if (!gone) set(next); }); return () => { gone = true; }; }, [tree.id, moved]);
  const inside = (id: string) => `${tree.folder}/${id}`, now = top?.of === tree.id ? top : undefined;
  if (now?.error) return <InlineMessage tone="danger">{now.error}</InlineMessage>;
  if (!now?.nodes) return <Loading />;
  if (!now.nodes.length) return <Text as="p" className="beside-none" tone="subtle">{say.folder.none}</Text>;
  return <FolderTree key={`${tree.id} ${moved}`} className="beside-tree" label={say.folder.title} nodes={now.nodes} open={unfolded} onOpenChange={unfold} selected={view.reading?.startsWith("look/") ? view.reading.slice(5) : null} loadChildren={({ id }) => read(tree.id, id)}
    onSelect={({ id, hasChildren }) => { if (hasChildren) return unfold(unfolded.includes(id) ? unfolded.filter(one => one !== id) : [...unfolded, id]); const file = fileAt(room.id, id, inside(id)); look(file); open(file.id); }}
    menu={({ id, hasChildren }): MenuEntryList => hasChildren ? [{ id: "open", label: say.talk.folder, icon: "folderOpen", onSelect: () => void bridge.open(inside(id)) }] : [{ id: "reveal", label: say.folder.reveal, icon: "folderOpen", onSelect: () => bridge.reveal(inside(id)) }]} />;
}
