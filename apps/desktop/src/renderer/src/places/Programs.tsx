// The makers' own programs, which do the work here and are none of Daoris's: which of them are on this computer, signing in to those that are signed in to
// in a command line, and whether there is a newer one.
import { useEffect, useState } from "react";
import { Switch, TextField } from "@daoris/ui/forms";
import { Avatar, Button, CopyButton, Disclosure, InlineMessage, Row, Stack, Text } from "@daoris/ui/foundation";
import { SettingsEntry, SettingsPart, SettingsRow, SettingsRows } from "@daoris/ui/preferences";
import { useDesk } from "../core/desk.ts";
import { readingOf } from "../core/running.ts";
import { bridge, call, orca, readInstalled, readMakers, readModels, useStore, type Maker } from "../core/store.ts";
import { useSay } from "../core/words.ts";

/** `runnable` where Orca can bring it up to date by itself. Otherwise `command` is a line to run or a page to open, unless `message` says why there is neither. */
type Newer = { agent: string; installedVersion: string; latestVersion: string; command: string; message?: string; runnable: boolean; models?: { name: string }[] };

/** Which programs there are is looked at again whenever the person comes back to the window: they may have installed one meanwhile. */
export function useInstalled(): readonly string[] | undefined {
  useEffect(() => { const look = () => void readInstalled().catch(() => {}); look(); window.addEventListener("focus", look); return () => window.removeEventListener("focus", look); }, []);
  return useStore(state => state.installed);
}

function Program({ of: maker, newer, checkAgain }: { of: Maker; newer: Newer | undefined; checkAgain: () => void }) {
  const all = useSay(), say = all.programs, { go } = useDesk(), { agent, name, accounts, program = "", signIn } = maker, [open, show] = useState(false), [error, fail] = useState<string>(), [path, write] = useState(program);
  const models = useStore(state => state.models), readings = useStore(state => state.readings), read = readingOf(agent, { models, readings }, all), isAsked = !!readings?.[agent] || !!models[agent];
  const change = async (what: { program?: string | null; usesComputer?: boolean }) => { fail(undefined); try { await call("makers.change", { agent, ...what }); await readMakers(); } catch (why) { fail((why as Error).message); } };
  const update = async () => {
    fail(undefined);
    if (!newer!.runnable) return /^https?:/.test(newer!.command) ? void window.open(newer!.command) : bridge.runFor(agent, "update");
    const { ok, output } = await orca<{ ok: boolean; output?: string }>("agentCliUpdate.run", { agent });
    if (ok) checkAgain(); else fail(output || all.talk.failed);
  };
  const isWritten = path.trim() !== program;
  return <SettingsEntry title={name} mark={<Avatar name={name} size="md" kind="agent" decorative />} open={open} onOpenChange={show}
    summary={newer ? say.newer(newer.installedVersion, newer.latestVersion) : signIn?.usesComputer ? say.usesComputer : undefined}
    actions={newer && !newer.message && <Button size="sm" icon="download" action={update}>{say.update}</Button>}>
    {(newer?.message || !!newer?.models?.length) && <SettingsRow title={say.newer(newer.installedVersion, newer.latestVersion)} description={newer.message ?? say.brings(newer.models!.map(({ name }) => name).join(say.comma))} />}
    {accounts ? <SettingsRow title={say.signIn} description={say.inAccounts} control={<Button size="sm" variant="outline" icon="key" onClick={() => go({ to: "settings", section: "accounts" })}>{all.start.manage}</Button>} /> : <>
      {signIn?.line && <SettingsRow title={say.signIn} control={<Row gap={1}><Button size="sm" variant="ghost" icon="refresh" busy={isAsked && read.reading} onClick={() => readModels(agent, true, true)}>{say.check}</Button><Button size="sm" variant="outline" icon="terminal" action={() => bridge.runFor(agent, "signIn")}>{say.openLine}</Button></Row>}
        description={<>{[signIn.isApart && !signIn.usesComputer ? say.apart : say.shared, signIn.then && say.then(signIn.then)].filter(Boolean).join("")}{isAsked && !read.reading && <div>{readings?.[agent] ? <InlineMessage tone="warning">{read.note}</InlineMessage> : <InlineMessage tone="success">{say.works(models[agent]?.length ?? 0)}</InlineMessage>}</div>}</>} />}
      <SettingsRow title={say.usesComputer} description={signIn?.isApart ? say.usesComputerNote : say.usesKeysNote} control={<Switch aria-label={say.usesComputer} checked={!!signIn?.usesComputer} onChange={usesComputer => change({ usesComputer })} />} />
    </>}
    <SettingsRow title={say.program} description={<>{say.programNote}{error && <div><InlineMessage tone="danger">{error}</InlineMessage></div>}</>} control={<form onSubmit={event => { event.preventDefault(); if (isWritten) void change({ program: path.trim() || null }); }}><Row gap={2}><TextField size="sm" aria-label={say.program} placeholder={agent} value={path} onChange={write} />{isWritten && <Button size="sm" type="submit">{say.keep}</Button>}</Row></form>} />
  </SettingsEntry>;
}

export function Programs() {
  const all = useSay(), say = all.programs, makers = useStore(state => state.makers), installed = useInstalled(), [newer, tell] = useState<readonly Newer[]>(), [round, again] = useState(0), here = installed ? makers.filter(({ agent }) => installed.includes(agent)) : [], away = installed ? makers.filter(({ agent }) => !installed.includes(agent)) : [], others = away.filter(({ install }) => !install), asked = here.map(({ agent }) => agent).join();
  useEffect(() => { let gone = false; if (asked) void orca<{ updates: Newer[] }>("agentCliUpdate.check", { agents: asked.split(",") }).then(({ updates }) => updates, () => []).then(updates => { if (!gone) tell(updates); }); return () => { gone = true; }; }, [asked, round]);
  if (!installed) return null;
  return <Stack gap={8}>
    {here.length ? <SettingsPart title={say.here} actions={<Button size="sm" variant="ghost" icon="refresh" busy={!newer} onClick={() => { tell(undefined); again(round + 1); }}>{say.look}</Button>}><SettingsRows label={say.here}>{here.map(one => <Program key={one.agent} of={one} newer={newer?.find(({ agent }) => agent === one.agent)} checkAgain={() => again(round + 1)} />)}</SettingsRows></SettingsPart> : <InlineMessage tone="warning">{say.nothing}</InlineMessage>}
    {away.length > 0 && <Disclosure title={say.away(away.length)} defaultOpen={!here.length} lazy><Stack gap={3}><SettingsRows label={say.away(away.length)}>
      {away.map(({ agent, name, install }) => install && <SettingsRow key={agent} title={name} control={<Row gap={1}><CopyButton value={install} label={say.copy} /><Button size="sm" variant="outline" icon="terminal" action={() => bridge.runFor(agent, "install")}>{say.install}</Button></Row>} />)}
    </SettingsRows>{others.length > 0 && <Text as="p" size="sm" tone="subtle">{say.noLine(others.map(({ name }) => name).join(say.comma))}</Text>}</Stack></Disclosure>}
  </Stack>;
}
