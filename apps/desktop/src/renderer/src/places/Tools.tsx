// Tools from elsewhere that every agent here can use: each is added once, by its address or by the command that starts it, and signed in to once. The person
// says whose agents have it and in which projects.
import { useEffect, useRef, useState } from "react";
import type { SharedTool, SignInAttempt } from "@daoris/refs/orca";
import { Field, TextArea, TextField } from "@daoris/ui/forms";
import { Button, Empty, InlineMessage, Row, Stack, Surface } from "@daoris/ui/foundation";
import { ConfirmDialog, Menu, MenuButton, type MenuEntryList } from "@daoris/ui/navigation";
import { SettingsPart, SettingsRow, SettingsRows } from "@daoris/ui/preferences";
import { orca, readTools, useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";

/** Those that Orca hands the tools to as it starts them. The others would have to have them written into the person's own files. */
const takers = ["claude", "codex", "opencode", "copilot", "pi", "amp"];
type Trouble = { kind: "sign-in" | "failed" | "unconfirmed"; detail?: string };

function Tool({ of: tool }: { of: SharedTool }) {
  const say = useSay().tools, all = useSay(), { id, name, detail, agentsOff, workspaces, signIn, keyMissing } = tool, makers = useStore(state => state.makers), projects = useStore(state => state.projects), installed = useStore(state => state.installed), [removing, ask] = useState(false), [tried, tell] = useState<{ ok: true } | { why: string }>(), [flow, begin] = useState<string>(), gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  const change = async (method: string, params: object) => { await orca(`mcpServers.${method}`, { id, ...params }); await readTools(); };
  /** The page opens in the person's browser, and comes back to Orca by itself. */
  const enter = async () => {
    tell(undefined);
    try {
      let now = await orca<SignInAttempt>("mcpServers.signIn.start", { id, mode: "routed" });
      begin(now.flowId);
      if (now.state === "waiting") window.open(now.authorizationUrl);
      while (!gone.current && (now.state === "waiting" || now.state === "finishing")) now = await orca<SignInAttempt>("mcpServers.signIn.wait", { flowId: now.flowId, afterRevision: now.revision });
      if (now.state === "failed" && now.code !== "cancelled") tell({ why: say.failures[now.code] ?? say.failures.other! });
    } catch (why) { tell({ why: (why as Error).message }); } finally { begin(undefined); await readTools(); }
  };
  const test = async () => { tell(undefined); try { const { problems } = await orca<{ problems: Record<string, Trouble> }>("mcpServers.problems", { ids: [id] }), found = problems[id]; tell(found ? { why: found.detail || say.troubles[found.kind] } : { ok: true }); } catch (why) { tell({ why: (why as Error).message }); } };
  const has = (project: string) => workspaces.on.includes(project) || workspaces.later && !workspaces.off.includes(project), without = (list: readonly string[], one: string) => list.filter(other => other !== one);
  const put = (project: string) => { const on = !has(project); return change("setWorkspaces", { base: workspaces, workspaces: { later: workspaces.later, on: on && !workspaces.later ? [...without(workspaces.on, project), project] : without(workspaces.on, project), off: !on && workspaces.later ? [...without(workspaces.off, project), project] : without(workspaces.off, project) } }); };
  const whose: MenuEntryList = makers.filter(({ agent }) => takers.includes(agent) && (!installed || installed.includes(agent))).map(({ agent, name }) => ({ id: agent, label: name, checked: !agentsOff.includes(agent), onSelect: () => void change("setAgentEnabled", { agent, enabled: agentsOff.includes(agent) }) }));
  /** All else goes by one switch: work that belongs to no project, and projects that are added later. Those there are stay as they are when it is turned. */
  const elsewhere = () => change("setWorkspaces", { base: workspaces, workspaces: { later: !workspaces.later, on: workspaces.later ? projects.flatMap(({ id }) => has(id) ? id : []) : [], off: workspaces.later ? [] : projects.flatMap(({ id }) => has(id) ? [] : id) } });
  const where: MenuEntryList = [...projects.map(({ id, name }) => ({ id, label: name, checked: has(id), onSelect: () => void put(id) })), ...projects.length ? [{ type: "separator" as const }] : [], { id: "later", label: say.elsewhere, checked: workspaces.later, onSelect: () => void elsewhere() }], count = projects.filter(({ id }) => has(id)).length;
  const isOut = signIn && signIn.state !== "signed-in";
  return <>
    <SettingsRow title={name} description={<>{detail}<div>{keyMissing ? <InlineMessage tone="warning">{say.keyMissing}</InlineMessage> : isOut && !flow ? <InlineMessage tone="warning">{signIn.problem ? say.failures[signIn.problem === "unsupported" ? "unsupported" : "unavailable"] : say.signedOut}</InlineMessage> : flow ? <InlineMessage>{say.waiting}</InlineMessage> : tried && ("ok" in tried ? <InlineMessage tone="success">{say.works}</InlineMessage> : <InlineMessage tone="danger">{tried.why}</InlineMessage>)}</div></>}
      control={<Row gap={1}>
        {flow ? <Button size="sm" variant="ghost" onClick={() => void orca("mcpServers.signIn.cancel", { flowId: flow })}>{all.fresh.leave}</Button> : isOut && <Button size="sm" variant="solid" icon="key" onClick={() => void enter()}>{say.signIn}</Button>}
        <Menu label={say.whose} align="end" trigger={<Button size="sm" variant="ghost" end="chevronDown">{agentsOff.some(one => takers.includes(one)) ? say.some : say.everybody}</Button>} entries={whose} />
        <Menu label={say.where} align="end" trigger={<Button size="sm" variant="ghost" end="chevronDown">{workspaces.later && count === projects.length ? say.allProjects : say.someProjects(count, workspaces.later)}</Button>} entries={where} />
        <MenuButton label={say.more} entries={[{ id: "try", label: say.test, icon: "play", onSelect: () => void test() }, signIn?.state === "signed-in" && { id: "out", label: say.signOut, icon: "logout" as const, onSelect: () => void change("signOut", {}) }, { type: "separator" }, { id: "remove", label: all.remove.action, icon: "trash", danger: true, onSelect: () => ask(true) }]} />
      </Row>} />
    <ConfirmDialog open={removing} onOpenChange={ask} tone="danger" title={all.remove.ask(name)} description={say.removes} confirmLabel={all.remove.action} onConfirm={() => change("remove", {})} />
  </>;
}

export function Tools() {
  const say = useSay().tools, tools = useStore(state => state.tools), [source, paste] = useState(""), [name, call] = useState(""), [busy, work] = useState(false), [error, fail] = useState<string>();
  useEffect(() => { void readTools().catch(() => {}); }, []);
  const add = async () => { work(true); fail(undefined); try { await orca("mcpServers.add", { source: source.trim(), ...name.trim() && { name: name.trim() } }); await readTools(); paste(""); call(""); } catch (why) { fail((why as Error).message); } finally { work(false); } };
  return <Stack gap={8}>
    {tools.length ? <SettingsPart title={say.here}><SettingsRows label={say.here}>{tools.map(one => <Tool key={one.id} of={one} />)}</SettingsRows></SettingsPart> : <Empty title={say.none} description={say.noneNote} art="plug" />}
    <SettingsPart title={say.add} description={say.addNote}><Surface as="form" pad={5} onSubmit={event => { event.preventDefault(); if (source.trim() && !busy) void add(); }}><Stack gap={4}>
      <Field label={say.source}><TextArea minRows={2} maxRows={10} placeholder={say.sourceHint} value={source} onChange={paste} /></Field>
      <Field label={say.name} description={say.nameNote}><TextField value={name} onChange={call} /></Field>
      {error && <InlineMessage tone="danger">{error}</InlineMessage>}
      <Row justify="end"><Button size="sm" variant="solid" type="submit" disabled={!source.trim()} busy={busy}>{say.addIt}</Button></Row>
    </Stack></Surface></SettingsPart>
  </Stack>;
}
