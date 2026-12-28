// What a conversation made: the files its agents wrote, each to be read as it is now.
import { createElement } from "react";
import { fromCommas, imageType, isDocument, readPaper, textOf, unbase64 } from "@daoris/documents";
import { PreviewFrame } from "@daoris/ui/artifacts";
import { AudioPlayer, VideoPlayer } from "@daoris/ui/media";
import type { ConversationEntry, ToolCallData } from "@daoris/ui/conversation";
import { joinOutputs, outputsFromConversation, type OutputItem, type OutputKind, type OutputPiece, type OutputTurn } from "@daoris/ui/outputs";
import { chatScratchFileAddress } from "@daoris/refs/orca-tools";
import { whole } from "./calls.ts";
import { LARGEST } from "./files.ts";
import { call, type Changed, type Helper } from "./store.ts";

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
const came = new WeakMap<Changed, OutputItem>(), tidy = (path: string) => path.replaceAll("\\", "/").toLowerCase();
/** Something that came or changed in a folder. With `by` that was the one a helper worked in, while they were at it. `folder` is that one where it is not the
 *  conversation's own, and `from` the project it belongs to. */
export type Came = Changed & { by?: Pick<Helper, "endedAt"> | undefined; folder?: string | undefined; from?: string | undefined };
/** Where something that was made is, from the folder of its conversation or from the one it was made in. */
export const placeOf = (item: OutputItem & Pick<Came, "folder">, folder: string) => whole(item.place ?? "", item.folder ?? folder);
/** Who of `ours` a file is from, in a folder that one conversation sent them off to. `others` were sent there from other ones, and can have been at work at the same
 *  time: then it is from whoever told of it when they were back, and where nobody did it is told of in each. One of ours can have made it and somebody else have
 *  written on in it since. It is still theirs where they told of it by the whole of its path, as Orca has everybody name what they made. */
export function fromWhom({ path, at }: Changed, folder: string, ours: readonly Helper[], others: readonly Helper[]): Helper | undefined {
  const name = path.split(/[\\/]/).at(-1)!, all = [...ours, ...others], file = tidy(whole(path, folder)), then = all.filter(({ startedAt, endedAt = Infinity }) => at >= startedAt && at <= endedAt + settling);
  const by = then.find(({ session }) => all.some(one => one.session === session && one.said?.includes(name))) ?? then[0];
  return by && ours.includes(by) ? by : ours.find(({ startedAt, said = "" }) => at >= startedAt && tidy(said).includes(file));
}
/** What came into the folder or changed there while somebody was at work, also where a command did that: it goes with the answer that was given then,
 *  unless a step of that says so already. What a helper made goes with the answer that was given once they were back. */
function cameIn(room: string, entries: readonly ConversationEntry[], turns: readonly OutputTurn[], told: readonly OutputItem[], changed: readonly Came[]): OutputItem[] {
  const spans = entries.flatMap(entry => entry.kind === "turn" && entry.turn.startedAt !== undefined && entry.turn.endedAt !== undefined ? [[Number(entry.turn.startedAt), Number(entry.turn.endedAt) + settling] as const] : []), known = new Set(told.map(({ turn, place = "" }) => `${turn}/${tidy(place)}`));
  return changed.flatMap(one => {
    const { path, at, by, folder, from } = one, file = folder === undefined ? path : whole(path, folder), own = spans.some(([from, to]) => at >= from && at <= to), then = turns.findLast(turn => turn.at !== undefined && Number(turn.at) <= at)?.id, turn = own || !by ? then : turns.find(turn => Number(turn.at) >= (by.endedAt ?? Infinity) - settling)?.id ?? turns.at(-1)?.id;
    if (turn === undefined || known.has(`${turn}/${tidy(file)}`) || !own && !by) return [];
    if (came.get(one)?.turn !== turn) came.set(one, { id: `${turn}/${file}`, session: room, turn, kind: kindOf(path), title: path.split(/[\\/]/).at(-1)!, state: "done", place: path, ...folder !== undefined && { folder, from }, startedAt: at, endedAt: at, revision: at, series: file } as OutputItem);
    return came.get(one)!;
  });
}

/** What an agent writes down for itself, such as what a helper is to be told, is nothing that was made for the person. */
const isOwn = ({ kind, target = "" }: ToolCallData) => (kind === "create" || kind === "edit" || kind === "delete") && !!chatScratchFileAddress(target);

export function madeIn(room: string, all: readonly ConversationEntry[], changed: readonly Came[] = []) {
  const entries = all.map(entry => entry.kind === "work" && entry.work.calls.some(isOwn) ? { ...entry, work: { ...entry.work, calls: entry.work.calls.filter(call => !isOwn(call)) } } : entry);
  const { items, turns } = outputsFromConversation(room, entries, { adjust }), steps = new Map(entries.flatMap(entry => entry.kind === "work" ? entry.work.calls.map(call => [call.id, call] as const) : [])), files = items.flatMap(item => filesOf(item, steps));
  return { turns, items: joinOutputs(items, files, cameIn(room, entries, turns, files, changed)) };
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
