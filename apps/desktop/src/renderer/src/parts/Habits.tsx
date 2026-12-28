// What a companion does by themselves, and what they have to do it with: looking around for what waits for the person, dreaming over what they
// remember (see ./Nights.tsx), the skills they wrote for themselves or have from a project, and tools from elsewhere. All of it holds as soon as it is changed.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { LookAround, OwnTool, Skill } from "@daoris/refs/orca";
import { Select, Switch, TextField } from "@daoris/ui/forms";
import { filed, Markdown } from "@daoris/ui/documents";
import { Button, IconButton, Loading, Row, Text, Timestamp, Truncate } from "@daoris/ui/foundation";
import { Dialog, List, useConfirm } from "@daoris/ui/navigation";
import { SettingsRow } from "@daoris/ui/preferences";
import { useDesk } from "../core/desk.ts";
import { keep, kept } from "../core/kept.ts";
import { makerName } from "../core/people.ts";
import { bridge, call, orca, setCompanion, useStore, type Companion } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { useDone } from "./Done.tsx";
import { Nights } from "./Nights.tsx";
import { unbase64 } from "@daoris/documents";

const looks = ["every-4h", "every-2h", "twice-daily", "mornings"] as const;
/** Only their agents are given nothing but leave to read, which looking around needs. */
const looksAround = ["claude", "codex"];

/** Some of what was looked for is written, and kept once the person goes on from there. */
function Written({ value, onKeep, ...field }: { value: string; onKeep: (text: string) => unknown; label: string; placeholder: string }) {
  const [text, write] = useState(value), keep = () => { if (text.trim() !== value) onKeep(text.trim()); };
  return <form className="written" onSubmit={event => { event.preventDefault(); keep(); }} onBlur={keep}><TextField size="sm" aria-label={field.label} placeholder={field.placeholder} value={text} onChange={write} /></form>;
}

function Looks({ of: { id, maker, lookAround, rests } }: { of: Companion }) {
  const all = useSay(), say = all.habits, can = looksAround.includes(maker), makers = useStore(state => state.makers), now: LookAround = { on: false, every: "every-4h", weekdaysOnly: true, focus: "", ...lookAround }, { error, done } = useDone(), set = (change: Partial<LookAround>) => setCompanion(id, { lookAround: change });
  const state = useStore(state => state.looked[id]);
  return <SettingsRow title={say.looks} description={can ? say.looksNote : say.cannot(makerName(makers, maker))} control={<Switch aria-label={say.looks} disabled={!can} checked={can && now.on} onChange={on => set({ on })} />}>
    {can && now.on && <>
      <Row gap={2} className="halves"><Select size="sm" aria-label={say.when} value={now.every} options={looks.map(value => ({ value, label: say.every[value] }))} onChange={every => { if (every) void set({ every }); }} /><Select size="sm" aria-label={say.days} value={now.weekdaysOnly ? "work" : "all"} options={[{ value: "work", label: say.workdays }, { value: "all", label: say.allDays }]} onChange={days => { if (days) void set({ weekdaysOnly: days === "work" }); }} /></Row>
      <Written label={say.focus} placeholder={say.focusHint} value={now.focus} onKeep={focus => set({ focus })} />
      <Row gap={3} justify="between"><Text size="sm" tone="subtle">{state?.running ? say.looking : state?.lastLookedAt ? <>{say.lastLooked} <Timestamp at={state.lastLookedAt} />{state.error && ` · ${state.error}`}</> : say.neverLooked}</Text><Button size="sm" variant="outline" icon="search" busy={!!state?.running} disabled={rests} action={done(() => orca("bots.lookAround.lookNow", { botId: id }))}>{say.lookNow}</Button></Row>
    </>}
    {error}
  </SettingsRow>;
}

type Scanned = { projects: { repoId: string; name: string; skills: { name: string; description: string | null }[] }[]; own: { skillsDir: string; skills: Skill[]; agentOnly: Skill[] } };
function Skills({ of: { id, skills } }: { of: Companion }) {
  const say = useSay().habits, projects = useStore(state => state.projects), ids = projects.map(({ id }) => id).join(), [found, tell] = useState<Scanned>(), [reading, read] = useState<{ skill: Skill; text?: string }>();
  useEffect(() => { let gone = false; void orca<Scanned>("bots.skillProjects.scan", { repoIds: ids.split(",").filter(Boolean), botId: id }).then(found => { if (!gone) tell(found); }, () => {}); return () => { gone = true; }; }, [id, ids]);
  const open = async (skill: Skill) => { read({ skill }); const { base64 } = await call("file.read", { path: `${skill.folder}/SKILL.md` }); read({ skill, text: new TextDecoder().decode(unbase64(base64)).replace(/^---\r?\n[^]*?\r?\n---\r?\n/, "") }); };
  if (!found) return null;
  /** Turned off, it does not come again by itself as they go to work there. */
  const learn = (project: string, on: boolean) => { const { [id]: off = [], ...others } = kept("unlearned"), rest = off.filter(one => one !== project); keep("unlearned", { ...others, [id]: on ? rest : [...rest, project] }); return setCompanion(id, { skillProjects: on ? [...skills, project] : skills.filter(one => one !== project) }); };
  const own = [...found.own.skills, ...found.own.agentOnly], taught = found.projects.filter(({ repoId, skills: has }) => has.length || skills.includes(repoId));
  return <SettingsRow title={say.skills} description={say.skillsNote}>
    {own.length ? <List label={say.skills} activateOnPress onOpen={({ data }) => void open(data!)} items={own.map(one => ({ id: one.folder, label: one.name, description: one.description ?? undefined, data: one }))} actions={({ data }) => <IconButton size="sm" icon="folderOpen" label={say.skillFolder} onClick={() => void bridge.open(data!.folder)} />} /> : <Text as="p" size="sm" tone="subtle">{say.noSkills}</Text>}
    {taught.map(({ repoId, name, skills: has }) => <Switch key={repoId} side label={say.fromProject(name)} description={has.map(({ name }) => name).join(say.comma)} checked={skills.includes(repoId)} onChange={on => learn(repoId, on)} />)}
    <Dialog open={!!reading} width="lg" title={reading?.skill.name ?? ""} description={reading?.skill.description ?? undefined} onOpenChange={() => read(undefined)}>{reading?.text === undefined ? <Loading /> : <Markdown text={reading.text} {...filed} />}</Dialog>
  </SettingsRow>;
}

/** One tool, what it is reached by, and what can be done about it. */
export const ToolLine = ({ name, detail, actions, children }: { name: string; detail: string; actions: ReactNode; children?: ReactNode }) => <Row gap={3} justify="between" className="tool-line"><div><Text as="p" weight="medium">{name}</Text><Text as="p" size="sm" tone="subtle"><Truncate>{detail}</Truncate></Text>{children}</div><Row gap={1}>{actions}</Row></Row>;

function Tools({ of: { id, tools } }: { of: Companion }) {
  const say = useSay(), { go } = useDesk(), [ask, asking] = useConfirm(), shared = useStore(state => state.tools), [own, tell] = useState<readonly OwnTool[]>(), again = useCallback(async () => tell((await orca<{ own: OwnTool[] }>("bots.tools.list", { botId: id })).own), [id]);
  useEffect(() => { void again().catch(() => {}); }, [again, tools]);
  return <SettingsRow title={say.habits.tools} description={say.habits.toolsNote} control={<Button size="sm" variant="ghost" icon="plug" onClick={() => go({ to: "settings", section: "tools" })}>{say.tools.manage}</Button>}>
    <Switch side label={say.habits.shared} description={shared.length ? shared.map(({ name }) => name).join(say.habits.comma) : say.habits.noShared} checked={tools} onChange={enabled => orca("bots.tools.setHostMcpServers", { botId: id, enabled }).then(() => setCompanion(id, {}))} />
    {own?.map(({ name, detail }) => <ToolLine key={name} name={name} detail={detail} actions={<IconButton size="sm" icon="trash" label={say.habits.dropTool(name)} action={async () => { if (!await ask({ tone: "danger", title: say.remove.ask(name), description: say.habits.dropNote, confirmLabel: say.remove.action })) return; await orca("bots.tools.remove", { botId: id, name }); await again(); }} />} />)}
    {asking}
  </SettingsRow>;
}

/** What they do though nobody asked. */
export const Unasked = ({ of }: { of: Companion }) => <><Looks of={of} /><Nights of={of} /></>;
/** What they have to do it with. */
export const Equipped = ({ of }: { of: Companion }) => <><Skills of={of} /><Tools of={of} /></>;
