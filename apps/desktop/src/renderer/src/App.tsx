// The window: its title bar and menus, the list on the left, the place in the middle and what stands beside it on the right.
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";
import { canOpen, type Edit } from "../../bridge.ts";
import { ConversationProvider, useConversationSettings, type ConversationEntry, type ConversationFlowHandle, type ConversationListHandle } from "@daoris/ui/conversation";
import { Button, Center, Empty, ErrorState, IconButton, Loading, Row, Shortcut, Stack, Text, useTheme, useToast } from "@daoris/ui/foundation";
import { CommandPalette, Dialog, floating, HistoryButtons, Menu, TitleBar, useCommands, useWorkspace, Workspace, type Command, type MenuEntryList, type PaletteSource, type WorkspaceView } from "@daoris/ui/navigation";
import { joinOutputs, OutputsProvider, withReplyOutputs, type OutputItem, type OutputsView } from "@daoris/ui/outputs";
import { wantOf, whole, within } from "./core/calls.ts";
import { DeskContext, filesIn, findFiles, findLines, isAtIt, isAway, startWith, titleOf, useDesk, type Desk, type Start, type Stop } from "./core/desk.ts";
import { sideOf, treeOf } from "./core/copies.ts";
import { keep, kept, useKept } from "./core/kept.ts";
import { awayIn, usePeople } from "./core/people.ts";
import { fromWhom, madeIn, placeOf, readResult, type Came } from "./core/results.ts";
import { stopTask, tasksIn } from "./core/tasks.tsx";
import { askId, bridge, call, helperStands, isPutOff, now, onStatus, searchSaid, showRoom, useStore, type Helper, type Room, type State } from "./core/store.ts";
import { entriesOf, type Stands } from "./core/talk.ts";
import { useSay } from "./core/words.ts";
import { Beside } from "./parts/Beside.tsx";
import { Side } from "./parts/Side.tsx";
import { Face } from "./parts/Somebody.tsx";
import { Told } from "./parts/Told.tsx";
import { Home } from "./places/Home.tsx";
import { Inbox } from "./places/Inbox.tsx";
import { Members } from "./places/Members.tsx";
import { Settings, settingsIn } from "./places/Settings.tsx";
import { Talk } from "./places/Talk.tsx";
import { Times } from "./places/Times.tsx";

const same = (one: Stop, other: Stop) => JSON.stringify(one) === JSON.stringify(other);
/** The edits of the page's own menu are done where the person was writing before they opened it. */
function useEdits() {
  const wrote = useRef<HTMLElement>(null);
  useEffect(() => {
    const note = ({ target }: FocusEvent) => { if ((target as HTMLElement).matches("input, textarea, [contenteditable='true']")) wrote.current = target as HTMLElement; };
    document.addEventListener("focusin", note);
    return () => document.removeEventListener("focusin", note);
  }, []);
  return (what: Edit) => () => requestAnimationFrame(() => { wrote.current?.focus(); bridge.window.edit(what); });
}

/** The window's one line at the top. A conversation puts its own head into it: see `places/Talk.tsx`. */
function Bar({ trail, step, help }: { trail: { stops: Stop[]; at: number }; step: (to: number) => void; help: (what: "keys" | "intro") => void }) {
  const say = useSay(), desk = useDesk(), { sidebar, inspector } = useWorkspace()!, rooms = useStore(state => state.rooms), edits = useEdits(), [listed, list] = useState(false), { at, go } = desk;
  useCommands(useMemo((): Command[] => [{ id: "menu", title: say.menu.all, hidden: true, shortcut: "F10", run: () => list(true) }], [say]));
  const names = (stop: Stop) => stop.to === "room" ? titleOf(rooms.find(({ id }) => id === stop.room)) : say.nav[stop.to];
  const menus: { id: string; label: string; entries: MenuEntryList }[] = [
    { id: "file", label: say.menu.file, entries: [{ id: "new", label: say.nav.start, shortcut: "Mod+N", onSelect: () => go({ to: "start" }) }, { id: "folder", label: say.menu.folder, shortcut: "Mod+O", onSelect: desk.openFolder }, { id: "fresh", label: say.fresh.menu, onSelect: () => go({ to: "settings", section: "projects", id: "new" }) }, { type: "separator" }, { id: "settings", label: say.nav.settings, shortcut: "Mod+,", onSelect: () => go({ to: "settings" }) }] },
    { id: "edit", label: say.menu.edit, entries: [...(["undo", "redo", "cut", "copy", "paste", "selectAll"] as const).map((id, at) => ({ id, label: say.menu[id], shortcut: ["Mod+Z", "Mod+Shift+Z", "Mod+X", "Mod+C", "Mod+V", "Mod+A"][at], onSelect: edits(id) })), { type: "separator" }, { id: "search", label: say.nav.search, shortcut: "Mod+K", onSelect: desk.search }] },
    { id: "view", label: say.menu.view, entries: [{ id: "back", label: say.menu.back, shortcut: "Alt+Left", disabled: !desk.back, onSelect: desk.back }, { id: "forward", label: say.menu.forward, shortcut: "Alt+Right", disabled: !desk.forward, onSelect: desk.forward }, { type: "separator" },
      { id: "larger", label: say.menu.larger, shortcut: "Mod+Plus", onSelect: () => bridge.window.zoom(1) }, { id: "smaller", label: say.menu.smaller, shortcut: "Mod+-", onSelect: () => bridge.window.zoom(-1) }, { id: "usual", label: say.menu.usual, shortcut: "Mod+0", onSelect: () => bridge.window.zoom(0) }, { type: "separator" },
      { id: "list", label: say.menu.list, shortcut: "Mod+B", checked: sidebar.open, onSelect: sidebar.toggle }, { id: "beside", label: say.menu.beside, shortcut: "Mod+Shift+B", checked: inspector.open, disabled: at.to !== "room", onSelect: inspector.toggle }, { type: "separator" },
      { id: "home", label: say.nav.home, onSelect: () => go({ to: "home" }) }, { id: "inbox", label: say.nav.inbox, onSelect: () => go({ to: "inbox" }) }, { id: "times", label: say.nav.times, onSelect: () => go({ to: "times" }) }, { id: "members", label: say.nav.members, onSelect: () => go({ to: "members" }) }] },
    { id: "help", label: say.menu.help, entries: [{ id: "intro", label: say.menu.intro, onSelect: () => help("intro") }, { id: "keys", label: say.menu.keys, shortcut: "F1", onSelect: () => help("keys") }] },
  ];
  // The settings bring a list of their own, as wide as the sidebar it takes the place of: see `.sheet`.
  return <TitleBar className="caption" platform={bridge.platform === "darwin" ? "mac" : "web"} side={at.to === "settings" && !sidebar.over ? "var(--du-nav-sidebar)" : undefined} title={at.to === "inbox" || at.to === "times" || at.to === "members" ? say.nav[at.to] : undefined} start={<>
    <Menu open={listed} onOpenChange={list} label={say.menu.all} trigger={<IconButton size="sm" icon="menu" label={say.menu.all} shortcut="F10" hintSide="bottom" />} entries={menus} />
    <IconButton size="sm" icon="panelLeft" label={sidebar.open ? say.nav.hideList : say.nav.showList} shortcut="Mod+B" hintSide="bottom" disabled={at.to === "settings"} onClick={sidebar.toggle} />
    <span className="caption-ways"><HistoryButtons places={trail.stops.map((stop, at) => ({ id: `${at}`, label: names(stop), icon: stop.to === "room" ? "chat" : undefined }))} index={trail.at} onNavigate={step} /></span>
    {!sidebar.open && at.to !== "settings" && <span className="caption-ways">
      <IconButton size="sm" icon="edit" label={say.nav.start} shortcut="Mod+N" hintSide="bottom" onClick={() => go({ to: "start" })} /><IconButton size="sm" icon="search" label={say.nav.search} shortcut="Mod+K" hintSide="bottom" onClick={desk.search} />
    </span>}
  </>} end={at.to !== "room" && <Told />} />;
}

function Finder({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const say = useSay(), { at, go, start } = useDesk(), rooms = useStore(state => state.rooms), projects = useStore(state => state.projects), companions = useStore(state => state.companions), plugins = useStore(state => state.plugins), [marks] = useKept("marks");
  // The files of what is at hand: what the conversation on screen is about, or what new work is to be.
  const room = at.to === "room" ? rooms.find(({ id }) => id === at.room) : undefined, here = room ? room.project : start.place?.project, project = projects.find(({ id }) => id === here), tree = useStore(state => room && treeOf(room, state, project)), files = useMemo(() => filesIn(project, say, tree), [project, tree, say]);
  // All other places that work was done in: the projects, the folder of what belongs to none, and the homes of the companions.
  const home = useStore(state => state.home), others = useMemo(() => [...projects.flatMap(one => one.id === project?.id ? [] : filesIn(one, say) ?? []), ...[filesIn(home, say)].flatMap(one => one ? { ...one, name: say.overview.ownFolder } : []), ...companions.map(({ workspace: id, folder, name }) => ({ id, folder, name }))], [projects, project, home, companions, say]);
  const sources = useMemo((): PaletteSource[] => {
    const holds = (query: string, ...texts: (string | undefined)[]) => { const all = texts.join("\n").toLowerCase(); return query.toLowerCase().split(/\s+/).every(word => all.includes(word)); };
    return [
      { id: "talks", label: say.find.talks, always: true, search: query => rooms.filter(room => room.last && holds(query, titleOf(room), room.first, room.last.text)).sort((a, b) => Number(isAway(a, marks)) - Number(isAway(b, marks)) || b.last!.at - a.last!.at).slice(0, 20)
        .map((room): Command => ({ id: `room/${room.id}`, title: titleOf(room), icon: "chat", description: projects.find(({ id }) => id === room.project)?.name, run: () => go({ to: "room", room: room.id }) })) },
      { id: "said", label: say.find.said, delay: 250, search: async query => query.trim().length < 2 ? [] : (await searchSaid(query.trim())).slice(0, 12).map(({ room, said, entry }): Command => ({ id: `said/${room.id}`, title: said || titleOf(room), icon: "quote", description: titleOf(room), run: () => go({ to: "room", room: room.id, entry }) })) },
      ...files ? [{ id: "files", label: say.find.files(files.name), delay: 200, search: async (query: string) => query.trim().length < 2 ? [] : (await findFiles(files, query.trim())).map(({ relativePath, basename }): Command => ({ id: `file/${relativePath}`, title: basename, icon: "file", description: relativePath, run: () => void bridge.open(whole(relativePath, files.folder)) })) },
        { id: "lines", label: say.find.lines(files.name), delay: 350, search: async (query: string) => query.trim().length < 2 ? [] : (await findLines(files, query.trim())).map(({ relativePath, line, text }): Command => ({ id: `line/${relativePath}`, title: text, icon: "quote", description: `${relativePath}:${line}`, run: () => void bridge.open(whole(relativePath, files.folder)) })) }] : [],
      // Something that was made is looked for by its name, and where that was nobody has to know any more.
      { id: "elsewhere", label: files ? say.find.elsewhere : say.find.anywhere, delay: 300, search: async (query: string) => query.trim().length < 2 ? [] : (await Promise.all(others.map(async there => (await findFiles(there, query.trim()).catch(() => [])).slice(0, 5).map(({ relativePath, basename }): Command => ({ id: `elsewhere/${there.id}/${relativePath}`, title: basename, icon: "file", description: [there.name, relativePath !== basename && relativePath].filter(Boolean).join(" · "), run: () => void bridge.open(whole(relativePath, there.folder)) }))))).flat().slice(0, 15) },
      { id: "projects", label: say.find.projects, search: query => projects.filter(({ name, folder }) => holds(query, name, folder)).map((one): Command => ({ id: `project/${one.id}`, title: one.name, icon: "folder", description: one.folder, run: () => { startWith({ people: [], place: { project: one.id } }); go({ to: "start" }); } })) },
      { id: "members", label: say.find.members, search: query => companions.filter(({ name, nature }) => holds(query, name, nature)).map((one): Command => ({ id: `companion/${one.id}`, title: one.name, icon: "heart", description: one.nature, run: () => go({ to: "settings", section: "companions", id: one.id }) })) },
      { id: "settings", label: say.nav.settings, search: query => /* The name of a companion alone finds them, and not every setting of theirs. */ settingsIn(say, { plugins, companions }).filter(({ title, page, more, id }) => holds(query, title, ...id ? [] : [page], ...more)).slice(0, 12).map(({ section, title, page, id }): Command => ({ id: `setting/${section}/${id ?? ""}/${title}`, title, icon: "sliders", description: page === title ? undefined : page, run: () => go({ to: "settings", section, id, setting: page === title ? undefined : title }) })) },
    ];
  }, [say, rooms, projects, companions, plugins, marks, go, files, others]);
  return <CommandPalette open={open} onOpenChange={onOpenChange} shortcut="" placeholder={say.find.placeholder} sources={sources} />;
}

const nothing: readonly Came[] = [];
/** What has changed since a conversation began, in the folder it is about, in the homes of the companions in it, and wherever somebody was sent off to from there
 *  while they were at it. It is looked at again whenever somebody is done there. */
function useChanged(room: Room | undefined, entries: readonly ConversationEntry[]): readonly Came[] {
  const project = useStore(state => room?.project ?? (state.home?.workspaces.some(({ folder }) => folder === room?.folder) ? state.home.id : undefined)), since = Number(entries.find(({ at }) => at !== undefined)?.at), done = entries.findLast(({ kind }) => kind === "turn")?.id, id = room?.id, folder = room?.folder ?? "", whose = room?.seats.flatMap(({ companion }) => companion ?? []).join(), workspace = useStore(state => room && treeOf(room, state, state.projects.find(({ id }) => id === project))?.id), sent = useSent(room), helpers = useStore(state => state.helpers), there = useMemo(() => { const places = new Set(sent.flatMap(({ workspace }) => workspace?.includes("::") ? [workspace] : [])); return [...sent, ...helpers.filter(one => !sent.includes(one))].filter(({ workspace }) => workspace && places.has(workspace)); }, [sent, helpers]), back = there.map(({ id, came }) => `${id} ${came}`).join(), [found, find] = useState<{ id: string; changed: readonly Came[] }>();
  useEffect(() => {
    if (id === undefined || !project && !whose && !sent.length || done === undefined || Number.isNaN(since)) return;
    let gone = false;
    // What a program still writes as it ends is there then too.
    const late = setTimeout(() => {
      const own = call("talk.changed", { project, workspace, companions: whose?.split(",").filter(Boolean), since });
      const theirs = [...Map.groupBy(there, ({ workspace }) => workspace!)].map(async ([workspace, there]): Promise<Came[]> => (await call("talk.changed", { project: workspace.split("::")[0]!, workspace, since: Math.min(...there.filter(one => sent.includes(one)).map(({ startedAt }) => startedAt)) })).flatMap(one => { const [of, at] = workspace.split("::") as [string, string], by = fromWhom(one, at, there.filter(one => sent.includes(one)), there.filter(one => !sent.includes(one))); return by ? { ...one, by, ...of !== project && { folder: at, from: now().projects.find(({ id }) => id === of)?.name } } : []; }));
      // In one folder both tell of the same file, and the one that says whose it is comes last.
      void Promise.allSettled([own, ...theirs]).then(all => { if (!gone) find({ id, changed: [...new Map(all.flatMap(one => one.status === "fulfilled" ? one.value : []).map((one: Came) => [`${one.folder ?? ""} ${one.path} ${one.at}`, { ...one, path: within(one.path, folder) }])).values()] }); });
    }, 300);
    return () => { gone = true; clearTimeout(late); };
  }, [id, project, workspace, whose, folder, since, done, back]);
  return found && found.id === id ? found.changed : nothing;
}

/** Whom somebody in a conversation sent off, the latest first. */
function useSent(room: Room | undefined): readonly Helper[] {
  const helpers = useStore(state => state.helpers);
  return useMemo(() => helpers.filter(({ from }) => room?.seats.some(({ session }) => session === from)), [helpers, room?.seats]);
}

/** The conversation of the room on screen, and what was made in it. */
function useTalk(room: Room | undefined) {
  const say = useSay(), { words } = useConversationSettings(), people = usePeople(), folder = room?.folder ?? "", lines = useStore(state => room?.group && state.lines[room.id]), sessions = useStore(state => state.sessions), turns = useStore(state => state.turns), besides = useStore(state => state.besides), spent = useStore(state => state.spent), sent = useStore(state => state.sent), files = useStore(state => state.files), sentOff = useSent(room), projects = useStore(state => state.projects), are = useStore(state => sentOff.map(one => helperStands(one, state.statuses)).join()), stands = useMemo((): Stands => new Map(sentOff.map((one, at) => [one.id, { ...one, is: are.split(",")[at] as ReturnType<typeof helperStands>, where: awayIn(one, projects, room) }])), [sentOff, are, projects, room?.project]), before = useRef<ConversationEntry[]>([]);
  const entries = useMemo(() => {
    const made = room ? entriesOf({ room, lines, sessions, turns, spent, sent, stands, files, people, say }) : [];
    // Something was said in another conversation.
    if (made.length !== before.current.length || made.some((entry, at) => entry !== before.current[at])) before.current = made;
    return before.current;
  }, [room, lines, sessions, turns, spent, sent, stands, files, people, say]);
  const changed = useChanged(room, entries), made = useMemo(() => madeIn(room?.id ?? "", entries, changed), [room?.id, entries, changed]);
  const outputs = useMemo(() => {
    const tasks = room ? tasksIn(room.id, room.seats, { besides, sessions }, { turns: made.turns, folder, say, words }) : [], begun = new Set(tasks.map(({ call }) => call));
    // What goes on beside the answer is not a step of it as well.
    return tasks.length ? { ...made, items: joinOutputs(made.items.filter(({ id }) => !begun.has(id)), tasks) } : made;
  }, [made, room, besides, sessions, folder, say, words]);
  return { entries: useMemo(() => withReplyOutputs(entries, { items: outputs.items }), [entries, outputs]), outputs };
}

function Place({ at, room, entries, flow }: { at: Stop; room: Room | undefined; entries: ConversationEntry[]; flow: RefObject<ConversationFlowHandle | null> }) {
  const say = useSay();
  const page = (children: ReactNode) => <div className="page"><Stack className="column" gap={6}>{children}</Stack></div>;
  if (at.to === "room") return room ? <Talk key={room.id} room={room} entries={entries} flow={flow} entry={at.entry} /> : <Center><Empty title={say.people.none} /></Center>;
  return at.to === "inbox" ? page(<Inbox />) : at.to === "times" ? page(<Times />) : at.to === "members" ? page(<Members />) : at.to === "settings" ? <Settings section={at.section} id={at.id} account={at.account} setting={at.setting} /> : <Home key={at.to} fresh={at.to === "start"} />;
}

/** The keys that work everywhere. They are the window's commands, so the search and the help name them too. */
function Keys({ help, layout }: { help: (what: "keys") => void; /** Gives the layout to the window around it. */ layout: RefObject<WorkspaceView | null> }) {
  const say = useSay(), { go, back, forward, search, openFolder } = useDesk(), view = useWorkspace()!, { sidebar, inspector } = view;
  useEffect(() => { layout.current = view; }, [layout, view]);
  useCommands(useMemo((): Command[] => [
    { id: "start", title: say.nav.start, group: say.find.places, icon: "edit", shortcut: "Mod+N", run: () => go({ to: "start" }) }, { id: "home", title: say.nav.home, group: say.find.places, icon: "home", run: () => go({ to: "home" }) },
    { id: "inbox", title: say.nav.inbox, group: say.find.places, icon: "bell", run: () => go({ to: "inbox" }) }, { id: "times", title: say.nav.times, group: say.find.places, icon: "clock", run: () => go({ to: "times" }) }, { id: "members", title: say.nav.members, group: say.find.places, icon: "heart", run: () => go({ to: "members" }) },
    { id: "settings", title: say.nav.settings, group: say.find.places, icon: "sliders", shortcut: "Mod+,", run: () => go({ to: "settings" }) }, { id: "accounts", title: say.nav.accounts, group: say.find.places, icon: "key", run: () => go({ to: "settings", section: "accounts" }) }, { id: "usage", title: say.settings.usage, group: say.find.places, icon: "chart", run: () => go({ to: "settings", section: "usage" }) },
    { id: "folder", title: say.menu.folder, icon: "folderOpen", shortcut: "Mod+O", run: openFolder }, { id: "fresh", title: say.fresh.menu, icon: "folderPlus", run: () => go({ to: "settings", section: "projects", id: "new" }) }, { id: "search", title: say.nav.search, hidden: true, shortcut: "Mod+K", run: search },
    { id: "back", title: say.menu.back, hidden: true, shortcut: "Alt+Left", run: () => back?.() }, { id: "forward", title: say.menu.forward, hidden: true, shortcut: "Alt+Right", run: () => forward?.() },
    { id: "list", title: say.menu.list, icon: "panelLeft", shortcut: "Mod+B", run: sidebar.toggle }, { id: "beside", title: say.menu.beside, icon: "panelRight", shortcut: "Mod+Shift+B", run: inspector.toggle }, { id: "keys", title: say.menu.keys, icon: "info", shortcut: "F1", run: () => help("keys") },
  ], [say, go, back, forward, search, openFolder, sidebar, inspector, help]));
  return null;
}

function Help({ what, close }: { what?: "keys" | "intro"; close: () => void }) {
  const say = useSay(), { go } = useDesk();
  const keys = [[say.nav.start, "Mod+N"], [say.nav.search, "Mod+K"], [say.talk.search, "Mod+F"], [say.menu.folder, "Mod+O"], [say.nav.settings, "Mod+,"], [say.menu.all, "F10"], [say.menu.back, "Alt+Left"], [say.menu.forward, "Alt+Right"], [say.menu.list, "Mod+B"], [say.menu.beside, "Mod+Shift+B"], [say.menu.view, "F6"]] as const;
  return <>
    <Dialog open={what === "keys"} width="sm" title={say.menu.keys} onOpenChange={close}><Stack gap={2}>{keys.map(([label, keys]) => <Row key={keys} justify="between"><Text>{label}</Text><Shortcut keys={keys} /></Row>)}</Stack></Dialog>
    <Dialog open={what === "intro"} title={say.menu.intro} onOpenChange={close} footer={<Button variant="solid" onClick={() => { close(); go({ to: "settings", section: "accounts" }); }}>{say.start.manage}</Button>}><Stack gap={4}>{say.intro.map(text => <Text key={text} as="p">{text}</Text>)}</Stack></Dialog>
  </>;
}

/** Without whoever is not to be had any more since it was put together, and the project that is not. */
const still = (start: Start, { companions, projects }: Pick<State, "companions" | "projects">): Start => ({
  ...start, people: start.people.filter(id => companions.some(one => one.id === id)), place: start.place?.project === undefined || projects.some(({ id }) => id === start.place?.project) ? start.place : undefined,
});

/** How many wait for the person, as the small picture that the taskbar puts over the window's button. */
function badgeOf(count: number) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 32, height: 32 }), draw = canvas.getContext("2d")!, style = getComputedStyle(document.documentElement);
  draw.fillStyle = style.getPropertyValue("--du-danger");
  draw.beginPath();
  draw.arc(16, 16, 16, 0, 2 * Math.PI);
  draw.fill();
  Object.assign(draw, { fillStyle: "white", font: `bold ${count > 9 ? 17 : 22}px ${style.getPropertyValue("--du-font") || "sans-serif"}`, textAlign: "center", textBaseline: "middle" });
  draw.fillText(count > 99 ? "99" : `${count}`, 16, 17);
  return canvas.toDataURL();
}

/** What is known of a conversation is small and stands in a narrow column, as names of files do. A file that is read has the width that the library reads at, and so has
 *  what was changed. A page of the web is made for a window, and is given all but what the conversation wants. */
const cardRoom = { default: 340, max: 900 }, readRoom = { name: "reading", default: 560, leaves: 380, min: 340, max: 900 }, pageRoom = { name: "pages", leaves: 460, min: 420, max: 1600 };
const faces = (who: ComponentProps<typeof Face>["who"], size: ComponentProps<typeof Face>["size"]) => <Face who={who} size={size} />;

export function App() {
  const say = useSay(), { theme } = useTheme(), host = useStore(state => state.host), isKnown = useStore(state => !!state.settings), companions = useStore(state => state.companions), projects = useStore(state => state.projects), rooms = useStore(state => state.rooms);
  const [trail, walk] = useState<{ stops: Stop[]; at: number }>({ stops: [{ to: "home" }], at: 0 }), at = trail.stops[trail.at]!, [begins] = useKept("start"), start = useMemo(() => isKnown ? still(begins, { companions, projects }) : begins, [begins, isKnown, companions, projects]), [seeking, seek] = useState(false), [helping, help] = useState<"keys" | "intro">();
  const [sidebar, setSidebar] = useKept("sidebar"), [beside, setBeside] = useKept("beside"), sheet = useRef<HTMLDivElement>(null), flow = useRef<ConversationFlowHandle>(null), list = useRef<ConversationListHandle>(null);
  const go = useCallback((stop: Stop) => walk(({ stops, at }) => {
    if (same(stops[at]!, stop)) return { stops, at };
    // Going on inside the settings is one errand: it is left at once.
    const kept = stops.slice(0, stops[at]!.to === "settings" && stop.to === "settings" ? at : at + 1), next = [...kept, stop].slice(-50);
    return { stops: next, at: next.length - 1 };
  }), []);
  const step = useCallback((to: number) => walk(({ stops, at }) => ({ stops, at: stops[to] ? to : at })), []);
  const openFolder = useCallback(() => void bridge.chooseFolder().then(folder => { if (folder) { startWith({ place: { folder } }); go({ to: "start" }); } }), [go]);
  /** The conversations with something open to be read. The side opens with it, and closes with it unless the person keeps it open. */
  const [reads, read] = useState<Readonly<Record<string, "list" | "one" | undefined>>>({}), layout = useRef<WorkspaceView>(null);
  const setReads = useCallback((session: string, what: "list" | "one" | undefined) => read(was => was[session] === what ? was : { ...was, [session]: what }), []);
  const onView = useCallback((session: string, { placement, reading }: OutputsView) => {
    const open = placement === "side", side = layout.current?.inspector;
    setReads(session, open ? reading === undefined ? "list" : "one" : undefined);
    if (open && side?.over) side.setOpen(true);
  }, [setReads]);
  const [looked, look] = useState<OutputItem>();
  const desk = useMemo((): Desk => ({ at, go, start, openFolder, look, search: () => seek(true), back: trail.at ? () => step(trail.at - 1) : undefined, forward: trail.at < trail.stops.length - 1 ? () => step(trail.at + 1) : undefined }), [at, go, start, openFolder, step, trail]);
  const room = at.to === "room" ? rooms.find(({ id }) => id === at.room) : undefined, { entries, outputs } = useTalk(room), folder = room?.folder ?? "";
  const shown = room && reads[room.id], stands = useStore(state => room && sideOf(room, state)), sideRoom = shown === "one" || !shown && stands === "changes" ? readRoom : !shown && stands === "pages" ? pageRoom : cardRoom;
  const waiting = useStore(state => state.waiting), isTold = useStore(state => state.rooms.length > 0 && state.rooms.every(({ seats }) => seats.every(({ asks, session }) => !asks || !!state.sessions[session])));
  // What was begun as an answer goes with what it was to answer, once it is known what waits.
  const items = useStore(state => state.items);
  useEffect(() => { const all = Object.entries(kept("replies")), asked = [...waiting.map(({ id }) => id), ...items.filter(isPutOff).map(askId)], left = all.filter(([id]) => asked.some(one => id.startsWith(`${one}/`))); if (isTold && left.length < all.length) keep("replies", Object.fromEntries(left)); }, [waiting, items, isTold]);

  // Whatever the person had done that came to nothing is said, wherever nobody else says it. Without a host the page says that itself.
  const toast = useToast();
  useEffect(() => {
    const tell = ({ reason }: PromiseRejectionEvent) => { if (reason instanceof Error && reason.name !== "AbortError" && now().host.phase === "ready") toast.show({ id: reason.message, title: say.undone, description: reason.message, tone: "danger" }); };
    window.addEventListener("unhandledrejection", tell);
    return () => window.removeEventListener("unhandledrejection", tell);
  }, [toast, say]);

  useEffect(() => { showRoom(at.to === "room" ? at.room : undefined); }, [at]);
  // What the keys were on can be gone with the place that was left. They go on from the new one.
  useEffect(() => { const late = setTimeout(() => { if (document.activeElement === document.body) sheet.current?.focus({ preventScroll: true }); }, 100); return () => clearTimeout(late); }, [at, seeking]);
  // The system draws the window's buttons over the page, on the ground of the window.
  useEffect(() => { const { backgroundColor: ground, color: ink } = getComputedStyle(document.querySelector(".window")!); bridge.window.paint({ ground, ink }); }, [theme]);
  useEffect(() => { document.title = room ? `${titleOf(room)} · ${say.name}` : say.name; }, [room, say]);
  const notify = useCallback((room: Room, title: string, body: string) => { new Notification(title, { body: body.slice(0, 200), tag: room.id }).onclick = () => { bridge.window.show(); go({ to: "room", room: room.id }); }; }, [go]);
  useEffect(() => {
    const stood = new Map<string, string | null>();
    return onStatus(({ sessionId, status, lastAssistantMessage = "" }) => {
      const before = stood.get(sessionId), asks = status === "attention";
      stood.set(sessionId, status);
      if (document.hasFocus() || !kept("tells")[asks ? "needs" : "done"] || before === status || !(asks || status === "idle" && before)) return;
      // What a helper or a night came to is told by whoever sent it off, and they are not done before their helpers are.
      const { rooms, companions } = now(), room = rooms.find(({ seats }) => seats.some(({ session }) => session === sessionId)), whose = room?.seats.find(({ session }) => session === sessionId)?.companion;
      if (!room || !asks && (room.helps || isAtIt(room)) || kept("marks")[room.id]?.quiet || companions.some(({ id, isQuiet }) => id === whose && isQuiet)) return;
      notify(room, asks ? say.waiting.title : titleOf(room) || say.name, asks ? titleOf(room) : lastAssistantMessage);
    });
  }, [notify, say]);
  // A page that waits for them says so to nobody else.
  const told = useRef<readonly string[]>([]);
  useEffect(() => {
    const asked = waiting.filter(({ asked }) => asked), fresh = asked.filter(({ id }) => !told.current.includes(id));
    told.current = asked.map(({ id }) => id);
    if (!document.hasFocus() && kept("tells").needs) for (const one of fresh) if (!kept("marks")[one.room.id]?.quiet && !now().companions.some(({ id, isQuiet }) => id === one.seat.companion && isQuiet)) notify(one.room, wantOf(one, one.room.folder, say), titleOf(one.room));
  }, [waiting, notify, say]);
  // What the system is to know while the person looks elsewhere. An agent at work is one that writes or does something, and none that waits.
  const isBusy = useStore(state => state.host.phase === "ready" && Object.values(state.statuses).some(({ status }) => status === "working")), [staysAwake] = useKept("awake"), [stays] = useKept("stays");
  useEffect(() => bridge.window.stands({ awake: staysAwake && isBusy, badge: waiting.length ? { picture: badgeOf(waiting.length), words: say.nav.needs(waiting.length) } : undefined, stays: stays ? { name: say.name, ...say.tray } : undefined }), [staysAwake, isBusy, stays, waiting.length, say, theme]);
  useEffect(() => {
    const leave = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented && !floating() && at.to === "settings" && !(event.target as Element).closest?.("input, textarea")) (desk.back ?? (() => go({ to: "home" })))(); };
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [at, desk, go]);

  return <DeskContext value={desk}><ConversationProvider faces={faces}>
    <OutputsProvider session={room?.id ?? ""} items={outputs.items} reference={looked} turns={outputs.turns} announces={false} onViewChange={onView} onStop={stopTask} onLoad={(item, { part }) => readResult(item, folder, part)} onReveal={item => flow.current?.toEntry(item.entry ?? item.turn, { mark: true, focus: true }) ?? false}
      onOpenPlace={(item: OutputItem) => bridge.reveal(placeOf(item, folder))} onOpenFile={path => void bridge.open(whole(path, folder))} onOpenLink={url => window.open(url)} menu={(item: OutputItem) => item.place && canOpen(item.place) ? [{ id: "open", label: say.talk.open, icon: "external", onSelect: () => void bridge.open(placeOf(item, folder)) }] : []}>
      <Workspace className="window" sidebarRoom={{ default: 260 }} inspectorRoom={sideRoom} inspectorFrom={1040} sidebarOpen={sidebar} onSidebarOpenChange={setSidebar} inspectorOpen={beside || !!reads[room?.id ?? ""]} onInspectorOpenChange={open => { setBeside(open); if (!open) setReads(room?.id ?? "", undefined); }}
        defaultLayout={kept("layout") ?? undefined} onLayoutChange={layout => keep("layout", layout)} titleBar={<Bar trail={trail} step={step} help={help} />} sidebar={at.to === "settings" ? undefined : <Side list={list} />} inspector={room && <Beside room={room} />}>
        <div ref={sheet} tabIndex={-1} className="sheet">
          {host.phase === "gone" ? <Center><ErrorState title={host.kept ? say.host.closed : say.host.gone} detail={host.why} onRetry={() => void bridge.host.restart()} retryLabel={say.host.again} /></Center>
            : !isKnown ? <Center><Loading label={say.host.starting} /></Center> : <Place at={at} room={room} entries={entries} flow={flow} />}
        </div>
        <Keys help={help} layout={layout} />
        <Finder open={seeking} onOpenChange={seek} />
        <Help what={helping} close={() => help(undefined)} />
      </Workspace>
    </OutputsProvider>
  </ConversationProvider></DeskContext>;
}
