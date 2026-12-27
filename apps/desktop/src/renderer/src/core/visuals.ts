// Pages that an agent draws into its answer: a chart, a table, a plan. The words hold a line in the place of each, and the page itself is a file of that
// conversation's own, which the host reads. All that keeps such a page apart is Orca's: see ../parts/Visual.tsx.
import { createNativeChatVisualShownPages, parseNativeChatVisualDirectiveLine, withoutNativeChatVisualDirectiveLines, withoutPendingNativeChatVisualDirectiveTail, type VisualPage } from "@daoris/refs/orca-tools";
import { orca } from "./store.ts";
import type { Say } from "./words.ts";

/** One of them, by its file. */
export interface Visual { file: string; title: string | null }
/** What the answers say that hold such lines, by the row, as they came. A message has them without, to be copied and searched. */
const drawn = new Map<string, string>();

const isAny = (text: string) => /^ {0,3}::/m.test(text);
/** The words of a row that a person is to read. The last line may yet become a page while more is `live`. */
export function wordsOf(id: string, text: string, live: boolean): string {
  if (!isAny(text)) return text;
  const whole = live ? withoutPendingNativeChatVisualDirectiveTail(text) : text, words = plain(whole);
  if (words === whole) drawn.delete(id); else drawn.set(id, whole);
  return words;
}
export const plain = (text: string) => isAny(text) ? withoutNativeChatVisualDirectiveLines(text) : text;

const fence = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})(.*)$/;
/** The words and the pages of a row in their order, or nothing where there are only words. What stands in a block of code is code. */
export function piecesOf(id: string): readonly (string | Visual)[] | undefined {
  const text = drawn.get(id);
  if (text === undefined) return undefined;
  const pieces: (string | Visual)[] = [];
  let words: string[] = [], open: string | undefined;
  const close = () => { if (words.join("").trim()) pieces.push(words.join("\n")); words = []; };
  for (const line of text.split("\n")) {
    const [, marks, more] = fence.exec(line.replace(/\r$/, "")) ?? [], one = open || marks ? null : parseNativeChatVisualDirectiveLine(line);
    if (open) { if (marks && marks[0] === open[0] && marks.length >= open.length && !more!.trim()) open = undefined; } else open = marks;
    if (one) { close(); pieces.push(one); } else words.push(line);
  }
  close();
  return pieces;
}

type Read = { ok: true; html: string; revision: string; path: string } | { ok: false; error: string };
/** So many characters of pages are kept, pictures and all, to be there at once when somebody comes back to them. */
const KEPT = 32 * 1024 * 1024;
let labels = { not_found: "", not_an_image: "", too_large: "", unavailable: "" };
const shown = createNativeChatVisualShownPages<{ html: string; revision: string; path: string }>(KEPT, () => labels), keyOf = (session: string, file: string) => `${session}/${file}`;
export const seenPage = (session: string, file: string): VisualPage | null => shown.peek(keyOf(session, file));
/** The page with its pictures, or null where there is none yet. A file is written a moment after it is spoken of, or before. */
export async function readPage(session: string, file: string, say: Say, signal: AbortSignal): Promise<VisualPage | null> {
  labels = say.talk.visual.pictures;
  for (const wait of [500, 1500, 4000, 10_000, 0]) {
    const key = keyOf(session, file), page = await shown.join(key, signal, async () => {
      const read = await orca<Read>("agentSession.readVisual", { sessionId: session, file });
      if (!read.ok) { shown.forget(key); if (read.error === "not_found") return undefined; throw new Error(read.error); }
      const { html, revision, path } = read;
      return shown.inline(key, session, { html, revision, path }, params => orca("agentSession.readVisualImage", { sessionId: session, ...params }).catch(() => "unreachable" as const) as Promise<never>);
    });
    if (page && page !== "abandoned") return page;
    if (!wait || signal.aborted) break;
    await new Promise(next => setTimeout(next, wait));
    if (signal.aborted) break;
  }
  return null;
}
