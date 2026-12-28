// One thing an agent did, from the row its maker's program left. Which tool that was and what it changed is read by Orca.
import { previewText } from "@daoris/documents";
import { editFilesFromToolPair, isCommandToolName, nativeChatEditFilePatchText, nativeChatToolCategory, normalizeToolInput, ownFile, toolFilePath, toolInputCommand, unwrapLoginShellCommand, unwrapPowerShellCommand, type EditFile } from "@daoris/refs/orca-tools";
import type { Approval, Item, ItemBody } from "@daoris/refs/orca";
import type { DiffText, ToolCallData, ToolKind } from "@daoris/ui/conversation";
import { isCommand } from "./commands.ts";
import type { Cut, Waiting } from "./store.ts";
import type { Say } from "./words.ts";

/** Before Orca kept the rooms, an agent was told more ahead of what was said there. Nobody said that, and it is not shown as if somebody had. */
export const saidThere = (text: string) => /(?:^|\n)the person: ([^]*)$/.exec(text)?.[1] ?? text;

/** What the person answered or wrote on something that a companion has under way. Orca hands it on in a letter of its own, with their words between marks. */
export const saidOnItems = (text: string) => !/^\W*From: ORCA:ITEMS[^\n]*\nSubject: Your owner /.test(text) ? [] :
  [...text.matchAll(/^- item \d+ "(.*)": (?:answered your question|commented)[^\n]*:\n(?:The question:\n<{3,}\n[^]*?\n>{3,}\nThe answer:\n)?<{3,}\n([^]*?)\n>{3,}/gm)].map(([, title, said]) => ({ title: title!, said: said! }));

/** What somebody asks leave for. */
export interface Leave { tool?: string | undefined; command?: string | undefined; /** What a command does, as whoever runs it says, in the person's language. */ says?: string | undefined; file?: string | undefined; plan?: string | undefined; page?: string | undefined }
type Made = Extract<ItemBody, { kind: "tool-call" | "diff" }>;
export type CallItem = Item & { body: Made };
export const isCall = (item: Item): item is CallItem => item.body.kind === "tool-call" || item.body.kind === "diff";

const kinds: Partial<Record<NonNullable<ReturnType<typeof nativeChatToolCategory>>, ToolKind>> = {
  read: "read", search: "search", listFiles: "search", fileChange: "edit", webSearch: "web", browser: "web", subAgentActivity: "agent",
};

const plain = (path: string) => path.replaceAll("\\", "/").replace(/\/+$/, "");
/** A path as the person knows it, from the folder the work is in, and the whole of one like that. */
export const within = (path: string, folder: string) => folder && plain(path).toLowerCase().startsWith(`${plain(folder).toLowerCase()}/`) ? path.slice(plain(folder).length + 1) : path;
export const whole = (path: string, folder: string) => /^([a-z]:)?[\\/]/i.test(path) ? path : `${plain(folder)}/${path}`;

/** The whole of a command. Orca's own reading is for a line of a list, and cuts it. */
function commandOf(given: unknown): string | null {
  const { command = undefined, cmd = command } = given !== null && typeof given === "object" ? given as Record<string, unknown> : {};
  return typeof cmd === "string" ? cmd : Array.isArray(cmd) ? cmd.join(" ") : toolInputCommand(given);
}

/** A command as one line tells it. Codex tells it with the shell that it runs in around it, and agents like to go first to the folder they are in already. */
export function briefly(whole: string, folder: string): string {
  const command = unwrapPowerShellCommand(unwrapLoginShellCommand(whole)), [, double, single, bare, rest] = /^(?:cd|Set-Location)\s+(?:\/d\s+)?(?:"([^"]+)"|'([^']+)'|([^\s;&]+))\s*(?:&&|;)\s*([^]+)$/.exec(command.trim()) ?? [];
  const to = plain(double ?? single ?? bare ?? "").replace(/^\/([a-z])(?=\/)/i, "$1:");
  return rest && to.toLowerCase() === plain(folder).toLowerCase() ? rest : command;
}

/** The server and the tool, without what a program puts around them. */
const plainly = (tool: string) => tool.replace(/^mcp__(.+?)__/, "$1 ");

/** Whether somebody who has the window in their language can read this. */
export const isReadable = (text: string) => /\p{Script=Han}/u.test(text) === document.documentElement.lang.startsWith("zh");
/** What leave was asked for, in the person's language. Where it is not certain what that is, in the maker's own words. */
export function leaveOf({ tool = "", command, says, file, plan, page }: Leave, folder: string): { kind: "plan" | "page" | "command" | "tool" | "read" | "edit"; what: string; says?: string | undefined } | undefined {
  if (plan !== undefined) return { kind: "plan" as const, what: previewText(plan.trim().split("\n")[0]!) };
  if (page !== undefined) return { kind: "page" as const, what: URL.canParse(page) ? new URL(page).host : page };
  if (command !== undefined) return { kind: "command" as const, what: command, says };
  if (file === undefined) return tool ? { kind: "tool" as const, what: plainly(tool) } : undefined;
  return { kind: nativeChatToolCategory(tool) === "read" ? "read" as const : "edit" as const, what: within(file, folder) };
}
/** The same from the agent's own question, which has what it is about as text, cut where that is long. */
export function leaveIn({ toolName: tool, detail, description, subject }: Approval): Leave {
  if (subject?.kind === "plan") return { plan: subject.text };
  if (subject?.kind === "url") return { page: subject.url };
  const given = normalizeToolInput(detail ?? undefined), file = toolFilePath(given) ?? (nativeChatToolCategory(tool ?? "") === "fileChange" ? description : undefined);
  return { tool, file, command: file || typeof given === "object" && !isCommand(tool ?? "", given) ? undefined : commandOf(given) ?? undefined, says: saysOf(given) };
}
/** What whoever runs a command says that it does, where the person can read that. They are asked for it in the person's language: see IN_THEIR_WORDS. */
export function saysOf(given: unknown): string | undefined {
  const { description: said } = (typeof given === "object" && given !== null ? given : {}) as { description?: unknown };
  return typeof said === "string" && said.trim() && isReadable(said) ? said.trim().replace(/[。.]+$/, "") : undefined;
}
/** Which of the steps under way leave is asked for. The question holds what the step was given, or the command alone, and can stand
 *  on either side of it. Where several are under way and none is like it, that is not known. */
export function heldBy({ detail, title }: Approval, under: readonly CallItem[]): CallItem | undefined {
  const shown = detail ?? title, whole = JSON.stringify(normalizeToolInput(shown));
  const isIt = ({ body }: CallItem) => { const input = body.kind === "tool-call" ? normalizeToolInput(body.input) : undefined; return JSON.stringify(input) === whole || Object.values(input ?? {}).includes(shown); };
  return under.find(isIt) ?? (under.length === 1 ? under[0] : undefined);
}
/** What the person is asked, on one line. */
export function gistOf(text: string, leave: Leave | undefined, folder: string, say: Say) {
  const about = leave && leaveOf(leave, folder), line = (about ? about.says ?? say.leave.line[about.kind](about.kind === "command" ? briefly(about.what, folder) : about.what) : previewText(text)).trim().replace(/\s*\n\s*/g, " ");
  return line.length > 90 ? `${line.slice(0, 90)}…` : line;
}

/** What it was at as it was cut off: waiting for leave, or for an answer, or at work. */
export const cutAt = ({ activity }: Cut) => activity?.state === "blocked" && activity.prompts[0]?.kind || "work";
export const wantOf = ({ cut, half, asked, item: { body } }: Waiting, folder: string, say: Say) => cut ? say.cut.wants[cutAt(cut)] : half ? say.back.half.want : asked ? say.pages.wants[asked.kind] ?? say.pages.waits : body.kind === "approval" ? gistOf(body.title, leaveIn(body), folder, say) : body.kind === "question" ? gistOf(body.questions?.[0]?.question ?? body.question, undefined, folder, say) : "";

/** A change as a patch, so that one of a few places in a long file says where each of them is. */
function diffOf({ path: at, changeKind, lines }: EditFile, folder: string): DiffText {
  const path = within(at, folder);
  if (changeKind === "added") return { type: "diff", path, after: lines.map(({ text }) => text).join("\n") };
  const places = lines.reduce<(typeof lines)[]>((places, line) => { if (line.kind === "gap") places.push([]); else places.at(-1)!.push(line); return places; }, [[]]).filter(place => place.length);
  const hunks = places.map(place => {
    const from = (side: "oldLineNumber" | "newLineNumber") => place.find(line => line[side] !== null)?.[side] ?? 1, count = (not: string) => place.filter(({ kind }) => kind !== not).length;
    return `@@ -${from("oldLineNumber")},${count("add")} +${from("newLineNumber")},${count("del")} @@\n${nativeChatEditFilePatchText(place)}`;
  });
  return { type: "diff", path, patch: `--- a/${path}\n+++ ${changeKind === "deleted" ? "/dev/null" : `b/${path}`}\n${hunks.join("\n")}` };
}

/** What a tool is asked about in one line, and as what kind of thing it counts. */
export function aboutCall(name: string, input: unknown, folder: string): Pick<ToolCallData, "kind" | "name" | "target"> {
  const given = normalizeToolInput(input), command = commandOf(given), file = toolFilePath(given), kind = kinds[nativeChatToolCategory(name, undefined, given) ?? "other"] ?? (isCommand(name, given) ? "command" : "tool");
  const { pattern, query = pattern, url = query, description = url } = (given ?? {}) as Partial<Record<string, string>>;
  return { kind, name: plainly(name), target: (kind === "command" ? command : kind === "search" || kind === "web" ? url ?? file : kind === "agent" ? description : file === null ? command : within(file, folder)) ?? undefined };
}

/** What the call itself says it puts there. Orca reads no more than 2000 lines of it. */
function wordForWord(input: unknown, folder: string): DiffText[] {
  const { content, file_text: after = content, edits, ...one } = normalizeToolInput(input) as Record<string, unknown>, path = within(toolFilePath(normalizeToolInput(input)) ?? "", folder), places = (Array.isArray(edits) ? edits : [one]) as Record<string, unknown>[];
  if (typeof after === "string") return [{ type: "diff", path, after }];
  return places.flatMap(({ old_string: before, new_string: after }): DiffText[] => typeof before === "string" && typeof after === "string" ? [{ type: "diff", path, before, after }] : []);
}
/** What writing a file would put there, before it is there. All of it, or nothing where that cannot be told. */
function changesOf(name: string, input: unknown, folder: string): DiffText[] {
  const files = editFilesFromToolPair({ name, input: normalizeToolInput(input), state: "completed" }) ?? [];
  return files.some(({ truncated }) => truncated) ? wordForWord(input, folder) : files.map(file => diffOf(file, folder));
}

/** What a card draws of a change to a file already. */
const drawnOfEdit = new Set(["file_path", "filePath", "path", "notebook_path", "content", "file_text", "old_string", "new_string", "oldText", "newText", "edits", "changes", "patch", "input"]), place = new Set(["old_string", "new_string", "oldText", "newText"]);
/** All that a step was given, for whoever has to allow it: what it is about, what it would change, and the rest by name. `cut` says how
 *  many bytes there are of what Orca kept only the beginning of. */
export function givenTo(tool: string, input: unknown, folder: string) {
  const given = normalizeToolInput(input), fields = (typeof given === "object" && given !== null && !Array.isArray(given) ? given : { "": given }) as Record<string, unknown>, about = aboutCall(tool, input, folder), rest: { name: string; value: string }[] = [];
  const tell = (name: string, value: unknown) => { if (value !== undefined && value !== null) rest.push({ name, value: typeof value === "string" ? value : JSON.stringify(value, null, 2) }); };
  if (fields.truncated === true && typeof fields.head === "string") { tell("", fields.head); return { kind: about.kind, target: about.kind === "tool" ? about.name : tool, changes: [], rest, cut: Number(fields.byteLength) }; }
  const changes = changesOf(tool, input, folder), file = toolFilePath(given), named = about.kind === "tool";
  if (about.kind === "command" && !isCommandToolName(tool) && tool !== about.target) tell("tool", tool);
  // What a tool that is known here can be told, and was not, is nothing to decide on.
  for (const [name, value] of Object.entries(fields)) if (!named && value === false) continue; else if (named || !(about.kind === "command" ? name === "command" || name === "cmd" : changes.length ? drawnOfEdit.has(name) : value === file || value === about.target)) tell(name, value);
  // What holds for one of several places in a file.
  if (changes.length && Array.isArray(fields.edits)) fields.edits.forEach((edit: Record<string, unknown>, at) => { for (const [name, value] of Object.entries(edit)) if (!place.has(name) && value !== false) tell(`${name} ${at + 1}`, value); });
  return { kind: about.kind, target: named ? about.name : about.target, changes, rest, cut: undefined };
}

/** Claude says so of a step that Daoris was closed on before anybody could be asked, and of one that the person stopped or said no to. That is nobody's mistake. */
const closedOn = /^(?:Tool permission request failed: AbortError: Stream closed|The user doesn't want to proceed with this tool use)/;
/** So Orca ends what was done on a page of the web that asks something. The agent answers it or asks the person, and nothing went wrong. */
const pageAsks = /\b(?:The page opened a|A) JavaScript \w+(?: is open on this page)?: \\?"/;

/** A change that its maker's program tells as a patch: of one file or of several, each by the whole of its path. */
function patchOf({ path, paths = [path], patch: { head } }: Extract<Made, { kind: "diff" }>, folder: string): Pick<ToolCallData, "kind" | "target" | "files" | "output"> {
  const names = paths.map(path => within(path, folder)), patch = head.replace(/^(?:diff --git|---|\+\+\+|rename (?:from|to)) .*$/gm, line => paths.reduce((line, path, at) => line.replaceAll(path, names[at]!), line));
  const all = (sign: "---" | "+++") => { const own = [...patch.matchAll(sign === "---" ? /^--- (.+)$/gm : /^\+\+\+ (.+)$/gm)]; return own.length > 0 && own.every(([, path]) => path === "/dev/null"); };
  return { kind: all("---") ? "create" : all("+++") ? "delete" : "edit", target: names[0], files: names.length > 1 ? names.length : undefined, output: { type: "diff", path: names[0], patch } };
}
/** What a tool of Daoris's own does, and a skill that is taken up, said as anybody would. Claude and Codex put the server before a tool each in their own way. */
function toolSays(name: string, given: unknown, say: Say): string | undefined {
  const [, tool = ""] = /^(?:mcp__)?daoris(?:__|\/)(\w+)$/.exec(name) ?? [], { skill, headline, matter = headline } = (given ?? {}) as Record<string, unknown>;
  return name === "Skill" && typeof skill === "string" ? say.own.skill!(skill.split(":").at(-1)!) : tool ? say.own[tool]?.(typeof matter === "string" ? previewText(matter, 60) : "") : undefined;
}
/** What a command does that is Orca's own, by what it is about. Agents keep what they have under way, their times and their helpers with it, and nobody who reads
 *  along knows it. Of several in one line the first that has words of its own is told. Undefined where the line runs anything else as well or writes a file, but for
 *  what only shows less of what came out. */
function orcaSays(command: string, say: Say): string | undefined {
  // What is only told to it can have any sign in it, but for one that has something run in its place.
  if (/\$\(|`[^`\n]+`/.test(command.replace(/"(?:\\[^]|[^"\\])*"|'[^']*'|<<-?\s*["'](\w+)["'][^\n]*\n[^]*?\n\s*\1(?=\s|$)/g, one => one.startsWith("\"") ? one : " "))) return undefined;
  const bare = command.replace(/(["'])[^"']*[\\/](orca)(?:\.\w+)?\1/gi, "$2").replace(/<<-?\s*(["']?)(\w+)\1[^\n]*\n[^]*?\n\s*\2(?=\s|$)/g, " ").replace(/'[^']*'|"(?:\\[^]|[^"\\])*"/g, "_")
    .replace(/(?<!\|)\|\s*(?:Select-(?:String|Object)|ConvertFrom-Json|Out-String|findstr|grep|head|tail|jq)(?=\s|$)[^|;&\n]*/gi, " ")
    .replace(/\d?>{1,2}\s*(?:&\d|\/dev\/null|\$null)/g, " ");
  if (/[<>]/.test(bare)) return undefined;
  const runs = bare.split(/&&|\|\||[;|&\n]/).map(one => /^\s*(?:&\s*)?(?:orca(?:\.\w+)?(?:\s+([a-z-]+))?(?:\s+([a-z-]+))?(?=\s|$)|$)/i.exec(one));
  const its = runs.flatMap(one => one?.[0].trim() ? [say.own[`orca ${one[1]} ${one[2]}`] ?? say.own[`orca ${one[1]}`]] : []);
  return runs.every(one => one) && its.length ? (its.find(one => one) ?? say.own["orca"])?.("") : undefined;
}
/** What of a companion's own these files are, where all of them are in their home: what they remember, who they are. It is nothing that they hand to anybody. */
function ownOf(paths: readonly string[], home: string | undefined) {
  const all = home === undefined ? [] : paths.map(path => ownFile(within(path, home)));
  return all.every(one => one) ? all[0] : undefined;
}

const known = new WeakMap<Item, { say: Say; call: ToolCallData }>();
/** `home` is where a companion lives, who did it. */
export function callOf(item: CallItem, folder: string, say: Say, home?: string): ToolCallData {
  const before = known.get(item);
  if (before?.say === say) return before.call;
  const call = read(item, folder, say, home);
  known.set(item, { say, call });
  return call;
}

function read({ itemId: id, observedAt: startedAt, body }: CallItem, folder: string, say: Say, home: string | undefined): ToolCallData {
  // By which file it was it is known that one that went wrong was done again.
  const asOwn = (paths: readonly string[], isGone = false) => { const own = ownOf(paths, home); return own && { kind: "tool" as const, name: undefined, target: within(paths[0]!, folder), files: undefined, delta: undefined, says: (isGone ? say.own[`gone ${own}`] : undefined)?.("") ?? say.own[own]?.("") }; };
  if (body.kind === "diff") { const patch = patchOf(body, folder); return { id, startedAt, state: "done", ...patch, ...asOwn(body.paths ?? [body.path], patch.kind === "delete") }; }
  const { name, input, state, endedAs, output, editPatch } = body, about = aboutCall(name, input, folder), cut = endedAs === "interrupted" || closedOn.test(output?.head ?? ""), text = cut ? "" : output?.head ?? "", given = normalizeToolInput(input);
  // What is done on a page of the web is a command too, and Orca counts it with the pages.
  const isPage = about.kind === "web" && isCommand(name, given), command = about.kind === "command" ? about.target : isPage ? commandOf(given) ?? undefined : undefined, line = command && briefly(command, folder), isAsked = isPage && pageAsks.test(text);
  const files = editFilesFromToolPair({ name, input: normalizeToolInput(input), state, result: { output: text, isError: state === "failed", editPatch } });
  const base: ToolCallData = { id, startedAt, ...about, ...line && { target: line, says: saysOf(given) ?? orcaSays(line, say) ?? (isPage ? say.own["orca browser"]?.("") : undefined) }, ...about.kind === "tool" && { says: toolSays(name, given, say) }, state: state === "running" ? "running" : state === "completed" || isAsked ? "done" : cut ? "stopped" : "failed" };
  const at = toolFilePath(given), own = files?.length ? asOwn(files.map(({ path }) => path), files.every(({ changeKind }) => changeKind === "deleted")) : about.kind === "edit" && at ? asOwn([at]) : undefined, looked = about.kind === "read" && at ? ownOf([at], home) : undefined;
  if (files?.length) {
    const all = (kind: string) => files.every(({ changeKind }) => changeKind === kind);
    // Of a new file too long for Orca the call itself has all.
    const [made] = all("added") && files[0]!.truncated ? wordForWord(input, folder) : [];
    if (made?.after !== undefined) return { ...base, kind: "create", target: made.path, output: made, delta: { added: made.after.replace(/\n$/, "").split("\n").length, removed: 0 }, ...own };
    return { ...base, kind: all("added") ? "create" : all("deleted") ? "delete" : "edit", target: within(files[0]!.path, folder), files: files.length > 1 ? files.length : undefined, output: files.map(file => diffOf(file, folder)),
      delta: { added: files.reduce((sum, { added }) => sum + added, 0), removed: files.reduce((sum, { removed }) => sum + removed, 0) }, ...own };
  }
  return { ...base, ...own, ...looked && { says: say.own[`look ${looked}`]?.("") }, input: command ?? (given ?? undefined) as ToolCallData["input"], ...text && { output: command ? { type: "terminal", text } : { type: "text", text } }, // What a command said as it went wrong is what it put out, and stands there.
    // Their own page is theirs to see to: they read that it went wrong, and do it again.
    ...base.state === "failed" && text && !command && !own && { error: text.slice(0, 400) } };
}
