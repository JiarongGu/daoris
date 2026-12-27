// All that is otherwise in one folder of a repository than on the branch it goes back to. The person reads it, says of a line what is wrong with it, and
// has it committed and sent. Taking it in elsewhere is left to whoever made it: here it is only said whether that was done.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Review } from "@daoris/refs/orca";
import { ChangeReview, developerWords, type DiffAnchor, type FileChange, type ReviewThread } from "@daoris/ui/developer";
import { TextField } from "@daoris/ui/forms";
import { Button, changeWords, Empty, IconButton, InlineMessage, Loading, Row, Text, WordsProvider } from "@daoris/ui/foundation";
import { MenuButton, type MenuEntryList } from "@daoris/ui/navigation";
import type { Program } from "../../../bridge.ts";
import { branchName, changesIn, commit, MOST, reviewOf, send, useStands, wordsFor, type Stands, type Tree } from "../core/copies.ts";
import { speak } from "../core/desk.ts";
import { keep, useKept, type Remark } from "../core/kept.ts";
import { bridge, type Project, type Room } from "../core/store.ts";
import { useSay, type Say } from "../core/words.ts";

let known: Promise<readonly Program[]> | undefined;
/** What can be opened in a folder on this computer. */
export function useWays(folder: string): MenuEntryList {
  const say = useSay(), [programs, set] = useState<readonly Program[]>([]);
  useEffect(() => { void (known ??= bridge.programs()).then(set); }, []);
  return [{ id: "folder", label: say.talk.folder, icon: "folderOpen", onSelect: () => void bridge.open(folder) }, ...programs.map(one => ({ id: one, label: say.changes.programs[one], icon: one === "code" ? "code" as const : "terminal" as const, onSelect: () => void bridge.openWith(one, folder) }))];
}

/** How a folder stands, in one line. */
export function standing({ uncommitted, base, branched }: Stands, { isMain }: Pick<Tree, "isMain">, say: Say["changes"]): string {
  const files = new Set(uncommitted.map(({ path }) => path)).size, ahead = branched?.summary.commitsAhead ?? 0, into = branchName(base);
  return [files > 0 && say.uncommitted(files), ahead > 0 ? say.ahead(ahead, into) : !isMain && branched && !files && say.taken(into)].filter(Boolean).join(" · ") || say.none;
}
/** What stands elsewhere for the branch, and the way there. */
export function ReviewLink({ review }: { review: Review }) {
  const say = useSay().changes, { number, state, status, url, title } = review;
  return <Button size="sm" variant="ghost" icon="external" tone={state === "open" && status === "failure" ? "danger" : undefined} title={title} onClick={() => window.open(url)}>{say.review(number, state === "open" ? say.checks[status]! : say.reviews[state]!)}</Button>;
}

const linesOf = (file: FileChange, { side, line, startLine = line }: DiffAnchor) => (side === "old" ? file.before : file.after)?.slice(startLine - 1, line).join("\n") ?? "";
/** What was said of the lines, as words for whoever is to put it right. */
export const remarksText = (remarks: readonly Remark[], say: Say["changes"]) => [say.remarked, ...remarks.map(({ file, anchor: { side, line, startLine = line }, lines, body }) => [say.at(file, startLine === line ? `${line}` : `${startLine}–${line}`, side === "old"), ...lines ? [lines.replace(/^/gm, "> ")] : [], "", body].join("\n"))].join("\n\n");

const none: readonly Remark[] = [];
export function Changes({ project, tree, room }: { project: Project; tree: Tree; /** Where whoever works there is spoken to. */ room?: Room | undefined }) {
  const all = useSay(), say = all.changes, [isTold, tell] = useState(false), { stands, error, reading, again } = useStands(project, tree), [files, show] = useState<{ of: Stands; files?: FileChange[]; error?: string }>(), [review, find] = useState<Review>(), [kept] = useKept("remarks"), remarks = kept[tree.id] ?? none, ways = useWays(tree.folder);
  const [words, write] = useState(""), [doing, begin] = useState<"commit" | "words" | "send" | "tell">(), [trouble, fail] = useState<string>(), last = useRef<Stands>(undefined);
  useEffect(() => {
    if (!stands || last.current === stands) return;
    last.current = stands;
    let gone = false;
    changesIn(tree, stands).then(files => ({ of: stands, files }), (why: Error) => ({ of: stands, error: why.message })).then(next => { if (!gone) show(next); });
    return () => { gone = true; last.current = undefined; };
  }, [tree.id, stands]);
  // It can be asked of the web, and only where the branch was sent there.
  const isSent = stands?.isSent;
  useEffect(() => { let gone = false; find(undefined); if (isSent) void reviewOf(project.id, tree.branch).then(found => { if (!gone) find(found); }); return () => { gone = true; }; }, [project.id, tree.branch, isSent]);

  const set = (next: readonly Remark[]) => { const { [tree.id]: _, ...rest } = kept; keep("remarks", next.length ? { ...rest, [tree.id]: next } : rest); };
  const threads = useMemo((): ReviewThread[] => remarks.map(({ id, file, anchor, body, at, lines }) => { const now = files?.files?.find(one => one.id === file); return { id, file, anchor, outdated: !!now && linesOf(now, anchor) !== lines, comments: [{ id, author: { id: "me", name: all.me }, body, time: at, state: "draft", own: true }] }; }), [remarks, files, all.me]);
  const does = (what: NonNullable<typeof doing>, act: () => Promise<unknown>) => async () => { begin(what); fail(undefined); try { await act(); } catch (why) { fail((why as Error).message); } finally { begin(undefined); } };
  const uncommitted = new Set(stands?.uncommitted.map(({ path }) => path)).size, unsent = stands?.unsent ?? 0, who = room && (room.seats.length === 1 ? room.seats[0]!.name : all.talk.everyone);
  // A remark is only kept here until all of them are told at once.
  const kinder = useMemo(() => [changeWords(developerWords, say.words_)], [say]);
  if (error) return <div className="changes"><Empty layout="page" title={say.unread} description={error} actions={<Button size="sm" icon="refresh" onClick={again}>{all.run.again}</Button>} /></div>;
  if (!stands) return <div className="changes"><Loading label={say.reading} /></div>;
  return <div className="changes">
    <WordsProvider changes={kinder}><ChangeReview files={files?.files ?? []} title={branchName(tree.branch)} description={standing(stands, tree, say)} loading={!files} {...files?.error !== undefined && { error: files.error, onRetry: again }} plain size="sm" threads={threads}
      onComment={(file, anchor, body) => set([...remarks, { id: crypto.randomUUID(), file: file.id, anchor, lines: linesOf(file, anchor), body, at: Date.now() }])} onEdit={({ id }, _, body) => set(remarks.map(one => one.id === id ? { ...one, body } : one))} onDelete={({ id }) => set(remarks.filter(one => one.id !== id))}
      onOpenFile={({ path }) => void bridge.open(`${tree.folder}/${path}`)} end={<><IconButton size="sm" icon="refresh" label={all.run.again} busy={reading} onClick={again} /><MenuButton label={say.ways} icon="folderOpen" entries={ways} /></>} /></WordsProvider>
    <footer>
      {(files?.files?.length ?? 0) >= MOST && <Text size="sm" tone="subtle">{say.most(MOST)}</Text>}
      {trouble && <InlineMessage tone="danger">{trouble}</InlineMessage>}
      {isTold && !remarks.length && <InlineMessage tone="success">{say.told(who ?? "")}</InlineMessage>}
      {remarks.length > 0 && <Row gap={2} justify="between"><Text size="sm">{say.untold(remarks.length)}</Text>{room && !room.isBefore && !room.isGone ? <Button size="sm" variant="solid" icon="send" busy={doing === "tell"} onClick={does("tell", async () => { await speak(room, remarksText(remarks, say), [], { queue: true }); set([]); tell(true); })}>{say.tell(who!)}</Button> : <Text size="sm" tone="subtle">{say.nobody}</Text>}</Row>}
      {uncommitted > 0 && <form onSubmit={event => { event.preventDefault(); if (words.trim()) void does("commit", async () => { await commit(tree, stands, words.trim()); write(""); again(); })(); }}>
        <TextField aria-label={say.what} placeholder={say.what} size="sm" value={words} onChange={write} disabled={doing === "commit"} />
        <IconButton size="sm" icon="sparkle" label={say.words} busy={doing === "words"} onClick={does("words", async () => write(await wordsFor(tree, stands)))} />
        <Button size="sm" variant="solid" type="submit" disabled={!words.trim()} busy={doing === "commit"}>{say.commit(uncommitted)}</Button>
      </form>}
      {(review || unsent > 0) && <Row gap={2} justify="between">{review ? <ReviewLink review={review} /> : <span />}{unsent > 0 && <Button size="sm" variant={uncommitted ? "outline" : "solid"} icon="upload" busy={doing === "send"} onClick={does("send", async () => { await send(tree, stands); again(); })}>{say.send(unsent)}</Button>}</Row>}
    </footer>
  </div>;
}
