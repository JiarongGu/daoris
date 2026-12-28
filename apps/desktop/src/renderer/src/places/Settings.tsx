// The person's own window, and who works here on what. Their accounts have a page of their own in here.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Field, Segmented, Select, Switch, TextArea, TextField } from "@daoris/ui/forms";
import { Button, Empty, InlineMessage, Row, Stack, Text, useTheme } from "@daoris/ui/foundation";
import { ParticipantMark } from "@daoris/ui/conversation";
import { ConfirmDialog } from "@daoris/ui/navigation";
import { SettingsDraft, SettingsEntry, SettingsPart, SettingsRow, SettingsRows, SettingsShell } from "@daoris/ui/preferences";
import { lapsedIn } from "../core/accounts.ts";
import { startWith, useDesk, usualMaker } from "../core/desk.ts";
import { changeOf, useChanges, useKept } from "../core/kept.ts";
import { agentOf, usePeople } from "../core/people.ts";
import { choicesOf, mayOf, modesOf, readingOf } from "../core/running.ts";
import { bridge, call, changeSettings, letRest, now, orca, readCompanions, readInstalled, readModels, readProjects, readSettings, setCompanion, useStore, type Companion, type Project, type State } from "../core/store.ts";
import { useSay, type Say } from "../core/words.ts";
import { useDone } from "../parts/Done.tsx";
import { useUnsent } from "../core/before.ts";
import { Before } from "../parts/Before.tsx";
import { branchName } from "../core/copies.ts";
import { Copies } from "../parts/Copies.tsx";
import { Fresh } from "../parts/Fresh.tsx";
import { Equipped, Unasked } from "../parts/Habits.tsx";
import { Learned } from "../parts/Learned.tsx";
import { MemoryFile } from "../parts/Nights.tsx";
import { PluginsOf, usePluginsOf } from "../parts/Plugin.tsx";
import { FacePicker } from "../parts/Somebody.tsx";
import { normalizeProxyUrl } from "@daoris/refs/orca-tools";
import { brokenIn } from "../core/plugins.ts";
import { Accounts } from "./Accounts.tsx";
import { Plugins } from "./Plugins.tsx";
import { Programs } from "./Programs.tsx";
import { Tools } from "./Tools.tsx";
import { Usage } from "./Usage.tsx";

const modes = ["ask", "accept-edits", "auto", "full-access"] as const, arrangements = ["usual", "free", "turns"] as const;

/** Whoever cannot reach the makers directly says through what. */
function Proxy() {
  const say = useSay(), words = say.settings, proxy = useStore(state => state.settings!.proxy), [written, write] = useState(proxy), [error, fail] = useState<string>(), [busy, work] = useState(false), isNew = written.trim() !== proxy;
  const save = async () => { const checked = normalizeProxyUrl(written); if (!checked.ok) return fail(words.proxyTroubles[checked.code]); work(true); fail(undefined); try { await changeSettings({ proxy: checked.value }); write(checked.value); } catch (why) { fail((why as Error).message); } finally { work(false); } };
  return <SettingsRow title={words.proxy} description={<>{words.proxyNote}{error && <div><InlineMessage tone="danger">{error}</InlineMessage></div>}</>} control={<form onSubmit={event => { event.preventDefault(); if (isNew) void save(); }}><Row gap={2}><TextField size="sm" aria-label={words.proxy} placeholder="http://127.0.0.1:7890" value={written} onChange={write} />{isNew && <Button size="sm" type="submit" busy={busy}>{say.programs.keep}</Button>}</Row></form>} />;
}

function General() {
  const all = useSay(), say = all.settings, { permissions, arrangement, visuals } = useStore(state => state.settings!), { mode, density, textSize, set } = useTheme(), [language, speak] = useKept("language"), [tells, tell] = useKept("tells"), [awake, stayAwake] = useKept("awake"), [stays, stay] = useKept("stays"), [sendKey, sendBy] = useKept("sendKey");
  return <Stack gap={8}>
    <SettingsPart title={say.look}><SettingsRows label={say.look}>
      <SettingsRow title={say.language} control={<Segmented size="sm" aria-label={say.language} value={language} onChange={speak} options={[{ value: "system", label: say.system }, { value: "en", label: "English" }, { value: "zh-CN", label: "简体中文" }]} />} />
      <SettingsRow title={say.theme} control={<Segmented size="sm" aria-label={say.theme} value={mode} onChange={mode => set({ mode })} options={[{ value: "system", label: say.system }, { value: "light", label: say.light }, { value: "dark", label: say.dark }]} />} />
      <SettingsRow title={say.density} control={<Segmented size="sm" aria-label={say.density} value={density} onChange={density => set({ density })} options={[{ value: "comfortable", label: say.comfortable }, { value: "compact", label: say.compact }]} />} />
      <SettingsRow title={say.textSize} control={<Segmented size="sm" aria-label={say.textSize} value={textSize} onChange={textSize => set({ textSize })} options={[{ value: "sm", label: say.small }, { value: "md", label: say.medium }, { value: "lg", label: say.large }]} />} />
    </SettingsRows></SettingsPart>
    <SettingsPart title={say.work}><SettingsRows label={say.work}>
      <SettingsRow title={say.may} description={say.mayNote} control={<Select aria-label={say.may} size="sm" listWidth={260} value={permissions} options={modes.map(id => ({ value: id, label: all.cast.permissions[id]![0], description: all.cast.permissions[id]![1] }))} onChange={permissions => { if (permissions) void changeSettings({ permissions }); }} />} />
      <SettingsRow title={say.visuals} description={say.visualsNote} control={<Switch aria-label={say.visuals} checked={visuals} onChange={visuals => changeSettings({ visuals })} />} />
      <SettingsRow title={say.arrange} description={say.arrangeNote} control={<Select aria-label={say.arrange} size="sm" listWidth={260} value={arrangement} options={arrangements.map(id => ({ value: id, label: say.arrangements[id]![0], description: say.arrangements[id]![1] }))} onChange={arrangement => { if (arrangement) void changeSettings({ arrangement }); }} />} />
    </SettingsRows></SettingsPart>
    <SettingsPart title={say.writing}><SettingsRows label={say.writing}>
      <SettingsRow title={all.box.sendKey} description={all.box.sendKeyNote} control={<Segmented size="sm" aria-label={all.box.sendKey} value={sendKey} onChange={sendBy} options={(["enter", "mod+enter"] as const).map(value => ({ value, label: all.box.sendKeys[value] }))} />} />
    </SettingsRows></SettingsPart>
    <SettingsPart title={say.reach}><SettingsRows label={say.reach}><Proxy /></SettingsRows></SettingsPart>
    <SettingsPart title={say.away}><SettingsRows label={say.away}>
      <SettingsRow title={say.awake} control={<Switch aria-label={say.awake} checked={awake} onChange={stayAwake} />} />
      <SettingsRow title={say.stays} description={say.staysNote} control={<Switch aria-label={say.stays} checked={stays} onChange={stay} />} />
    </SettingsRows></SettingsPart>
    <SettingsPart title={say.alerts} description={say.alertsNote} actions={<Button size="sm" variant="ghost" icon="bell" onClick={() => new Notification(all.name, { body: say.tried })}>{say.tryIt}</Button>}><SettingsRows label={say.alerts}>
      <SettingsRow title={say.tellsNeeds} control={<Switch aria-label={say.tellsNeeds} checked={tells.needs} onChange={needs => tell({ ...tells, needs })} />} />
      <SettingsRow title={say.tellsDone} control={<Switch aria-label={say.tellsDone} checked={tells.done} onChange={done => tell({ ...tells, done })} />} />
    </SettingsRows></SettingsPart>
  </Stack>;
}

/** What can be set and where, by the words it goes by there and those of its choices, to be looked for. */
export function settingsIn(say: Say, { plugins, companions }: Pick<State, "plugins" | "companions">): readonly { section: string; page: string; title: string; more: readonly string[]; /** Whose it is, where that is one companion's. */ id?: string }[] {
  const { settings: words, cast, box, habits } = say, general = ([title, ...more]: string[]) => ({ section: "general", page: words.general, title: title!, more }), page = (section: string, title: string, ...more: string[]) => ({ section, page: title, title, more });
  return [
    ...[[words.language, "English", "简体中文"], [words.theme, words.light, words.dark], [words.density, words.comfortable, words.compact], [words.textSize, words.small, words.medium, words.large], [words.may, words.mayNote, ...modes.flatMap(id => cast.permissions[id]!)], [words.visuals, words.visualsNote], [words.arrange, ...arrangements.flatMap(id => words.arrangements[id]!)], [box.sendKey, ...Object.values(box.sendKeys)], [words.proxy, words.proxyNote], [words.awake], [words.stays, words.staysNote], [words.alerts, words.tellsNeeds, words.tellsDone]].map(general),
    page("accounts", words.accounts, words.accountsNote), page("programs", say.programs.title, say.programs.note), page("usage", words.usage, words.usageNote), page("companions", words.companions, words.companionsNote), page("projects", words.projects, words.projectsNote, cast.rules, cast.memory), page("tools", say.tools.title, say.tools.note), page("plugins", say.plugins.title, say.plugins.note, ...plugins.flatMap(({ name, does }) => [say.said(name), say.said(does)])),
    ...companions.flatMap(({ id, name }) => [[cast.remembers, habits.keptIn], [cast.unasked, habits.looks, habits.nights], [cast.equipped, habits.skills, habits.tools], [cast.leave, cast.permission, cast.rests, cast.quiet, cast.listens]].map(([title, ...more]) => ({ section: "companions", id, page: name, title: title!, more }))),
  ];
}

type Draft = Pick<Companion, "name" | "nature" | "maker" | "model" | "effort" | "face">;
const partOf = ({ name, nature, maker, model, effort, face }: Draft): Draft => ({ name, nature, maker, model, effort, face });
/** Those of them that were changed, as they are said to the host. */
const sentOf = <What extends object>(draft: What, mine: readonly (keyof What)[]) => Object.fromEntries(mine.map(key => [key, draft[key] ?? null])) as { [Name in keyof What]?: What[Name] };

/** What of a form somebody else has changed since the person began to. They see what it is now before theirs takes its place. */
function useMeanwhile<What extends object>(id: string, now: What, others: readonly (keyof What)[], named: { [Name in keyof What]?: [label: string, value?: string] }) {
  const say = useSay().settings;
  return others.length ? { blocked: say.lookFirst, conflict: { title: say.meanwhile, now: others.map(key => { const [label, value = String(now[key] ?? "")] = named[key] ?? [String(key)]; return others.length > 1 ? `${label}\n${value}` : value; }).join("\n\n"), onKeep: () => changeOf.mine(id, now) } } : {};
}

/** Who one of them is. What was changed is saved at once, and nothing else: they change their nature themselves too. That is what most people come for, and all that
 *  is asked of somebody new. */
function CompanionForm({ was, part, done }: { was?: Companion | undefined; /** What else of theirs the person came for. */ part?: string | undefined; done: () => void }) {
  const all = useSay(), say = all.cast, { go } = useDesk(), makers = useStore(state => state.makers), models = useStore(state => state.models), readings = useStore(state => state.readings), [blank] = useState((): Draft => ({ name: "", nature: "", maker: usualMaker(), model: undefined, effort: undefined, face: undefined }));
  const id = `companion/${was?.id ?? "new"}`, is = was ? partOf(was) : blank, { draft, mine, others } = useChanges(id, is), set = (next: Partial<Draft>) => changeOf.set(id, is, next), [busy, work] = useState(false), [error, fail] = useState<string>();
  const dirty = mine.length > 0, read = readingOf(draft.maker, { models, readings }, all), named = (id: string) => makers.find(({ agent }) => agent === id)?.name ?? id;
  const meanwhile = useMeanwhile(id, is, was ? others : [], { name: [say.name], nature: [say.nature], maker: [say.maker, named(is.maker)], model: [say.model, is.model ?? say.modelDefault], face: [say.face, ""] });
  useEffect(() => readModels(draft.maker, true), [draft.maker]);
  // One can have been installed meanwhile.
  useEffect(() => void readInstalled().catch(() => {}), []);
  const installed = useStore(state => state.installed), isHere = ({ agent }: { agent: string }) => !installed || installed.includes(agent);
  const save = async () => {
    work(true);
    fail(undefined);
    // Asked now: once there is one, Orca says so before it answers whoever added it.
    const isFirst = !was && !now().companions.length, sent = sentOf(draft, mine), { name, face, ...said } = was ? sent : draft, own = { ...said, ...face && { face } };
    try {
      if (was) await call("companion.change", { id: was.id, ...own, ...name !== undefined && { name: name.trim() } });
      const added = was ? undefined : await call("companion.add", { ...own, name: name!.trim() });
      await readCompanions();
      changeOf.saved(id, sent);
      if (!was) done();
      // With the first of all what comes next is to say something to them.
      if (added && isFirst) { startWith({ people: [added.id] }); go({ to: "start" }); }
    } catch (why) { fail((why as Error).message); } finally { work(false); }
  };
  return <>
    <SettingsDraft standing={!!was} dirty={dirty} busy={busy} blocked={!draft.name.trim() ? say.needsName : undefined} {...meanwhile} onSave={() => void save()} onDiscard={() => { changeOf.drop(id); if (!was || !dirty) done(); }}><Stack gap={4}>
      <Row gap={5} align="end"><Field className="grows" label={say.name}><TextField value={draft.name} onChange={name => set({ name })} /></Field><FacePicker who={{ id: `companion/${was?.id ?? ""}`, name: draft.name || " " }} face={draft.face} onChange={face => set({ face })} /></Row>
      <Field label={say.nature} description={say.natureHelp}><TextArea minRows={3} maxRows={20} value={draft.nature} onChange={nature => set({ nature })} /></Field>
      <Row gap={4} align="start" className="halves"><Field label={say.maker}><Select value={draft.maker} onChange={maker => { if (maker) set({ maker, model: undefined, effort: undefined }); }} options={makers.toSorted((one, other) => Number(isHere(other)) - Number(isHere(one))).map(one => ({ value: one.agent, label: one.name, ...!isHere(one) && { description: say.notHere } }))} /></Field>
      <Field label={say.model} {...{ [read.reading ? "help" : "warning"]: read.note }} actions={!read.reading && !!read.note && <Button size="xs" variant="ghost" icon="refresh" onClick={read.onRetry}>{all.run.again}</Button>}><Select clearable placeholder={say.modelDefault} value={draft.model ?? null} onChange={model => set({ model: model ?? undefined })} options={choicesOf(draft.maker, models[draft.maker], draft.model, all).map(({ id, label, description }) => ({ value: id, label, description }))} /></Field></Row>
      {error && <InlineMessage tone="danger">{error}</InlineMessage>}
    </Stack></SettingsDraft>
    {was && <Theirs of={was} part={part} done={done} />}
  </>;
}

/** What few people ever come for takes a line that says how it stands, and opens where it is. All that is in there holds as soon as it is changed. */
function useFolds(first: readonly string[] = []) {
  const [open, turn] = useState(first), show = (title: string) => turn(open => open.includes(title) ? open : [...open, title]);
  return { show, fold: (title: string, summary: string, children: ReactNode) => <SettingsEntry title={title} summary={summary} open={open.includes(title)} onOpenChange={on => on ? show(title) : turn(open.filter(one => one !== title))}>{children}</SettingsEntry> };
}

/** The last line of one: how to have them here no more. */
const Away = ({ title, note, onAsk }: { title: string; note: string; onAsk: () => void }) => <SettingsRow title={title} description={note} control={<Button size="sm" variant="ghost" tone="danger" onClick={onAsk}>{useSay().remove.action}</Button>} />;

/** What else is theirs. */
function Theirs({ of: was, part, done }: { of: Companion; part: string | undefined; done: () => void }) {
  const all = useSay(), say = all.cast, { id, name, rests, isQuiet, memory, isMemoryGone } = was, its = usePluginsOf(was), everybody = useStore(state => state.settings!.permissions), makers = useStore(state => state.makers), hears = useStore(state => state.settings!.listens[id]), [removing, ask] = useState(false);
  // What a plugin wants of the person is before them at once.
  const { fold, show } = useFolds([...part ? [part] : [], ...its.some(({ rows, sheet }) => sheet || rows.some(({ isWrong }) => isWrong)) ? [all.plugins.title] : []]);
  useEffect(() => { if (part) show(part); }, [part]);
  const talks = useStore(state => state.rooms.filter(({ group, last, helps, seats }) => !group && last && (helps?.companion === id || seats.some(({ companion }) => companion === id))).length), times = useStore(state => state.times.filter(({ bot }) => bot && bot.botId === id).length);
  const maker = makers.find(({ agent }) => agent === was.maker), isNever = !!maker && !maker.permissions.length, called = (id: string) => say.permissions[id]?.[0] ?? id, asAll = say.asEverybody(called(everybody)), may = isNever || was.permissions !== undefined ? mayOf(maker, was.permissions) : null;
  return <>
    <SettingsRows label={name}>
      {fold(say.remembers, isMemoryGone ? say.memoryGone : memory ? say.inFile : say.remembersNote, <>{!isMemoryGone && <div className="below"><Learned whose={{ is: "companion", id, name }} /></div>}<MemoryFile of={was} /></>)}
      {fold(say.unasked, say.does(!!was.lookAround?.on, was.dreams), <Unasked of={was} />)}
      {fold(say.equipped, say.equippedNote, <Equipped of={was} />)}
      {fold(say.leave, [may === null ? asAll : called(may), rests && say.rests, isQuiet && say.quiet, !!hears?.length && say.listens].filter(Boolean).join(" · "), <>
        <SettingsRow title={say.permission} description={isNever ? say.never : undefined} control={<Select aria-label={say.permission} size="sm" listWidth={260} clearable={!isNever} disabled={isNever} placeholder={asAll} value={may} onChange={async permissions => { await call("companion.change", { id, permissions }); await readCompanions(); }} options={modesOf(maker).map(id => ({ value: id, label: called(id), description: say.permissions[id]?.[1] }))} />} />
        <SettingsRow title={say.rests} description={say.restsHelp} control={<Switch aria-label={say.rests} checked={rests} onChange={on => letRest(id, on)} />} />
        <SettingsRow title={say.quiet} description={say.quietHelp} control={<Switch aria-label={say.quiet} checked={isQuiet} onChange={on => setCompanion(id, { notifications: { needsPermission: !on, taskComplete: !on, couldNotFinish: !on } })} />} />
        <Listens whose={id} />
      </>)}
      {its.length > 0 && fold(all.plugins.title, its.map(({ name }) => all.said(name)).join(all.habits.comma), <Stack className="below" gap={5}><PluginsOf its={its} /></Stack>)}
      <Away title={say.away} note={say.awayNote} onAsk={() => ask(true)} />
    </SettingsRows>
    <ConfirmDialog open={removing} onOpenChange={ask} tone="danger" title={all.remove.ask(name)} description={all.remove.note(talks, times)} confirmLabel={all.remove.action} onConfirm={async () => { await call("companion.remove", { companion: id }); await readCompanions(); done(); }}>
      {!rests && <Row gap={2}><Text size="sm" tone="subtle">{all.remove.orRest}</Text><Button size="sm" variant="outline" icon="moon" action={async () => { await letRest(id, true); ask(false); }}>{all.members.rest}</Button></Row>}
    </ConfirmDialog>
  </>;
}

/** Whether they hear what is said where they are not: everywhere, or in some rooms. */
function Listens({ whose: companion }: { whose: string }) {
  const say = useSay().cast, to = useStore(state => state.settings!.listens[companion]) ?? [], groups = useStore(state => state.groups).filter(({ members }) => !members.some(({ botId }) => botId === companion)), listen = async (to: "all" | string[]) => { await call("companion.listens", { companion, to }); await readSettings(); };
  return <SettingsRow title={say.listens} description={say.listensHelp}>
    <Switch side label={say.listensAll} checked={to === "all"} onChange={on => listen(on ? "all" : [])} />
    {to !== "all" && groups.map(({ id, name }) => <Switch key={id} side label={name} checked={to.includes(id)} onChange={on => listen(on ? [...to, id] : to.filter(one => one !== id))} />)}
  </SettingsRow>;
}

function Companions({ open, part }: { open: string | undefined; part: string | undefined }) {
  const { people: say, members } = useSay(), people = usePeople(), companions = useStore(state => state.companions), { at, go } = useDesk(), show = (id?: string) => { if (at.to === "settings") go({ ...at, id }); };
  return <Stack gap={4}>
    {open === "new" && <SettingsRows label={say.addCompanion}><SettingsEntry title={say.addCompanion} open onOpenChange={() => show()}><CompanionForm done={() => show()} /></SettingsEntry></SettingsRows>}
    {companions.length > 0 && <SettingsRows label={say.addCompanion}>{companions.map(one => <SettingsEntry key={one.id} title={one.name} mark={<ParticipantMark who={people.companion(one)} size="md" />} summary={[one.nature.split("\n")[0], agentOf(people.companion(one))].filter(Boolean).join(" · ")} open={open === one.id} onOpenChange={on => show(on ? one.id : undefined)}><CompanionForm was={one} part={part} done={() => show()} /></SettingsEntry>)}</SettingsRows>}
    {!companions.length && open !== "new" && <Empty title={members.none} description={members.noneNote} art="chat" />}
  </Stack>;
}

/** The branches a copy can begin from, and the one it does where nobody says. */
function useBases({ id, kind }: Project) {
  const [found, set] = useState<{ usual?: string | undefined; refs: readonly string[] }>({ refs: [] });
  useEffect(() => { if (kind === "git") void Promise.all([orca<{ defaultBaseRef: string | null }>("repo.baseRefDefault", { repo: `id:${id}` }), orca<{ refs: string[] }>("repo.searchRefs", { repo: `id:${id}`, query: "", limit: 100 })]).then(([{ defaultBaseRef }, { refs }]) => set({ usual: defaultBaseRef ?? undefined, refs }), () => {}); }, [id, kind]);
  return found;
}

/** A project: what it is called and what is wanted of all work there is saved as with a companion, and the rest takes a line each. */
function ProjectForm({ was, done }: { was: Project; done: () => void }) {
  const all = useSay(), say = all.cast, id = `project/${was.id}`, is = { name: was.name, rules: was.rules ?? "" }, { draft, mine, others } = useChanges(id, is), set = (next: Partial<typeof is>) => changeOf.set(id, is, next), meanwhile = useMeanwhile(id, is, others, { name: [say.name], rules: [say.rules] }), [busy, work] = useState(false), [error, fail] = useState<string>(), [removing, ask] = useState(false), { fold } = useFolds(), { error: trouble, done: doing } = useDone(), bases = useBases(was), copies = was.workspaces.filter(({ isMain }) => !isMain).length, dirty = mine.length > 0;
  const save = async () => {
    work(true);
    fail(undefined);
    const sent = sentOf(draft, mine), { name, rules } = sent;
    try { await call("project.change", { project: was.id, ...rules !== undefined && { rules }, ...name !== undefined && { name: name.trim() } }); await readProjects(); changeOf.saved(id, sent); } catch (why) { fail((why as Error).message); } finally { work(false); }
  };
  const put = (what: { memory: Project["memory"] } | { base: string | null }) => doing(async () => { await call("project.change", { project: was.id, ...what }); await readProjects(); })();
  return <>
    <SettingsDraft standing dirty={dirty} busy={busy} blocked={!draft.name.trim() ? say.needsName : undefined} {...meanwhile} onSave={() => void save()} onDiscard={() => { changeOf.drop(id); if (!dirty) done(); }}><Stack gap={4}>
      <Field label={say.name}><TextField value={draft.name} onChange={name => set({ name })} /></Field>
      <Field label={say.rules} description={say.rulesHelp}><TextArea minRows={2} maxRows={20} value={draft.rules} onChange={rules => set({ rules })} /></Field>
      {error && <InlineMessage tone="danger">{error}</InlineMessage>}
    </Stack></SettingsDraft>
    <SettingsRows label={was.name}>
      {fold(say.memory, say.memories[was.memory], <Stack className="below" gap={5}>
        <Stack gap={2}><Segmented aria-label={say.memory} value={was.memory} onChange={memory => put({ memory })} options={(["daoris", "documents", "none"] as const).map(value => ({ value, label: say.memories[value] }))} /><Text as="p" size="sm" tone="subtle">{say.memoryHelp[was.memory]}</Text>{trouble}</Stack>
        {was.memory !== "documents" && <Learned whose={{ is: "project", id: was.id, name: was.name }} isShut={was.memory === "none"} />}
      </Stack>)}
      {was.kind === "git" && fold(all.copies.title, copies ? all.copies.count(copies) : all.copies.none, <>
        <Text as="p" size="sm" tone="subtle" className="below">{all.copies.note}</Text>
        <SettingsRow title={all.copies.base} description={all.copies.baseNote} control={<Select aria-label={all.copies.base} size="sm" listWidth={260} clearable placeholder={all.copies.usual(branchName(bases.usual))} value={was.base ?? null} onChange={base => put({ base: base ?? null })} options={[...new Set([...was.base ? [was.base] : [], ...bases.refs])].map(value => ({ value, label: branchName(value) }))} />}>{trouble}</SettingsRow>
        <Copies project={was} />
      </>)}
      <SettingsRow title={say.folder} control={<Button size="sm" variant="ghost" icon="folderOpen" onClick={() => void bridge.open(was.folder)}>{all.talk.folder}</Button>} />
      <Away title={say.unlist} note={say.unlistNote} onAsk={() => ask(true)} />
      <ConfirmDialog open={removing} onOpenChange={ask} tone="danger" title={all.remove.ask(was.name)} description={all.remove.project} confirmLabel={all.remove.action} onConfirm={async () => { await call("project.remove", { project: was.id }); await readProjects(); done(); }} />
    </SettingsRows>
  </>;
}

function Projects({ open }: { open: string | undefined }) {
  const all = useSay(), { at, go } = useDesk(), projects = useStore(state => state.projects), show = (id?: string) => { if (at.to === "settings") go({ ...at, id }); };
  return <Stack gap={4}>
    {open === "new" && <SettingsRows label={all.fresh.title}><SettingsEntry title={all.fresh.title} open onOpenChange={() => show()}><Fresh done={() => show()} /></SettingsEntry></SettingsRows>}
    {projects.length ? <SettingsRows label={all.settings.projects}>{projects.map(one => <SettingsEntry key={one.id} title={one.name} summary={`${one.folder} · ${one.kind === "git" ? all.overview.git : all.overview.plain}`} open={open === one.id} onOpenChange={on => show(on ? one.id : undefined)}><ProjectForm was={one} done={() => show()} /></SettingsEntry>)}</SettingsRows> : open !== "new" && <Empty title={all.settings.noProjects} description={all.settings.projectsNote} art="folder" />}
  </Stack>;
}

export function Settings({ section = "general", id, account, setting }: { section?: string; id?: string; account?: string; setting?: string }) {
  const say = useSay(), words = say.settings, { go, back, openFolder } = useDesk(), hasCompanions = useStore(state => state.companions.length > 0), hasProjects = useStore(state => state.projects.length > 0), accounts = useStore(state => state.accounts), lapsed = lapsedIn(accounts).length, unsent = useUnsent().length, broken = brokenIn(useStore(state => state.plugins)).length, hasBefore = useStore(state => !!state.settings?.left) || unsent > 0;
  const pages = [
    { id: "general", title: words.general, description: words.generalNote, icon: "sliders" as const }, { id: "accounts", title: words.accounts, description: words.accountsNote, icon: "key" as const, waiting: lapsed, waitingLabel: say.accounts.needsSignIn }, { id: "programs", title: say.programs.title, description: say.programs.note, icon: "terminal" as const }, { id: "usage", title: words.usage, description: words.usageNote, icon: "chart" as const },
    { id: "companions", title: words.companions, description: words.companionsNote, icon: "heart" as const, group: "cast" }, { id: "projects", title: words.projects, description: words.projectsNote, icon: "folder" as const, group: "cast" }, { id: "tools", title: say.tools.title, description: say.tools.note, icon: "plug" as const, group: "cast" }, { id: "plugins", title: say.plugins.title, description: say.plugins.note, icon: "puzzle" as const, group: "cast", waiting: broken, waitingLabel: say.nav.broken(broken) },
    ...hasBefore ? [{ id: "before", title: say.before.kind, description: say.before.pageNote, icon: "archive" as const, group: "cast", waiting: unsent, waitingLabel: say.before.unsent }] : [],
  ];
  const add = () => go({ to: "settings", section, id: "new" }), adds = id !== "new" && (section === "companions" ? <Button size="sm" variant={hasCompanions ? "outline" : "solid"} icon="plus" onClick={add}>{say.people.addCompanion}</Button>
    : section === "projects" && <><Button size="sm" variant="ghost" icon="globe" onClick={add}>{say.fresh.menu}</Button><Button size="sm" variant={hasProjects ? "outline" : "solid"} icon="folderPlus" onClick={openFolder}>{say.menu.folder}</Button></>);
  // The keys begin at the page that is open, and each is read from its top, unless the person came for something on it.
  const shell = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!account && id !== "new" && !setting) (id && shell.current?.querySelector<HTMLElement>("section[data-open] button") || shell.current?.querySelector<HTMLElement>("[role=tab][aria-selected=true]"))?.focus({ preventScroll: !id }); }, []);
  useEffect(() => { if (!account && !setting) shell.current?.scrollIntoView(); }, [section]);
  // Come here for one setting, the person has it before them and the keys on it.
  useEffect(() => {
    const there = setting && [...shell.current?.querySelectorAll<HTMLElement>("h3, .du-preferences-item-title") ?? []].find(one => one.textContent === setting)?.closest<HTMLElement>("article, section");
    if (!there) return;
    // What is higher than half of the window is read from its top.
    there.scrollIntoView({ block: there.offsetHeight > innerHeight / 2 ? "start" : "center" });
    there.querySelector<HTMLElement>("input:not([disabled]), button:not([disabled]), [role=combobox]")?.focus({ preventScroll: true });
  }, [section, id, setting]);
  return <SettingsShell ref={shell} title={words.title} back={{ label: words.back, onBack: () => back ? back() : go({ to: "home" }), keys: "Escape" }} pages={pages} page={section} actions={adds && <Row justify="end" gap={2}>{adds}</Row>} onPageChange={section => go({ to: "settings", section })}>
    {section === "general" ? <General /> : section === "accounts" ? <Accounts account={account} /> : section === "programs" ? <Programs /> : section === "usage" ? <Usage /> : section === "companions" ? <Companions open={id} part={setting} /> : section === "tools" ? <Tools /> : section === "plugins" ? <Plugins open={id} /> : section === "before" ? <Before /> : <Projects open={id} />}
  </SettingsShell>;
}
