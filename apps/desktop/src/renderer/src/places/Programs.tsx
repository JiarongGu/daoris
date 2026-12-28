// The makers' own programs, which do the work here and are none of Daoris's: which of them are on this computer, signing in to those that are signed in to
// in a command line, and whether there is a newer one.
import { useEffect, useState } from "react";
import { Switch, TextField } from "@daoris/ui/forms";
import { Avatar, Button, CopyButton, InlineMessage, Loading, Row, Stack, Text, useToast } from "@daoris/ui/foundation";
import { SettingsEntry, SettingsPart, SettingsRow, SettingsRows } from "@daoris/ui/preferences";
import { useDesk } from "../core/desk.ts";
import { readingOf } from "../core/running.ts";
import { bridge, call, orca, readInstalled, readMakers, readModels, useStore, type Maker } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { parseAgentDefaultEnvDraft, stringifyAgentDefaultEnvDraft } from "@daoris/refs/orca-tools";

/** `runnable` where Orca can bring it up to date by itself. Otherwise `command` is a line to run or a page to open, unless `message` says why there is neither. */
type Newer = { agent: string; installedVersion: string; latestVersion: string; command: string; message?: string; runnable: boolean; models?: { name: string }[] };

/** Which programs there are is looked at again whenever the person comes back to the window: they may have installed one meanwhile. */
export function useInstalled(): readonly string[] | undefined {
  useEffect(() => { const look = () => void readInstalled().catch(() => {}); look(); window.addEventListener("focus", look); return () => window.removeEventListener("focus", look); }, []);
  return useStore(state => state.installed);
}

/** Something of a maker's that is done in a command line, which opens over the window or behind it. */
export function useRunFor() {
  const say = useSay().programs, toast = useToast();
  return async (agent: string, what: Parameters<typeof bridge.runFor>[1]) => { await bridge.runFor(agent, what); toast.show({ title: say.opened, duration: 15_000 }); };
}

/** One line of what is said of a program, kept once the person says so. What is wrong with it stands below it. */
function Said({ title, note, value, placeholder, onKeep }: { title: string; note: string; value: string; placeholder?: string; onKeep: (value: string) => Promise<string | void> }) {
  const say = useSay().programs, [written, write] = useState(value), [error, fail] = useState<string>(), [busy, work] = useState(false), isNew = written.trim() !== value;
  const keep = async () => { work(true); fail(undefined); try { const kept = await onKeep(written.trim()); if (kept !== undefined) write(kept); } catch (why) { fail((why as Error).message); } finally { work(false); } };
  return <SettingsRow title={title} description={<>{note}{error && <div><InlineMessage tone="danger">{error}</InlineMessage></div>}</>} control={<form onSubmit={event => { event.preventDefault(); if (isNew) void keep(); }}><Row gap={2}><TextField size="sm" aria-label={title} placeholder={placeholder} value={written} onChange={write} />{isNew && <Button size="sm" type="submit" busy={busy}>{say.keep}</Button>}</Row></form>} />;
}
const change = async (agent: string, what: Omit<Parameters<typeof call<"makers.change">>[1], "agent">) => { await call("makers.change", { agent, ...what }); await readMakers(); };

/** Where it is, for one that is not found by itself. Found there, it is among those that can be used at once. */
function Path({ of: { agent, program = "" }, isHere }: { of: Maker; isHere: boolean }) {
  const say = useSay().programs;
  return <Said title={say.program} note={[say.programNote, program && !isHere && say.notThere].filter(Boolean).join("")} value={program} placeholder={agent} onKeep={async path => { await change(agent, { program: path || null }); await readInstalled(); }} />;
}

function Program({ of: maker, newer, checkAgain }: { of: Maker; newer: Newer | undefined; checkAgain: () => void }) {
  const all = useSay(), say = all.programs, { go } = useDesk(), runFor = useRunFor(), proxy = useStore(state => state.settings?.proxy), { agent, name, accounts, args = "", env, signIn } = maker, [open, show] = useState(false), [error, fail] = useState<string>();
  const models = useStore(state => state.models), readings = useStore(state => state.readings), read = readingOf(agent, { models, readings }, all), isAsked = !!readings?.[agent] || !!models[agent];
  const update = async () => {
    fail(undefined);
    if (/^https?:/.test(newer!.command)) return void window.open(newer!.command);
    // Orca runs it without the proxy, and a command line of ours has that.
    if (!newer!.runnable || proxy) return runFor(agent, "update");
    const { ok, output } = await orca<{ ok: boolean; output?: string }>("agentCliUpdate.run", { agent });
    if (ok) checkAgain(); else fail(output || all.talk.failed);
  };
  return <SettingsEntry title={name} mark={<Avatar name={name} letters={name.slice(0, 2)} size="md" kind="agent" decorative />} open={open} onOpenChange={show}
    summary={newer ? say.newer(newer.installedVersion, newer.latestVersion) : signIn?.usesComputer ? say.usesComputer : undefined}
    actions={newer && !newer.message && <Button size="sm" icon="download" action={update}>{say.update}</Button>}>
    {(newer?.message || !!newer?.models?.length) && <SettingsRow title={say.newer(newer.installedVersion, newer.latestVersion)} description={newer.message ?? say.brings(newer.models!.map(({ name }) => name).join(say.comma))} />}
    {accounts ? <SettingsRow title={say.signIn} description={say.inAccounts} control={<Button size="sm" variant="outline" icon="key" onClick={() => go({ to: "settings", section: "accounts" })}>{all.start.manage}</Button>} /> : <>
      {signIn?.line && <SettingsRow title={say.signIn} control={<Row gap={1}><Button size="sm" variant="ghost" icon="refresh" busy={isAsked && read.reading} onClick={() => readModels(agent, true, true)}>{say.check}</Button><Button size="sm" variant="outline" icon="terminal" action={() => runFor(agent, "signIn")}>{say.openLine}</Button></Row>}
        description={<>{[signIn.isApart && !signIn.usesComputer ? say.apart : say.shared, signIn.then && say.then(signIn.then)].filter(Boolean).join("")}{isAsked && !read.reading && <div>{readings?.[agent] ? <InlineMessage tone="warning">{read.note}</InlineMessage> : <InlineMessage tone="success">{say.works(models[agent]?.length ?? 0)}</InlineMessage>}</div>}</>} />}
      <SettingsRow title={say.usesComputer} description={signIn?.isApart ? say.usesComputerNote : say.usesKeysNote} control={<Switch aria-label={say.usesComputer} checked={!!signIn?.usesComputer} onChange={usesComputer => change(agent, { usesComputer })} />} />
    </>}
    {error && <InlineMessage tone="danger">{error}</InlineMessage>}
    <Path of={maker} isHere />
    <Said title={say.args} note={`${say.argsNote}${say.readAgain}`} value={args} onKeep={args => change(agent, { args }).catch((why: Error) => { throw /unclosed quote/i.test(why.message) ? new Error(say.envTroubles["unclosed-quote"]) : why; })} />
    <Said title={say.env} note={`${say.envNote}${say.readAgain}`} value={stringifyAgentDefaultEnvDraft(env ?? {})} onKeep={async line => { const { env, invalidReason } = parseAgentDefaultEnvDraft(line); if (invalidReason) throw new Error(say.envTroubles[invalidReason]); await change(agent, { env }); return stringifyAgentDefaultEnvDraft(env); }} />
  </SettingsEntry>;
}

/** One that is not on this computer, or is and was not found. */
function Away({ of: maker }: { of: Maker }) {
  const say = useSay().programs, runFor = useRunFor(), { agent, name, install, program } = maker, [open, show] = useState(false);
  return <SettingsEntry title={name} mark={<Avatar name={name} letters={name.slice(0, 2)} size="md" kind="agent" decorative />} open={open} onOpenChange={show} summary={program && say.notThere} actions={install && <Button size="sm" variant="outline" icon="terminal" action={() => runFor(agent, "install")}>{say.install}</Button>}>
    {install && <SettingsRow title={say.copy} description={<Text size="sm" mono>{install}</Text>} control={<CopyButton value={install} label={say.copy} />} />}
    <Path of={maker} isHere={false} />
  </SettingsEntry>;
}

export function Programs() {
  const all = useSay(), say = all.programs, makers = useStore(state => state.makers), installed = useInstalled(), isUnread = useStore(state => !!state.isInstalledUnread), [newer, tell] = useState<readonly Newer[] | "unread">(), [round, again] = useState(0), [unfolded, unfold] = useState<boolean>(), here = installed ? makers.filter(({ agent }) => installed.includes(agent)) : [], away = installed ? makers.filter(({ agent }) => !installed.includes(agent)) : [], others = away.filter(({ install }) => !install), asked = here.map(({ agent }) => agent).join();
  useEffect(() => { let gone = false; if (asked) void orca<{ updates: Newer[] }>("agentCliUpdate.check", { agents: asked.split(",") }).then(({ updates }) => updates, () => "unread" as const).then(updates => { if (!gone) tell(updates); }); return () => { gone = true; }; }, [asked, round]);
  if (!installed) return isUnread ? <Row gap={3}><InlineMessage tone="danger">{say.unread}</InlineMessage><Button size="sm" icon="refresh" action={readInstalled}>{all.run.again}</Button></Row> : <Loading />;
  return <Stack gap={8}>
    {here.length ? <SettingsPart title={say.here} actions={<Button size="sm" variant="ghost" icon="refresh" busy={!newer} onClick={() => { tell(undefined); again(round + 1); }}>{say.look}</Button>}>{newer === "unread" && <InlineMessage tone="warning">{say.unlooked}</InlineMessage>}<SettingsRows label={say.here}>{here.map(one => <Program key={one.agent} of={one} newer={newer === "unread" ? undefined : newer?.find(({ agent }) => agent === one.agent)} checkAgain={() => again(round + 1)} />)}</SettingsRows></SettingsPart> : <InlineMessage tone="warning">{say.nothing}</InlineMessage>}
    {away.length > 0 && <SettingsRows><SettingsEntry title={say.away(away.length)} open={unfolded ?? !here.length} onOpenChange={unfold}><SettingsRows label={say.away(away.length)}>
      {away.map(one => <Away key={one.agent} of={one} />)}
    </SettingsRows>{others.length > 0 && <Text as="p" size="sm" tone="subtle" className="below">{say.noLine(others.map(({ name }) => name).join(say.comma))}</Text>}</SettingsEntry></SettingsRows>}
  </Stack>;
}
