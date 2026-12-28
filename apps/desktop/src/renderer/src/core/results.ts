// What a conversation made: the files its agents wrote, each to be read as it is now.
import { createElement } from "react";
import { fromCommas, imageType, isDocument, readPaper, textOf, unbase64 } from "@daoris/documents";
import { PreviewFrame } from "@daoris/ui/artifacts";
import { AudioPlayer, VideoPlayer } from "@daoris/ui/media";
import type { ConversationEntry, ToolCallData } from "@daoris/ui/conversation";
import { formatPatch, parsePatch } from "@daoris/ui/developer";
import { joinOutputs, outputsFromConversation, type OutputItem, type OutputKind, type OutputPiece, type OutputTurn } from "@daoris/ui/outputs";
import { chatScratchFileAddress } from "@daoris/refs/orca-tools";
import type { Params } from "../../../bridge.ts";
import { whole, within } from "./calls.ts";
import { branchName } from "./copies.ts";
import { LARGEST } from "./files.ts";
import { call, now, untilOf, type Changed, type Helper, type Room } from "./store.ts";
import type { Say } from "./words.ts";

const kinds: [RegExp, OutputKind][] = [[/\.(xlsx|ods|csv|tsv)$/i, "sheet"], [/\.(pptx|odp)$/i, "slides"], [/\.html?$/i, "page"], [/\.(md|txt|rtf)$/i, "document"]];
const kindOf = (path: string): OutputKind => imageType(path) ? "image" : kinds.find(([ending]) => ending.test(path))?.[1] ?? (isDocument(path) ? "document" : "file");

/** What the page can play, by the ending of the file. */
const played: Record<string, string> = { mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", opus: "audio/ogg", m4a: "audio/mp4", aac: "audio/aac", flac: "audio/flac", mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", ogv: "video/ogg", mov: "video/mp4" };
/** A page that an agent wrote may do what it likes in a frame of its own. Nothing of it reaches the web, or anything outside that frame. */
const closed = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:">`;
/** A file in the folder that is looked at, whoever made it. */
export const fileAt = (room: string, name: string, place: string): OutputItem => ({ id: `look/${name}`, session: room, turn: "", kind: kindOf(place), title: name.split("/").at(-1)!, state: "done", place });

const known = new WeakMap<OutputItem, OutputItem[]>();
/** The library puts all that a reply changed into one thing. Each file of it can also be opened by its name. Of a step Orca keeps when it was taken, and a file is
 *  from the last one that wrote it. */
function filesOf(item: OutputItem, steps: ReadonlyMap<string, ToolCallData>): OutputItem[] {
  if (item.kind !== "change") return [];
  let files = known.get(item);
  if (!files) {
    const gone = new Set(item.content?.type === "changes" ? item.content.files.filter(({ status }) => status === "deleted").map(({ path }) => path) : []);
    const { session, turn, entry, state, startedAt, revision } = item, taken = [item.call ?? []].flat().flatMap(id => steps.get(id) ?? []), last = taken.at(-1)?.startedAt;
    const written = new Map(taken.flatMap(({ output, target, startedAt }) => [target, ...[output ?? []].flat().map(one => one.type === "diff" ? one.path : undefined)].map(path => [path, startedAt] as const)));
    files = item.changes?.filter(({ path }) => !gone.has(path)).map(({ path }): OutputItem => ({ id: `${turn}/${path}`, session, turn, entry, kind: kindOf(path), title: path.split(/[\\/]/).at(-1)!, state, place: path, ...state === "done" ? { startedAt: written.get(path) ?? last, endedAt: written.get(path) ?? last } : { startedAt }, revision, series: path })) ?? [];
    known.set(item, files);
  }
  return files;
}

/** A step of an answer ends with the answer, never by itself, and is called what it is called there. */
const adjust = (item: OutputItem, { says }: ToolCallData): OutputItem => ({ ...item, ...says && { title: says }, stoppable: false });

/** A file is there a moment after whoever made it is done. */
const settling = 2000;
const came = new WeakMap<Changed, OutputItem>(), tidy = (path: string) => path.replace(/[\\/]+(\.[\\/]+)*/g, "/").toLowerCase();
/** Something that came or changed in a folder. `by` is whoever was sent off for it. `folder` is the one it is in, where that is not the
 *  conversation's own, and `from` what that one is called. */
export type Came = Changed & { by?: Pick<Helper, "id" | "startedAt"> | undefined; folder?: string | undefined; from?: string | undefined };
/** Where something that was made is, from the folder of its conversation or from the one it was made in. */
export const placeOf = (item: OutputItem & Pick<Came, "folder">, folder: string) => whole(item.place ?? "", item.folder ?? folder);
/** Somebody who was sent off, in the folder they worked in, for as long as they were at it, with the files they named, by the whole of
 *  each path. What a helper's own helper does is done for whoever sent off the first. */
export interface Hand { by: Helper; folder: string; startedAt: number; until: number; files: readonly string[]; tells: (file: string) => boolean }
/** Once they are done they name to Orca the files they made or changed. Where they named none they have told of them by the whole of each path, as Orca asks for. */
export function handOf(helper: Helper, folder: string, until: number, by = helper): Hand {
  const files = (helper.files ?? []).map(file => whole(file, folder)).filter(file => !chatScratchFileAddress(file)), named = new Set(files.map(tidy)), said = tidy(helper.said ?? "");
  const isSaid = (file: string) => { for (let from = said.indexOf(file); from >= 0; from = said.indexOf(file, from + 1)) if (!/^(?:[\w-]|\.\w)/.test(said.slice(from + file.length))) return true; return false; };
  return { by, folder, startedAt: helper.startedAt, until, files, tells: file => named.size ? named.has(tidy(file)) : isSaid(tidy(file)) };
}
const isIn = (file: string, folder: string) => tidy(file).startsWith(`${tidy(folder)}/`);
/** Whose each of these files is, by the whole of its path. `ours` were sent off from this conversation, `own` is whoever works in it where they were sent off
 *  themselves, and `others` were sent off from elsewhere. It is whose who told of it, also where somebody wrote on in it later. What nobody told of is of those who
 *  were at work there then, and nobody's of ours where one of the others did. */
export function whoseFiles(found: readonly Changed[], { ours, own = [], others }: { ours: readonly Hand[]; own?: readonly Hand[]; others: readonly Hand[] }): Came[] {
  const tellsOf = (all: readonly Hand[], { path, at }: Changed) => all.filter(one => at >= one.startedAt && one.tells(path)), last = (all: readonly Hand[]) => all.toSorted((one, other) => one.startedAt - other.startedAt).at(-1)?.by;
  return [...new Map(found.map(one => [tidy(one.path), one])).values()].flatMap((one): Came[] => {
    const teller = last(tellsOf(ours, one));
    if (teller) return [{ ...one, by: teller }];
    if (!tellsOf(own, one).length && tellsOf(others, one).length) return [];
    return [{ ...one, by: last(ours.filter(({ folder, startedAt, until }) => isIn(one.path, folder) && one.at >= startedAt && one.at <= until + settling)) }];
  });
}
/** The folder that somebody was sent off to: a project's, a copy of one, or a companion's home. */
const folderAt = (workspace = "") => workspace.includes("::") ? workspace.slice(workspace.indexOf("::") + 2) : now().companions.find(one => one.workspace === workspace)?.folder;
/** Everybody who was sent off, as whoseFiles wants them from the side of one conversation. */
function handsOf({ seats }: Pick<Room, "seats">): Record<"ours" | "own" | "others", Hand[]> {
  const { helpers } = now(), here = new Set(seats.map(({ session }) => session)), senders = new Map(helpers.flatMap(one => one.session ? [[one.session, one] as const] : []));
  /** The one of those sent off from here for whom this one works in the end. */
  const under = (one: Helper, depth = 0): Helper | undefined => here.has(one.from) ? one : depth < 8 && senders.get(one.from) ? under(senders.get(one.from)!, depth + 1) : undefined;
  const all: Record<"ours" | "own" | "others", Hand[]> = { ours: [], own: [], others: [] };
  for (const one of helpers) { const folder = folderAt(one.workspace), by = under(one); if (folder) all[by ? "ours" : one.session && here.has(one.session) ? "own" : "others"].push(handOf(one, folder, untilOf(one, now()), by)); }
  return all;
}
/** What has changed since a conversation began: in the folder it is about, in the homes of the companions in it, and wherever somebody was sent off to from there. */
export async function changedSince({ seats, folder }: Pick<Room, "seats" | "folder">, { project, workspace, since }: { project?: string | undefined; workspace?: string | undefined; since: number }, say: Say): Promise<Came[]> {
  const { projects, home, helpers, companions } = now(), hands = handsOf({ seats }), ours = new Set(hands.ours.map(({ folder }) => folder));
  const look = (folder: string, what: Params<"talk.changed">[0]) => call("talk.changed", what).then(all => all.map(one => ({ ...one, path: whole(one.path, folder) })), () => []);
  /** The projects and the copies of them, the innermost first where one is within another. */
  const trees = [...projects, ...home ? [home] : []].flatMap(of => of.workspaces.map(tree => ({ of, tree }))).sort((one, other) => other.tree.folder.length - one.tree.folder.length);
  const theirs = [...Map.groupBy(helpers.filter(({ workspace: there }) => there !== workspace && ours.has(folderAt(there) ?? "")), ({ workspace }) => workspace!)].map(([workspace, there]) =>
    look(folderAt(workspace)!, { ...workspace.includes("::") ? { project: workspace.split("::")[0]!, workspace } : { companions: companions.flatMap(one => one.workspace === workspace ? one.id : []) }, since: Math.min(...there.map(({ startedAt }) => startedAt)) }));
  // What they named can be anywhere.
  const all = await Promise.all([...theirs, look(folderAt(workspace) ?? folder, { project, workspace, companions: seats.flatMap(({ companion }) => companion ?? []), files: hands.ours.flatMap(({ files }) => files), since })]), here = new Set(all.at(-1)!.map(({ path }) => path));
  // What was found only where somebody was sent off to is nothing of this conversation unless it is theirs.
  return whoseFiles(all.flat(), hands).flatMap((one): Came[] => {
    if (!one.by && !here.has(one.path)) return [];
    const { of, tree } = trees.find(({ tree }) => within(one.path, tree.folder) !== one.path) ?? {};
    if (!of || !tree || tree.id === workspace) return [{ ...one, path: within(one.path, folder) }];
    return [{ ...one, path: within(one.path, tree.folder), folder: tree.folder, from: [of.id !== project && of.name, !tree.isMain && say.overview.copy(branchName(tree.branch))].filter(Boolean).join(" · ") || undefined }];
  });
}
/** What came into the folder or changed there while somebody was at work, also where a command did that: it goes with the words that were being answered then,
 *  unless a step of that says so already. What somebody made who was sent off goes with the words they were sent off for: see askedIn in talk.ts. */
function cameIn(room: string, entries: readonly ConversationEntry[], turns: readonly OutputTurn[], told: readonly OutputItem[], changed: readonly Came[], asks: ReadonlyMap<string, string>): OutputItem[] {
  const spans = entries.flatMap(entry => entry.kind === "turn" && entry.turn.startedAt !== undefined && entry.turn.endedAt !== undefined ? [[Number(entry.turn.startedAt), Number(entry.turn.endedAt) + settling] as const] : []), asked = new Set(turns.map(({ id }) => id));
  // Where nobody asked, as at a time that was set, or not any more, it stands by itself.
  const known = new Set(told.map(({ turn, place = "" }) => `${asked.has(turn) ? turn : ""}/${tidy(place)}`));
  return changed.flatMap(one => {
    const { path, at, by, folder, from } = one, file = folder === undefined ? path : whole(path, folder);
    const isAtWork = spans.some(([from, to]) => at >= from && at <= to), then = turns.findLast(turn => turn.at !== undefined && Number(turn.at) <= at)?.id ?? "";
    if (!by && !isAtWork) return [];
    // Going back takes the words out, with Orca's row of whom they sent off. What those made is there still, and is no other answer's, unless a step here wrote on in it.
    const turn = by ? asks.get(by.id) ?? "" : then, isTold = (turn: string) => known.has(`${turn}/${tidy(file)}`);
    if (isTold(turn) || !turn && isAtWork && isTold(then)) return [];
    if (came.get(one)?.turn !== turn) came.set(one, { id: `${turn}/${file}`, session: room, turn, kind: kindOf(path), title: path.split(/[\\/]/).at(-1)!, state: "done", place: path, ...folder !== undefined && { folder, from }, startedAt: at, endedAt: at, revision: at, series: file } as OutputItem);
    return came.get(one)!;
  });
}

/** What came of a step, file by file: one patch can be of several. */
const partsOf = ({ files = 1, output, target }: ToolCallData) => [output ?? []].flat().flatMap((one): (typeof one)[] => files > 1 && one.type === "diff" && one.patch !== undefined ? parsePatch(one.patch, one.path ?? target).map(file => ({ type: one.type, path: file.path, patch: formatPatch(file) })) : [one]);
const forPerson = new WeakMap<ToolCallData, ToolCallData | null>();
/** What an agent writes down for itself, such as what a helper is to be told, is nothing that was made for the person. One step can write both. */
function withoutOwn(call: ToolCallData): ToolCallData | null {
  if (call.kind !== "create" && call.kind !== "edit" && call.kind !== "delete") return call;
  let left = forPerson.get(call);
  if (left === undefined) {
    const all = partsOf(call), files = all.flatMap(one => "path" in one && one.path ? one.path : []), isOwn = (path = "") => !!chatScratchFileAddress(path), kept = files.filter(path => !isOwn(path));
    left = !files.length ? isOwn(call.target) ? null : call : kept.length === files.length ? call : !kept.length ? null : { ...call, target: kept[0], files: kept.length > 1 ? kept.length : undefined, delta: undefined, output: all.filter(one => !("path" in one) || !isOwn(one.path)) };
    forPerson.set(call, left);
  }
  return left;
}

export function madeIn(room: string, all: readonly ConversationEntry[], changed: readonly Came[] = [], asks: ReadonlyMap<string, string> = new Map()) {
  const entries = all.map(entry => { if (entry.kind !== "work") return entry; const calls = entry.work.calls.flatMap(call => withoutOwn(call) ?? []); return calls.length === entry.work.calls.length && calls.every((call, at) => call === entry.work.calls[at]) ? entry : { ...entry, work: { ...entry.work, calls } }; });
  const { items, turns } = outputsFromConversation(room, entries, { adjust }), steps = new Map(entries.flatMap(entry => entry.kind === "work" ? entry.work.calls.map(call => [call.id, call] as const) : [])), files = items.flatMap(item => filesOf(item, steps));
  return { turns, items: joinOutputs(items, files, cameIn(room, entries, turns, files, changed, asks)) };
}

/** So much of what a command wrote is shown until the person asks for all of it. */
const lately = 2000;

/** What was read of the output of each command, which goes on from there. `lines` is known where it was read from its beginning. */
interface Output { to: number; size: number; decoder: TextDecoder; text: string; start: number; lines?: number | undefined }
const outputs = new Map<string, Output>();
async function readOn(path: string): Promise<Output> {
  const was = outputs.get(path), { base64, from, to, size } = await call("file.readOn", { path, from: was?.to });
  // Somebody else read on meanwhile.
  if (outputs.get(path) !== was) return outputs.get(path)!;
  const on = was?.to === from ? was : undefined, decoder = on?.decoder ?? new TextDecoder(), more = decoder.decode(unbase64(base64), { stream: true });
  const text = (on?.text ?? "") + (on || !from ? more : more.slice(more.indexOf("\n") + 1)), over = Math.max(0, text.split("\n").length - 1 - lately);
  let cut = 0;
  for (let n = 0; n < over; n++) cut = text.indexOf("\n", cut) + 1;
  const now: Output = { to, size, decoder, text: text.slice(cut), start: (on?.start ?? from) + cut, lines: on ? on.lines === undefined ? undefined : on.lines + more.split("\n").length - 1 : from ? undefined : more.split("\n").length - 1 };
  outputs.set(path, now);
  return now;
}

/** Undefined for what only its own program can show. */
export async function readResult(item: OutputItem, folder: string, part: "preview" | "whole"): Promise<OutputPiece | undefined> {
  const { place, kind } = item, path = placeOf(item, folder);
  if (!place) return undefined;
  if (kind === "command") {
    const { text, start, lines, size } = await readOn(path), shown = text.split("\n").length - 1;
    // All of it, once the person asked for that and as long as it can be read at once.
    if (part === "preview" || size > LARGEST) return { content: { type: "terminal", text, start }, ...start && { extent: { unit: "line", shown, total: lines, part: "tail", tooLarge: size > LARGEST } } };
  }
  const { base64 } = await call("file.read", { path }), picture = imageType(place), bytes = unbase64(base64);
  if (picture) return { content: { type: "image", src: `data:${picture};base64,${base64}`, alt: place } };
  if (isDocument(place)) { const { paper } = readPaper(place, bytes); return paper && { content: { type: "markdown", text: textOf(paper) } }; }
  const media = played[place.split(".").at(-1)!.toLowerCase()], title = place.split(/[\\/]/).at(-1)!;
  if (media) return { content: { type: "custom", render: () => createElement(media.startsWith("audio") ? AudioPlayer : VideoPlayer, { src: `data:${media};base64,${base64}`, title }) } };
  if (/\.(csv|tsv)$/i.test(place)) {
    const [head = [], ...rows] = fromCommas(place, bytes);
    return { content: { type: "table", columns: head.map((title, at) => ({ key: `${at}`, title })), rows: rows.map(row => Object.fromEntries(row.map((cell, at) => [`${at}`, cell]))) } };
  }
  if (bytes.subarray(0, 8000).includes(0)) return undefined;
  const text = new TextDecoder().decode(bytes);
  if (kind === "command") return { content: { type: "terminal", text } };
  if (kind === "page") return { content: { type: "custom", render: () => createElement(PreviewFrame, { html: `${closed}${text}`, title, className: "page-read" }) } };
  return { content: /\.(md|markdown)$/i.test(place) ? { type: "markdown", text } : { type: "code", text, path: place } };
}
