// What the person puts with their words. The host keeps each file from the moment it is there, so it is still there after a restart,
// as the words are.
import { useEffect, useMemo, useState } from "react";
import { base64, imageType } from "@daoris/documents";
import { AGENT_SESSION_ATTACHMENT_MAX_BYTES } from "@daoris/refs/orca-tools";
import type { Attachment } from "@daoris/ui/conversation";
import type { PromptAttachment } from "@daoris/ui/prompt";
import { keep, kept, useKept } from "./kept.ts";
import { bridge, call, now, put, useStore } from "./store.ts";

/** A larger one could not be shown here again. */
export const LARGEST = AGENT_SESSION_ATTACHMENT_MAX_BYTES;
export interface KeptFile { id: string; name: string; size?: number; path: string }
/** One that is on its way to the host, or did not get there. */
export interface Coming { id: string; file: File; error?: string }

const looks = new Map<string, () => Promise<string | undefined>>();
/** The same one for the same picture, so it is read once. */
function lookOf(path: string) {
  const type = imageType(path);
  if (!type) return undefined;
  if (!looks.has(path)) looks.set(path, () => call("file.read", { path }).then(({ base64 }) => `data:${type};base64,${base64}`));
  return looks.get(path);
}
const seen = new Map<string, string>();
/** A picture the host keeps, once it is read. */
export function usePicture(path: string): string | undefined {
  const [, draw] = useState(0);
  useEffect(() => {
    let here = true;
    if (!seen.has(path) && !path.startsWith("data:")) void lookOf(path)?.().then(src => { if (src) seen.set(path, src); if (here) draw(times => times + 1); }, () => {});
    return () => { here = false; };
  }, [path]);
  // A small one can come as it is.
  return path.startsWith("data:") ? path : seen.get(path);
}
const named = (path: string) => path.split(/[\\/]/).at(-1)!;

/** One that came with words that were said. */
export const attached = (path: string): Attachment => ({ id: path, name: named(path), kind: imageType(path) ? "image" : "file", loadPreview: lookOf(path) });

const setKept = (draft: string, files: readonly KeptFile[]) => { const { [draft]: _, ...rest } = kept("files"); keep("files", files.length ? { ...rest, [draft]: files } : rest); };
const setComing = (draft: string, change: (files: readonly Coming[]) => readonly Coming[]) => put({ coming: { ...now().coming, [draft]: change(now().coming[draft] ?? []) } });

async function send(draft: string, { id, file }: Coming, tooLarge: string) {
  setComing(draft, files => [...files.filter(one => one.id !== id), { id, file }]);
  try {
    if (file.size > LARGEST) throw new Error(tooLarge);
    // The host reads a large one from where it is in no time. Handed over whole it would take seconds.
    const from = bridge.pathOf(file), { path } = await call("file.keep", { name: file.name, ...from ? { from } : { base64: base64(new Uint8Array(await file.arrayBuffer())) } });
    // It was taken away meanwhile.
    if (!now().coming[draft]?.some(one => one.id === id)) return;
    setKept(draft, [...kept("files")[draft] ?? [], { id, name: file.name, size: file.size, path }]);
    setComing(draft, files => files.filter(one => one.id !== id));
  } catch (why) { setComing(draft, files => files.map(one => one.id === id ? { ...one, error: (why as Error).message } : one)); }
}

/** Has these in it instead of what is there. Gives back how to undo that. */
export function swapFiles(draft: string, paths: readonly string[]) {
  const had = kept("files")[draft] ?? [];
  setKept(draft, []);
  giveFiles(draft, paths);
  return () => setKept(draft, had);
}
/** Puts files the host has already into a draft again. */
export const giveFiles = (draft: string, paths: readonly string[]) => setKept(draft, [...kept("files")[draft] ?? [], ...paths.map(path => ({ id: path, name: named(path), path }))]);

export const dropFiles = (draft: string) => setKept(draft, []);

const none: readonly never[] = [];
/** The files of one draft. */
export function useFiles(draft: string, { tooLarge, blind }: { tooLarge: string; /** What to say of a picture where the agent cannot be shown any. */ blind: string | undefined }) {
  const [all] = useKept("files"), there = all[draft] ?? none, coming = useStore(state => state.coming[draft]) ?? none;
  const items = useMemo((): PromptAttachment[] => [
    ...there.map(({ id, name, size, path }): PromptAttachment => ({ ...attached(path), id, name, size, state: "ready", ...blind && imageType(path) && { caution: blind } })),
    ...coming.map(({ id, file, error }): PromptAttachment => ({ id, name: file.name, size: file.size, kind: imageType(file.name) ? "image" : "file", state: error ? "failed" : "loading", error })),
  ], [there, coming, blind]);
  return {
    items,
    add: (files: readonly File[]) => { for (const file of files) void send(draft, { id: crypto.randomUUID(), file }, tooLarge); },
    retry: (id: string) => { const one = coming.find(one => one.id === id); if (one) void send(draft, one, tooLarge); },
    remove: (id: string) => { setKept(draft, there.filter(one => one.id !== id)); setComing(draft, files => files.filter(one => one.id !== id)); },
    pathOf: (id: string) => there.find(one => one.id === id)?.path,
    paths: there.map(({ path }) => path),
    clear: () => setKept(draft, []),
  };
}
