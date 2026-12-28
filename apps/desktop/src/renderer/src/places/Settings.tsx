// The person's own window, and who works here on what. Their accounts have a page of their own in here.
import { useEffect, useRef, useState } from "react";
import { Field, Segmented, Select, Switch, TextArea, TextField } from "@daoris/ui/forms";
import { Button, Empty, InlineMessage, Row, Stack, Text, useTheme } from "@daoris/ui/foundation";
import { ParticipantMark } from "@daoris/ui/conversation";
import { ConfirmDialog } from "@daoris/ui/navigation";
import { SettingsDraft, SettingsEntry, SettingsPart, SettingsRow, SettingsRows, SettingsShell } from "@daoris/ui/preferences";
import { lapsedIn } from "../core/accounts.ts";
import { startWith, useDesk, usualMaker } from "../core/desk.ts";
import { useKept, useUnsaid } from "../core/kept.ts";
import { agentOf, usePeople } from "../core/people.ts";
import { choicesOf, mayOf, modesOf, readingOf } from "../core/running.ts";
import { bridge, call, changeSettings, letRest, now, orca, readCompanions, readInstalled, readModels, readProjects, readSettings, setCompanion, useStore, type Companion, type Project, type State } from "../core/store.ts";
import { useSay, type Say } from "../core/words.ts";
import { useUnsent } from "../core/before.ts";
import { Before } from "../parts/Before.tsx";
import { branchName } from "../core/copies.ts";
import { Copies } from "../parts/Copies.tsx";
import { Fresh } from "../parts/Fresh.tsx";
import { Habits } from "../parts/Habits.tsx";
import { Learned } from "../parts/Learned.tsx";
import { MemoryFile } from "../parts/Nights.tsx";
import { PluginsOf } from "../parts/Plugin.tsx";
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
export function settingsIn(say: Say, plugins: State["plugins"]): readonly { section: string; page: string; title: string; more: readonly string[] }[] {
  const { settings: words, cast, box } = say, general = ([title, ...more]: string[]) => ({ section: "general", page: words.general, title: title!, more }), page = (section: string, title: string, ...more: string[]) => ({ section, page: title, title, more });
  return [
    ...[[words.language, "English", "简体中文"], [words.theme, words.light, words.dark], [words.density, words.comfortable, words.compact], [words.textSize, words.small, words.medium, words.large], [words.may, words.mayNote, ...modes.flatMap(id => cast.permissions[id]!)], [words.visuals, words.visualsNote], [words.arrange, ...arrangements.flatMap(id => words.arrangements[id]!)], [box.sendKey, ...Object.values(box.sendKeys)], [words.proxy, words.proxyNote], [words.awake], [words.stays, words.staysNote], [words.alerts, words.tellsNeeds, words.tellsDone]].map(general),
    page("accounts", words.accounts, words.accountsNote), page("programs", say.programs.title, say.programs.note), page("usage", words.usage, words.usageNote), page("companions", words.companions, words.companionsNote), page("projects", words.projects, words.projectsNote, cast.rules, cast.memory), page("tools", say.tools.title, say.tools.note), page("plugins", say.plugins.title, say.plugins.note, ...plugins.flatMap(({ name, does }) => [say.said(name), say.said(does)])),
  ];
}

type Draft = Pick<Companion, "name" | "nature" | "maker" | "model" | "effort" | "permissions" | "face">;
const partOf = ({ name, nature, maker, model, effort, permissions, face }: Draft): Draft => ({ name, nature, maker, model, effort, permissions, face });

/** One of them while it is written, saved whole. Beside that stands what is theirs already. */
function CompanionForm({ was, done }: { was?: Companion | undefined; done: () => void }) {
  const all = useSay(), say = all.cast, { go } = useDesk(), everybody = useStore(state => state.settings!.permissions), makers = useStore(state => state.makers), models = useStore(state => state.models), readings = useStore(state => state.readings), [before] = useState<Draft>(() => was ? partOf(was) : { name: "", nature: "", maker: usualMaker(), model: undefined, effort: undefined, permissions: undefined, face: undefined });
  const [draft, change] = useUnsaid(`companion/${was?.id ?? "new"}`, before), set = (next: Partial<Draft>) => change({ ...draft, ...next }), [busy, work] = useState(false), [error, fail] = useState<string>(), [removing, ask] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(before), maker = makers.find(({ agent }) => agent === draft.maker), isNever = !!maker && !maker.permissions.length, read = readingOf(draft.maker, { models, readings }, all);
  useEffect(() => readModels(draft.maker, true), [draft.maker]);
  // One can have been installed meanwhile.
  useEffect(() => void readInstalled().catch(() => {}), []);
  const talks = useStore(state => state.rooms.filter(({ group, last, helps, seats }) => !group && last && (helps?.companion !== undefined && helps.companion === was?.id || seats.some(({ companion }) => companion === was?.id))).length), times = useStore(state => state.times.filter(({ bot }) => bot && bot.botId === was?.id).length);
  const installed = useStore(state => state.installed), isHere = ({ agent }: { agent: string }) => !installed || installed.includes(agent);
  const save = async () => {
    work(true);
    fail(undefined);
    // Asked now: once there is one, Orca says so before it answers whoever added it.
    const isFirst = !was && !now().companions.length, { name, nature, maker, model = null, effort = null, permissions = null, face } = draft, said = { nature, maker, model, effort, permissions, ...face !== before.face && face !== undefined && { face } };
    try {
      if (was) await call("companion.change", { id: was.id, ...said, ...name !== before.name && { name: name.trim() } });
      const added = was ? undefined : await call("companion.add", { ...said, name: name.trim() });
      await readCompanions();
      change(undefined);
      done();
      // With the first of all what comes next is to say something to them.
      if (added && isFirst) { startWith({ people: [added.id] }); go({ to: "start" }); }
    } catch (why) { fail((why as Error).message); } finally { work(false); }
  };
  return <Stack gap={5}>
    <SettingsDraft dirty={dirty} busy={busy} blocked={!draft.name.trim() ? say.needsName : !dirty && was ? "" : undefined} onSave={() => void save()} onDiscard={() => { change(undefined); done(); }}><Stack gap={4}>
      <Field label={say.name}><TextField value={draft.name} onChange={name => set({ name })} /></Field>
      <Field label={say.face} group><FacePicker who={{ id: `companion/${was?.id ?? ""}`, name: draft.name || " " }} face={draft.face} onChange={face => set({ face })} /></Field>
      <Field label={say.nature} description={say.natureHelp}><TextArea minRows={4} maxRows={20} value={draft.nature} onChange={nature => set({ nature })} /></Field>
      <Field label={say.maker}><Select value={draft.maker} onChange={maker => { if (maker) set({ maker, model: undefined, effort: undefined }); }} options={makers.toSorted((one, other) => Number(isHere(other)) - Number(isHere(one))).map(one => ({ value: one.agent, label: one.name, ...!isHere(one) && { description: say.notHere } }))} /></Field>
      <Field label={say.model} {...{ [read.reading ? "help" : "warning"]: read.note }} actions={<Button size="xs" variant="ghost" icon="refresh" busy={read.reading} onClick={read.onRetry}>{all.run.again}</Button>}><Select clearable placeholder={say.modelDefault} value={draft.model ?? null} onChange={model => set({ model: model ?? undefined })} options={choicesOf(draft.maker, models[draft.maker], draft.model, all).map(({ id, label, description }) => ({ value: id, label, description }))} /></Field>
      <Field label={say.permission} help={isNever ? say.never : undefined}><Select clearable={!isNever} disabled={isNever} placeholder={say.asEverybody(say.permissions[everybody]?.[0] ?? everybody)} value={isNever || draft.permissions !== undefined ? mayOf(maker, draft.permissions) : null} onChange={permissions => set({ permissions: permissions ?? undefined })} options={modesOf(maker).map(id => ({ value: id, label: say.permissions[id]?.[0] ?? id, description: say.permissions[id]?.[1] }))} /></Field>
      {error && <InlineMessage tone="danger">{error}</InlineMessage>}
    </Stack></SettingsDraft>
    {was && <Stack className="below" gap={5}>
      <Stack gap={5}>
        <Switch side label={say.rests} description={say.restsHelp} checked={was.rests} onChange={on => letRest(was.id, on)} />
        <Switch side label={say.quiet} description={say.quietHelp} checked={was.isQuiet} onChange={on => setCompanion(was.id, { notifications: { needsPermission: !on, taskComplete: !on, couldNotFinish: !on } })} />
      </Stack>
      <PluginsOf of={was} />
      <Habits of={was} />
      <Listens whose={was.id} />
      <MemoryFile of={was} />
      {!was.isMemoryGone && <Learned whose={{ is: "companion", id: was.id, name: was.name }} />}
      <Row justify="end"><Button size="sm" variant="ghost" tone="danger" icon="trash" onClick={() => ask(true)}>{all.remove.action}</Button></Row>
      <ConfirmDialog open={removing} onOpenChange={ask} tone="danger" title={all.remove.ask(was.name)} description={all.remove.note(talks, times)} confirmLabel={all.remove.action} onConfirm={async () => { await call("companion.remove", { companion: was.id }); await readCompanions(); done(); }}>
        {!was.rests && <Row gap={2}><Text size="sm" tone="subtle">{all.remove.orRest}</Text><Button size="sm" variant="outline" icon="moon" action={async () => { await letRest(was.id, true); ask(false); }}>{all.members.rest}</Button></Row>}
      </ConfirmDialog>
    </Stack>}
  </Stack>;
}

/** Whether they hear what is said where they are not: everywhere, or in some rooms. */
function Listens({ whose: companion }: { whose: string }) {
  const say = useSay().cast, to = useStore(state => state.settings!.listens[companion]) ?? [], groups = useStore(state => state.groups).filter(({ members }) => !members.some(({ botId }) => botId === companion)), listen = async (to: "all" | string[]) => { await call("companion.listens", { companion, to }); await readSettings(); };
  return <Field label={say.listens} description={say.listensHelp} group><Stack gap={2}>
    <Switch side label={say.listensAll} checked={to === "all"} onChange={on => listen(on ? "all" : [])} />
    {to !== "all" && groups.map(({ id, name }) => <Switch key={id} side label={name} checked={to.includes(id)} onChange={on => listen(on ? [...to, id] : to.filter(one => one !== id))} />)}
  </Stack></Field>;
}

function Companions({ open }: { open: string | undefined }) {
  const { people: say, members } = useSay(), people = usePeople(), companions = useStore(state => state.companions), { at, go } = useDesk(), show = (id?: string) => { if (at.to === "settings") go({ ...at, id }); };
  return <Stack gap={4}>
    {open !== "new" && <Row justify="end"><Button size="sm" variant={companions.length ? "outline" : "solid"} icon="plus" onClick={() => show("new")}>{say.addCompanion}</Button></Row>}
    {open === "new" && <SettingsRows label={say.addCompanion}><SettingsEntry title={say.addCompanion} open onOpenChange={() => show()}><CompanionForm done={() => show()} /></SettingsEntry></SettingsRows>}
    {companions.length > 0 && <SettingsRows label={say.addCompanion}>{companions.map(one => <SettingsEntry key={one.id} title={one.name} mark={<ParticipantMark who={people.companion(one)} size="md" />} summary={[one.nature.split("\n")[0], agentOf(people.companion(one))].filter(Boolean).join(" · ")} open={open === one.id} onOpenChange={on => show(on ? one.id : undefined)}><CompanionForm was={one} done={() => show()} /></SettingsEntry>)}</SettingsRows>}
    {!companions.length && open !== "new" && <Empty title={members.none} description={members.noneNote} art="chat" />}
  </Stack>;
}

/** The branches a copy can begin from, and the one it does where nobody says. */
function useBases({ id, kind }: Project) {
  const [found, set] = useState<{ usual?: string | undefined; refs: readonly string[] }>({ refs: [] });
  useEffect(() => { if (kind === "git") void Promise.all([orca<{ defaultBaseRef: string | null }>("repo.baseRefDefault", { repo: `id:${id}` }), orca<{ refs: string[] }>("repo.searchRefs", { repo: `id:${id}`, query: "", limit: 100 })]).then(([{ defaultBaseRef }, { refs }]) => set({ usual: defaultBaseRef ?? undefined, refs }), () => {}); }, [id, kind]);
  return found;
}

/** A project while it is written, saved whole. Where what is learned there is kept is the person's to say, and what is kept here stands below. */
function ProjectForm({ was, done }: { was: Project; done: () => void }) {
  const all = useSay(), say = all.cast, [before] = useState(() => ({ name: was.name, rules: was.rules ?? "", memory: was.memory, base: was.base ?? null })), [draft, change] = useUnsaid(`project/${was.id}`, before), set = (next: Partial<typeof before>) => change({ ...draft, ...next }), [busy, work] = useState(false), [error, fail] = useState<string>(), [removing, ask] = useState(false), isGit = was.kind === "git", bases = useBases(was);
  const save = async () => {
    work(true);
    fail(undefined);
    try { await call("project.change", { project: was.id, rules: draft.rules, memory: draft.memory, ...draft.base !== before.base && { base: draft.base }, ...draft.name !== before.name && { name: draft.name.trim() } }); await readProjects(); change(undefined); done(); } catch (why) { fail((why as Error).message); } finally { work(false); }
  };
  return <Stack gap={5}>
    <SettingsDraft dirty={JSON.stringify(draft) !== JSON.stringify(before)} busy={busy} blocked={!draft.name.trim() ? say.needsName : undefined} onSave={() => void save()} onDiscard={() => { change(undefined); done(); }}><Stack gap={4}>
      <Field label={say.name}><TextField value={draft.name} onChange={name => set({ name })} /></Field>
      <Field label={say.rules} description={say.rulesHelp}><TextArea minRows={2} maxRows={20} value={draft.rules} onChange={rules => set({ rules })} /></Field>
      <Field label={say.memory} help={say.memoryHelp[draft.memory]}><Segmented aria-label={say.memory} value={draft.memory} onChange={memory => set({ memory })} options={(["daoris", "documents", "none"] as const).map(value => ({ value, label: say.memories[value] }))} /></Field>
      {isGit && <Field label={all.copies.base} description={all.copies.baseNote}><Select clearable placeholder={all.copies.usual(branchName(bases.usual))} value={draft.base} onChange={base => set({ base: base ?? null })} options={[...new Set([...draft.base ? [draft.base] : [], ...bases.refs])].map(value => ({ value, label: branchName(value) }))} /></Field>}
      {error && <InlineMessage tone="danger">{error}</InlineMessage>}
    </Stack></SettingsDraft>
    <Stack className="below" gap={5}>
      {isGit && <Copies project={was} />}
      {was.memory === "daoris" && <Learned whose={{ is: "project", id: was.id, name: was.name }} />}
      <Row justify="end"><Button size="sm" variant="ghost" icon="folderOpen" onClick={() => void bridge.open(was.folder)}>{all.talk.folder}</Button><Button size="sm" variant="ghost" tone="danger" icon="trash" onClick={() => ask(true)}>{all.remove.action}</Button></Row>
      <ConfirmDialog open={removing} onOpenChange={ask} tone="danger" title={all.remove.ask(was.name)} description={all.remove.project} confirmLabel={all.remove.action} onConfirm={async () => { await call("project.remove", { project: was.id }); await readProjects(); done(); }} />
    </Stack>
  </Stack>;
}

function Projects({ open }: { open: string | undefined }) {
  const all = useSay(), { at, go, openFolder } = useDesk(), projects = useStore(state => state.projects), show = (id?: string) => { if (at.to === "settings") go({ ...at, id }); };
  return <Stack gap={4}>
    {open !== "new" && <Row justify="end" gap={2}><Button size="sm" variant="ghost" icon="globe" onClick={() => show("new")}>{all.fresh.menu}</Button><Button size="sm" variant={projects.length ? "outline" : "solid"} icon="folderPlus" onClick={openFolder}>{all.menu.folder}</Button></Row>}
    {open === "new" && <SettingsRows label={all.fresh.title}><SettingsEntry title={all.fresh.title} open onOpenChange={() => show()}><Fresh done={() => show()} /></SettingsEntry></SettingsRows>}
    {projects.length ? <SettingsRows label={all.settings.projects}>{projects.map(one => <SettingsEntry key={one.id} title={one.name} summary={`${one.folder} · ${one.kind === "git" ? all.overview.git : all.overview.plain}`} open={open === one.id} onOpenChange={on => show(on ? one.id : undefined)}><ProjectForm was={one} done={() => show()} /></SettingsEntry>)}</SettingsRows> : open !== "new" && <Empty title={all.settings.noProjects} description={all.settings.projectsNote} art="folder" />}
  </Stack>;
}

export function Settings({ section = "general", id, account, setting }: { section?: string; id?: string; account?: string; setting?: string }) {
  const say = useSay(), words = say.settings, { go, back } = useDesk(), accounts = useStore(state => state.accounts), lapsed = lapsedIn(accounts).length, unsent = useUnsent().length, broken = brokenIn(useStore(state => state.plugins)).length, hasBefore = useStore(state => !!state.settings?.left) || unsent > 0;
  const pages = [
    { id: "general", title: words.general, description: words.generalNote, icon: "sliders" as const }, { id: "accounts", title: words.accounts, description: words.accountsNote, icon: "key" as const, waiting: lapsed, waitingLabel: say.accounts.needsSignIn }, { id: "programs", title: say.programs.title, description: say.programs.note, icon: "terminal" as const }, { id: "usage", title: words.usage, description: words.usageNote, icon: "chart" as const },
    { id: "companions", title: words.companions, description: words.companionsNote, icon: "heart" as const, group: "cast" }, { id: "projects", title: words.projects, description: words.projectsNote, icon: "folder" as const, group: "cast" }, { id: "tools", title: say.tools.title, description: say.tools.note, icon: "plug" as const, group: "cast" }, { id: "plugins", title: say.plugins.title, description: say.plugins.note, icon: "puzzle" as const, group: "cast", waiting: broken, waitingLabel: say.nav.broken(broken) },
    ...hasBefore ? [{ id: "before", title: say.before.kind, description: say.before.pageNote, icon: "archive" as const, group: "cast", waiting: unsent, waitingLabel: say.before.unsent }] : [],
  ];
  // The keys begin at the page that is open, and each is read from its top, unless the person came for something on it.
  const shell = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!account && !id && !setting) shell.current?.querySelector<HTMLElement>("[role=tab][aria-selected=true]")?.focus({ preventScroll: true }); }, []);
  useEffect(() => { if (!account && !setting) shell.current?.scrollIntoView(); }, [section]);
  // Come here for one setting, the person has it before them and the keys on it.
  useEffect(() => {
    const there = setting && [...shell.current?.querySelectorAll<HTMLElement>("article[aria-labelledby], section[aria-labelledby]") ?? []].find(one => document.getElementById(one.getAttribute("aria-labelledby")!)?.textContent === setting);
    if (!there) return;
    there.scrollIntoView({ block: "center" });
    there.querySelector<HTMLElement>("input:not([disabled]), button:not([disabled]), [role=combobox]")?.focus({ preventScroll: true });
  }, [section, setting]);
  return <SettingsShell ref={shell} title={words.title} back={{ label: words.back, onBack: () => back ? back() : go({ to: "home" }), keys: "Escape" }} pages={pages} page={section} onPageChange={section => go({ to: "settings", section })}>
    {section === "general" ? <General /> : section === "accounts" ? <Accounts account={account} /> : section === "programs" ? <Programs /> : section === "usage" ? <Usage /> : section === "companions" ? <Companions open={id} /> : section === "tools" ? <Tools /> : section === "plugins" ? <Plugins open={id} /> : section === "before" ? <Before /> : <Projects open={id} />}
  </SettingsShell>;
}
