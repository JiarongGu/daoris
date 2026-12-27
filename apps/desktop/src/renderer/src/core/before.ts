// What this window had from before Orca kept the rooms: words the person had not sent, and words that nobody there had heard yet. Those rooms can only be
// read now, so the words go into a new conversation.
import { draftText, isBlank, type PromptDraft } from "@daoris/ui/prompt";
import { addToDraft, roomDraft, setDraft, startWith } from "./desk.ts";
import { dropFiles, giveFiles } from "./files.ts";
import { keep, kept, useKept } from "./kept.ts";
import { useStore, type Room, type Settings } from "./store.ts";

export type Left = NonNullable<Settings["left"]>;
/** `room` is what it was called there, and `sessions` the conversations its work was in. */
export interface Unsent { id: string; room: string; sessions: readonly string[]; draft: PromptDraft; files: readonly string[] }

export function unsentIn(left: Left | undefined, drafts: Readonly<Record<string, PromptDraft>>, files: Readonly<Record<string, readonly { path: string }[]>>, done: readonly string[]): Unsent[] {
  const ids = new Set([...Object.keys(drafts), ...Object.keys(files)].filter(id => /^room\/\d+$/.test(id))), of = (id: string) => left?.rooms.find(room => roomDraft(String(room.id)) === id);
  return [
    ...[...ids].map((id): Unsent => ({ id, room: of(id)?.name ?? "", sessions: of(id)?.sessions ?? [], draft: drafts[id] ?? [], files: (files[id] ?? []).map(({ path }) => path) })),
    ...(left?.rooms ?? []).flatMap(({ id, name, sessions, unsaid }) => unsaid.map(({ text, files }, at): Unsent => ({ id: `unsaid/${id}/${at}`, room: name, sessions, draft: [text], files }))).filter(({ id }) => !done.includes(id)),
  ];
}
export function useUnsent(): readonly Unsent[] {
  const left = useStore(state => state.settings?.left), [drafts] = useKept("drafts"), [files] = useKept("files"), [{ done }] = useKept("before");
  return unsentIn(left, drafts, files, done);
}
export function letGo({ id }: Unsent) {
  setDraft(id, []);
  dropFiles(id);
  if (id.startsWith("unsaid/")) keep("before", { ...kept("before"), done: [...kept("before").done, id] });
}
/** Puts them where new work begins, behind what is there already. */
export function takeAlong(one: Unsent) {
  addToDraft("start", one.draft);
  giveFiles("start", one.files);
  letGo(one);
}
const isEmpty = (id: string) => isBlank(kept("drafts")[id] ?? []) && !kept("files")[id]?.length && !kept("quotes")[id]?.length;
/** Whether the person has words there that were not sent. */
export const hasUnsent = (room: Room, unsent: readonly Unsent[]) => !isEmpty(roomDraft(room.id)) || unsent.some(({ sessions }) => sessions.includes(room.id));
/** Begins anew where that one was, with what the person had written there. Whom new work is for stays, where they are writing to somebody already. */
export function goOnFrom(room: Room, unsent: readonly Unsent[]) {
  if (isEmpty("start")) startWith({ people: [], place: room.project ? { project: room.project } : undefined });
  for (const one of unsent) if (one.sessions.includes(room.id)) takeAlong(one);
  const id = roomDraft(room.id), { [id]: quoted = [], ...quotes } = kept("quotes");
  addToDraft("start", kept("drafts")[id] ?? []);
  giveFiles("start", (kept("files")[id] ?? []).map(({ path }) => path));
  if (quoted.length) keep("quotes", { ...quotes, start: [...quotes.start ?? [], ...quoted] });
  setDraft(id, []);
  dropFiles(id);
}
export const wordsOf = ({ draft }: Unsent) => draftText(draft);
