// A project that is not on this computer yet: a repository from somewhere on the web, or a new folder. Work can begin there as soon as it is there.
import { useState } from "react";
import { Field, Segmented, TextField } from "@daoris/ui/forms";
import { Button, InlineMessage, Row, Stack } from "@daoris/ui/foundation";
import { baseName, startWith, useDesk } from "../core/desk.ts";
import { bridge, orca, readProjects } from "../core/store.ts";
import { useSay } from "../core/words.ts";

export function Fresh({ done }: { done: () => void }) {
  const all = useSay(), say = all.fresh, { go } = useDesk(), [way, choose] = useState<"web" | "new" | "git">("web"), [url, from] = useState(""), [name, call] = useState(""), [parent, put] = useState<string>(), [busy, work] = useState(false), [error, fail] = useState<string>();
  const known = way === "web" ? baseName(url.trim().replace(/\.git$/, "")) : name.trim(), ready = !!parent && !!known;
  const begin = async () => {
    work(true);
    fail(undefined);
    try {
      const { repo, error } = await orca<{ repo?: { id: string }; error?: string }>(way === "web" ? "repo.clone" : "repo.create", way === "web" ? { url: url.trim(), destination: parent } : { parentPath: parent, name: known, kind: way === "git" ? "git" : "folder" });
      if (!repo) throw new Error(error);
      await readProjects();
      done();
      startWith({ place: { project: repo.id } });
      go({ to: "start" });
    } catch (why) { fail((why as Error).message); work(false); }
  };
  return <form className="below" onSubmit={event => { event.preventDefault(); if (ready && !busy) void begin(); }}><Stack gap={4}>
    <Segmented aria-label={say.title} value={way} onChange={choose} options={(["web", "new", "git"] as const).map(value => ({ value, label: say.ways[value] }))} />
    {way === "web" ? <Field label={say.url} description={say.urlNote}><TextField value={url} onChange={from} placeholder="https://…" /></Field> : <Field label={all.cast.name}><TextField value={name} onChange={call} /></Field>}
    <Field label={say.where} group><Row gap={2}><Button size="sm" variant="outline" icon="folderOpen" onClick={() => void bridge.chooseFolder().then(folder => { if (folder) put(folder); })}>{parent ? baseName(parent) : say.choose}</Button>{ready && <InlineMessage icon={false}>{say.there(`${parent.replace(/[\\/]+$/, "")}${bridge.platform === "win32" ? "\\" : "/"}${known}`)}</InlineMessage>}</Row></Field>
    {error && <InlineMessage tone="danger">{error}</InlineMessage>}
    <Row justify="end" gap={2}><Button size="sm" variant="ghost" onClick={done}>{say.leave}</Button><Button size="sm" variant="solid" type="submit" disabled={!ready} busy={busy}>{busy && way === "web" ? say.fetching : say.begin}</Button></Row>
  </Stack></form>;
}
