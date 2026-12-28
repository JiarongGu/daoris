// A repository as the person sees it: what was changed in one folder of it, how that stands with the branch it is to go back to, and what can be done with
// it. A helper gets a copy of the whole folder, on a branch of its own. Orca reads and writes all of it.
import { useCallback, useEffect, useState } from "react";
import type { AtRisk, Branched, GitStands, Review } from "@daoris/refs/orca";
import { diffText, type FileChange } from "@daoris/ui/developer";
import type { Result } from "../../../bridge.ts";
import { isAtPages } from "./plugins.ts";
import { call, orca, useStore, type Project, type Room, type Side, type State } from "./store.ts";

export type Tree = Project["workspaces"][number];
/** A branch as people call it, wherever it is. */
export const branchName = (ref = "") => ref.replace(/^refs\/(heads|remotes)\//, "");

/** The folder that a conversation is about, by its project: the one an agent works in, or where a companion was told to do it. None once that is gone. */
export function placeOf(room: Room, { statuses, projects, home }: Pick<State, "statuses" | "projects" | "home">): Project | undefined {
  if (room.isGone) return undefined;
  const at = room.seats[0] && statuses[room.seats[0].session]?.workspaceId;
  return [...projects, ...home ? [home] : []].find(({ id, workspaces }) => id === room.project || workspaces.some(({ id }) => id === at));
}
export const treeOf = (room: Room, { statuses }: Pick<State, "statuses">, project: Project | undefined): Tree | undefined => project?.workspaces.find(({ id }) => id === (room.seats[0] && statuses[room.seats[0].session]?.workspaceId)) ?? project?.workspaces.find(({ isMain }) => isMain);

/** What stands beside it where no file is open there: what the person chose, as long as this conversation has it. */
export function sideOf(room: Room, state: State): Side {
  const project = placeOf(room, state);
  return isAtPages(room, state) ? "pages" : state.side === "pages" || state.side === "changes" && project?.kind !== "git" || !treeOf(room, state, project) ? "overview" : state.side;
}

/** How a folder stands: what is not committed, and what its branch has that the one it is to go back to has not. */
export interface Stands {
  uncommitted: GitStands["entries"];
  base?: string | undefined;
  branched?: Branched | undefined;
  /** Commits that are nowhere but on this computer, where there is another place to put them. */
  unsent?: number | undefined;
  /** It was sent before, and there is a branch for it elsewhere. */
  isSent: boolean;
}
export async function standsOf({ id: project, base: chosen }: Pick<Project, "id" | "base">, { id, base: own }: Pick<Tree, "id" | "base">): Promise<Stands> {
  const worktree = `id:${id}`, [stands, { defaultBaseRef, remoteCount }] = await Promise.all([orca<GitStands>("git.status", { worktree, includeUpstreamStatus: true }), orca<{ defaultBaseRef: string | null; remoteCount: number }>("repo.baseRefDefault", { repo: `id:${project}` })]);
  if (stands.readError) throw new Error(stands.readError);
  const base = own ?? chosen ?? defaultBaseRef ?? undefined, compared = base && await orca<Branched>("git.branchCompare", { worktree, baseRef: base }).catch(() => undefined), branched = compared && compared.summary.status === "ready" ? compared : undefined, sent = stands.upstreamStatus;
  return { uncommitted: stands.entries, base, branched, unsent: !remoteCount ? undefined : sent?.hasUpstream ? sent.ahead : branched?.summary.commitsAhead, isSent: !!sent?.hasUpstream };
}

type Diff = { kind: string; originalContent?: string; modifiedContent?: string; originalIsBinary?: boolean; modifiedIsBinary?: boolean };
/** What of so many files is shown. Whoever changes more has made them with a program. */
export const MOST = 300;
/** What the person was shown of a folder: each file with what is otherwise in it, the names of those that were too many for that, and what the host calls all of
 *  it, by which it is known once they have it committed whether that is still what they saw. */
export interface Shown { files: FileChange[]; rest: string[]; seen: Result<"tree.see"> }
export async function lookAt(project: Pick<Project, "id" | "base">, tree: Pick<Tree, "id" | "base">): Promise<Shown & { stands: Stands }> {
  // Named before it is read. What is changed meanwhile is another one by its name, though it may be shown already.
  const seen = await call("tree.see", { workspace: tree.id }), stands = await standsOf(project, tree);
  return { ...await changesIn(tree, stands), stands, seen };
}
/** All that is otherwise in this folder than on the branch it goes back to, committed or not, as one change of each file. What would be committed comes first. */
export async function changesIn({ id }: Pick<Tree, "id">, { uncommitted, branched }: Stands): Promise<Omit<Shown, "seen">> {
  const worktree = `id:${id}`, committed = new Map(branched?.entries.map(one => [one.path, one])), now = new Map(uncommitted.map(one => [one.path, one])), compare = branched && (({ baseRef, baseOid, headOid, mergeBase }) => ({ baseRef, baseOid, headOid, mergeBase }))(branched.summary);
  const of = async (path: string): Promise<FileChange | undefined> => {
    const was = committed.get(path), is = now.get(path), oldPath = was?.oldPath ?? is?.oldPath, from = oldPath && { oldPath };
    const [before, after] = await Promise.all([was && orca<Diff>("git.branchDiff", { worktree, filePath: path, compare, ...from }), is && orca<Diff>("git.diff", { worktree, filePath: path, staged: false, compareAgainstHead: true, ...from })]), first = before ?? after!, last = after ?? before!;
    const isNew = (was ?? is)!.status === "added" || !was && is!.status === "untracked", isGone = (is ?? was)!.status === "deleted";
    // It came and went since, and there is nothing to take in of it.
    if (isNew && isGone) return undefined;
    if (first.kind !== "text" || last.kind !== "text" || first.originalIsBinary || last.modifiedIsBinary) return { ...diffText(null, null, { path, ...from }), binary: true, status: isNew ? "added" : isGone ? "deleted" : "modified" };
    return diffText(isNew ? null : first.originalContent ?? "", isGone ? null : last.modifiedContent ?? "", { path, ...from });
  };
  const all = [...new Set([...now.keys(), ...committed.keys()])];
  return { files: (await Promise.all(all.slice(0, MOST).map(of))).filter(one => one !== undefined), rest: all.slice(MOST) };
}

/** How a folder stands, read again whenever somebody at work in it is done or was given something else to do. */
export const useStands = (project: Project | undefined, tree: Tree | undefined) => { const { read: stands, ...more } = useRead(project, tree, standsOf); return { stands, ...more }; };
/** The same of all that was changed there. */
export const useChanges = (project: Project, tree: Tree) => useRead(project, tree, lookAt);
function useRead<What>(project: Project | undefined, tree: Tree | undefined, look: (project: Project, tree: Tree) => Promise<What>): { read?: What | undefined; error?: string | undefined; reading: boolean; again: () => void } {
  const [read, set] = useState<{ of: string; read?: What; error?: string }>(), [reading, begin] = useState(false), [times, count] = useState(0), id = tree?.id;
  const moved = useStore(state => Object.values(state.statuses).filter(({ workspaceId, status }) => workspaceId === id && status !== "working").map(({ sessionId, updatedAt }) => `${sessionId} ${updatedAt}`).join());
  useEffect(() => {
    if (!project || !tree) return;
    let gone = false;
    begin(true);
    look(project, tree).then(read => ({ of: tree.id, read }), (why: Error) => ({ of: tree.id, error: why.message })).then(next => { if (!gone) { set(next); begin(false); } });
    return () => { gone = true; };
    // The project is another object whenever anything in any of them has changed.
  }, [project?.id, project?.base, id, tree?.base, tree?.branch, moved, times]);
  return { ...read?.of === id && { read: read?.read, error: read?.error }, reading, again: useCallback(() => count(times => times + 1), []) };
}

/** What stands elsewhere for this branch to be looked at and taken in, as the program for that on this computer tells it. None where it cannot tell. */
export async function reviewOf(project: string, branch: string): Promise<Review | undefined> {
  const found = await orca<Partial<Review> | null>("hostedReview.forBranch", { repo: `id:${project}`, branch: branchName(branch) }).catch(() => null);
  return found?.number === undefined ? undefined : found as Review;
}

/** Has an agent read what is to be committed, and say it in a line or a few. It takes a little of what the person pays for, and nothing is staged for it. */
export async function wordsFor({ id }: Pick<Tree, "id">): Promise<string> {
  const { success, message, error } = await orca<{ success: boolean; message?: string; error?: string }>("git.generateCommitMessage", { worktree: `id:${id}` });
  if (!success) throw new Error(error);
  return message ?? "";
}

/** What goes with a copy that is taken away: its files that were not committed, and those that are no part of the repository and in no other folder of it. */
export interface Loss { files: string[]; apart: string[]; /** There is more of those than was looked through. */ more: boolean; ahead: number }
export async function lossOf(project: Pick<Project, "id" | "base">, tree: Pick<Tree, "id" | "base">): Promise<Loss> {
  const [{ uncommitted, branched }, { count, samplePaths, complete }] = await Promise.all([standsOf(project, tree), orca<AtRisk>("git.atRiskLocalFiles", { worktree: `id:${tree.id}` })]);
  return { files: [...new Set(uncommitted.map(({ path }) => path))].sort(), apart: samplePaths, more: !complete || count > samplePaths.length, ahead: branched?.summary.commitsAhead ?? 0 };
}
/** The copy goes, with what the person was told goes with it. Where that is not all of it any more nothing is done, and they are told of the rest. Its branch
 *  stays as long as it has something that is nowhere else, and so does all that was said. Told `undefined`, they know that it could not be found out. */
export async function removeCopy(project: Pick<Project, "id" | "base">, tree: Pick<Tree, "id" | "base">, told: Loss | undefined): Promise<Loss | undefined> {
  if (told) {
    const now = await lossOf(project, tree);
    if (JSON.stringify([now.files, now.apart, now.more]) !== JSON.stringify([told.files, told.apart, told.more])) return now;
  }
  // Orca looks once more by itself whether anything is not committed, unless it is told to take it away all the same.
  await orca("worktree.rm", { worktree: `id:${tree.id}`, waitForBackgroundRemoval: true, force: !told || told.files.length > 0 });
  return undefined;
}
