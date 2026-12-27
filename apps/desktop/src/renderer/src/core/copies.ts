// A repository as the person sees it: what was changed in one folder of it, how that stands with the branch it is to go back to, and what can be done with
// it. A helper gets a copy of the whole folder, on a branch of its own. Orca reads and writes all of it.
import { useCallback, useEffect, useState } from "react";
import type { Branched, GitStands, Review } from "@daoris/refs/orca";
import { diffText, type FileChange } from "@daoris/ui/developer";
import { orca, useStore, type Project, type Room, type State } from "./store.ts";

export type Tree = Project["workspaces"][number];
/** A branch as people call it. */
export const branchName = (ref = "") => ref.replace(/^refs\/(heads|remotes)\//, "");

/** The folder that a conversation is about, by its project: the one an agent works in, or where a companion was told to do it. None once that is gone. */
export function placeOf(room: Room, { statuses, projects, home }: Pick<State, "statuses" | "projects" | "home">): Project | undefined {
  if (room.isGone) return undefined;
  const at = room.seats[0] && statuses[room.seats[0].session]?.workspaceId;
  return [...projects, ...home ? [home] : []].find(({ id, workspaces }) => id === room.project || workspaces.some(({ id }) => id === at));
}
export const treeOf = (room: Room, { statuses }: Pick<State, "statuses">, project: Project | undefined): Tree | undefined => project?.workspaces.find(({ id }) => id === (room.seats[0] && statuses[room.seats[0].session]?.workspaceId)) ?? project?.workspaces.find(({ isMain }) => isMain);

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
/** So many files are shown. Whoever changes more has made them with a program. */
export const MOST = 300;
/** All that is otherwise in this folder than on the branch it goes back to, committed or not, as one change of each file. */
export async function changesIn({ id }: Pick<Tree, "id">, { uncommitted, branched }: Stands): Promise<FileChange[]> {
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
  return (await Promise.all([...new Set([...committed.keys(), ...now.keys()])].slice(0, MOST).map(of))).filter(one => one !== undefined);
}

/** How a folder stands, read again whenever somebody at work in it is done or was given something else to do. */
export function useStands(project: Project | undefined, tree: Tree | undefined): { stands?: Stands | undefined; error?: string | undefined; reading: boolean; again: () => void } {
  const [read, set] = useState<{ of: string; stands?: Stands; error?: string }>(), [reading, begin] = useState(false), [times, count] = useState(0), id = tree?.id;
  const moved = useStore(state => Object.values(state.statuses).filter(({ workspaceId, status }) => workspaceId === id && status !== "working").map(({ sessionId, updatedAt }) => `${sessionId} ${updatedAt}`).join());
  useEffect(() => {
    if (!project || !tree) return;
    let gone = false;
    begin(true);
    standsOf(project, tree).then(stands => ({ of: tree.id, stands }), (why: Error) => ({ of: tree.id, error: why.message })).then(next => { if (!gone) { set(next); begin(false); } });
    return () => { gone = true; };
    // The project is another object whenever anything in any of them has changed.
  }, [project?.id, project?.base, id, tree?.base, tree?.branch, moved, times]);
  return { ...read?.of === id && { stands: read?.stands, error: read?.error }, reading, again: useCallback(() => count(times => times + 1), []) };
}

/** What stands elsewhere for this branch to be looked at and taken in, as the program for that on this computer tells it. None where it cannot tell. */
export async function reviewOf(project: string, branch: string): Promise<Review | undefined> {
  const found = await orca<Partial<Review> | null>("hostedReview.forBranch", { repo: `id:${project}`, branch: branchName(branch) }).catch(() => null);
  return found?.number === undefined ? undefined : found as Review;
}

/** Everything that is not committed there is, under these words. */
export async function commit({ id }: Pick<Tree, "id">, { uncommitted }: Stands, message: string): Promise<void> {
  const worktree = `id:${id}`;
  await orca("git.bulkStage", { worktree, filePaths: [...new Set(uncommitted.flatMap(({ path, oldPath }) => oldPath ? [path, oldPath] : [path]))] });
  const { success, error } = await orca<{ success: boolean; error?: string }>("git.commit", { worktree, message });
  if (!success) throw new Error(error);
}
/** Has an agent read what is to be committed, and say it in a line or a few. It takes a little of what the person pays for. */
export async function wordsFor({ id }: Pick<Tree, "id">, { uncommitted }: Stands): Promise<string> {
  const worktree = `id:${id}`;
  await orca("git.bulkStage", { worktree, filePaths: [...new Set(uncommitted.map(({ path }) => path))] });
  const { success, message, error } = await orca<{ success: boolean; message?: string; error?: string }>("git.generateCommitMessage", { worktree });
  if (!success) throw new Error(error);
  return message ?? "";
}
export const send = ({ id }: Pick<Tree, "id">, { isSent }: Stands) => orca("git.push", { worktree: `id:${id}`, ...!isSent && { publish: true } });
/** The copy goes. Its branch stays as long as it has something that is nowhere else, and so does all that was said. */
export const removeCopy = ({ id }: Pick<Tree, "id">) => orca("worktree.rm", { worktree: `id:${id}`, force: true, waitForBackgroundRemoval: true });
