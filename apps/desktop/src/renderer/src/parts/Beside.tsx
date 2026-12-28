// What stands beside a conversation while the person wants it there: how far it has got, what came of it and who is on it, or one thing
// that was made, to be read.
import { useEffect, useMemo, useRef, useState } from "react";
import { previewText } from "@daoris/documents";
import { ContextRail, RailRow, RailRows, RailSection } from "@daoris/ui/context";
import { ConversationStateMark, ParticipantMark, PlanList, TeamPanel, type ConversationMenuEntry } from "@daoris/ui/conversation";
import { Duration, IconButton, Segments, StatusDot, Timestamp, useToast } from "@daoris/ui/foundation";
import { MenuButton, useWorkspace } from "@daoris/ui/navigation";
import { iconOf, OutputDesk, useOutputs } from "@daoris/ui/outputs";
import { seat, speak, stopHelper, useDesk } from "../core/desk.ts";
import { useKept } from "../core/kept.ts";
import { awayIn, makerName, usePeople } from "../core/people.ts";
import { placeOf as placeOfMade } from "../core/results.ts";
import { stepsIn } from "../core/steps.ts";
import { hasPages, pagesIn } from "../core/plugins.ts";
import { act, bridge, helperStands, isOut, lookAtPages, orca, put, roomIn, useStore, type Room, type Seat, type Side } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { branchName, placeOf, sideOf, treeOf } from "../core/copies.ts";
import { Changes, useWays } from "./Changes.tsx";
import { Folder } from "./Folder.tsx";
import { Invite } from "./Invite.tsx";
import { Pages } from "./Pages.tsx";
import { ItemDialog, markOf, useItemsOf } from "./Work.tsx";

/** Has one of them stop, or in a room all of them. */
export const stop = (room: Room, seat?: Seat) => room.group ? orca("bots.groups.stop", { ...roomIn(room), ...seat?.companion && { botId: seat.companion } }) : act("cancel", room.id);

type Tool = { name: string; status: "connected" | "pending" | "needs-auth" | "failed" | "disabled" | "not-started" | "unreported"; toolCount: number | null; error: string | null };
const stands: Partial<Record<Tool["status"], "success" | "warning" | "danger">> = { connected: "success", "needs-auth": "warning", failed: "danger" };
/** The tools from elsewhere that its agent has, and whether it reaches them. Daoris's own are none of them. It is asked again once a turn is over. */
function useToolsIn(room: Room): readonly Tool[] {
  const session = room.group || room.isBefore || room.isGone ? undefined : room.seats[0]?.session, isIdle = room.seats[0]?.since === undefined, [found, tell] = useState<{ of: string; tools: readonly Tool[] }>();
  useEffect(() => { if (!session || !isIdle) return; let gone = false; void orca<{ servers?: Tool[] }>("agentSession.mcp", { sessionId: session, operation: { action: "status" } }).then(({ servers = [] }) => { if (!gone) tell({ of: session, tools: servers.filter(({ name }) => name !== "daoris") }); }, () => {}); return () => { gone = true; }; }, [session, isIdle]);
  return found && found.of === session ? found.tools : none;
}
const none: readonly Tool[] = [];

function Overview({ room }: { room: Room }) {
  const say = useSay().overview, people = usePeople(), { go } = useDesk(), toast = useToast(), [inviting, invite] = useState(false), [closed, fold] = useKept("rail"), { items, made, open } = useOutputs(), sessions = useStore(state => state.sessions), statuses = useStore(state => state.statuses), project = useStore(state => state.projects.find(({ id }) => id === room.project)), tree = useStore(state => treeOf(room, state, project)), ways = useWays(room.folder), who = new Map(room.seats.map(seat => [seat.id, people.seat(seat)]));
  const plans = useMemo(() => room.seats.flatMap(({ id, session, since }) => { const plan = stepsIn(sessions[session]).map(step => since === undefined && step.state === "running" ? { ...step, state: "idle" as const } : step); return plan.length ? { id, plan } : []; }), [room.seats, sessions]);
  /** Who is there, by companion, once this is done. */
  const have = async (ids: readonly string[]) => { if ((await seat(room.group!.id, ids)).isNobodys) toast.show({ title: say.nobodys }); }, there = room.seats.flatMap(({ companion }) => companion ?? []);
  const leaves = (companion: string) => { have(there.filter(id => id !== companion)).catch((why: Error) => toast.show({ title: why.message, tone: "danger" })); };
  // Whoever was sent off from here, each once by what they were sent for first, and how it stands with what they were given last. The first comes first.
  const helpers = useStore(state => state.helpers), rooms = useStore(state => state.rooms), makers = useStore(state => state.makers), projects = useStore(state => state.projects);
  const sent = useMemo(() => [...Map.groupBy(helpers.filter(({ from }) => room.seats.some(({ session }) => session === from)), ({ session, id }) => session ?? id).values()].map(all => ({ ...all[0]!, title: all.at(-1)!.title, startedAt: all.at(-1)!.startedAt })).sort((one, other) => one.startedAt - other.startedAt), [helpers, room.seats]);

  // What a helper is at work on stands with the helpers.
  const under = useItemsOf(room).filter(({ title, status }) => status === "needs_you" || !sent.some(one => one.title === title && isOut(one, statuses))), [item, look] = useState<string>(), tools = useToolsIn(room), words = useSay();
  const tasks = items.filter(({ background }) => background).toReversed(), seatOf = (id: string) => room.seats.find(seat => seat.id === id);
  const about = (id: string): ConversationMenuEntry[] => seatOf(id)?.companion !== undefined ? [{ id: "remembers", label: words.cast.remembers, icon: "bulb", onSelect: () => go({ to: "settings", section: "companions", id: seatOf(id)!.companion, setting: words.cast.remembers }) }, ...room.group && there.length > 1 ? [{ id: "leaves", label: say.leaves, icon: "logout" as const, onSelect: () => leaves(seatOf(id)!.companion!) }] : []] : [];
  return <ContextRail className="beside-rail" label={say.title} closed={closed} onClosedChange={fold}>
    {plans.map(({ id, plan }) => <RailSection key={id} id={`plan/${id}`} title={plans.length > 1 ? `${say.steps} · ${who.get(id)!.name}` : say.steps} count={`${plan.filter(({ state }) => state === "done").length}/${plan.length}`}><PlanList className="beside-plan" plan={plan} size="sm" /></RailSection>)}
    {under.length > 0 && <RailSection id="under" title={say.under} count={under.length} needed={under.some(({ status }) => status === "needs_you")}><RailRows most={4}>
      {under.map(one => <RailRow key={one.uid} mark={<ConversationStateMark state={markOf(one)} />} label={one.title} detail={words.work.states[one.status]} tone={one.status === "needs_you" ? "warning" : "neutral"} onOpen={() => look(one.uid)} />)}
    </RailRows><ItemDialog item={under.find(({ uid }) => uid === item)} onClose={() => look(undefined)} /></RailSection>}
    {tasks.length > 0 && <RailSection id="tasks" title={say.tasks} count={tasks.length}><RailRows most={4}>
      {tasks.map(({ id, title, now, state, startedAt, endedAt }) => <RailRow key={id} mark={<ConversationStateMark state={state === "gone" ? "failed" : state} />} label={title} detail={state === "running" ? now : undefined} figure={startedAt !== undefined && <Duration since={startedAt} until={endedAt} />} onOpen={() => open(id)} />)}
    </RailRows></RailSection>}
    {sent.length > 0 && <RailSection id="sent" title={say.sent} count={sent.length} needed={sent.some(one => helperStands(one, statuses) === "needs-you")}><RailRows most={4}>
      {sent.map(one => { const state = helperStands(one, statuses), its = one.session && rooms.find(({ id }) => id === one.session); return <RailRow key={one.id} mark={<ConversationStateMark state={state} />} label={one.title} detail={[makerName(makers, one.maker), awayIn(one, projects, room), say.helping[state]].filter(Boolean).join(" · ")} hint={one.said && previewText(one.said, 280)} tone={state === "needs-you" ? "warning" : "neutral"} figure={<Duration since={one.startedAt} until={one.endedAt} />} onOpen={its ? () => go({ to: "room", room: its.id }) : undefined}
        actions={isOut(one, statuses) && <IconButton size="xs" icon="stop" label={say.stop} action={() => stopHelper(one.id, words).catch((why: Error) => { toast.show({ title: why.message, tone: "danger" }); })} />} />; })}
    </RailRows></RailSection>}
    {made.length > 0 && <RailSection id="made" title={say.made} count={made.length}><RailRows most={4}>
      {made.toReversed().map(({ item }) => <RailRow key={item.id} icon={iconOf(item)} figure={item.endedAt !== undefined && <Timestamp at={item.endedAt} />} label={item.title} detail={[item.from, item.place !== item.title && item.place].filter(Boolean).join(" · ") || undefined} hint={item.place && placeOfMade(item, room.folder)} onOpen={() => open(item.id)} />)}
    </RailRows></RailSection>}
    <RailSection id="people" title={say.people} count={room.group && room.seats.length} needed={room.seats.some(({ asks }) => asks)} actions={!!room.group && <IconButton size="sm" icon="personAdd" label={say.invite} onClick={() => invite(true)} />}>
      {!room.group ? <RailRows>{room.seats.map(seat => <RailRow key={seat.id} mark={<ParticipantMark who={who.get(seat.id)!} size="xs" />} label={seat.name} detail={[who.get(seat.id)!.maker, who.get(seat.id)!.model].filter(one => one && one !== seat.name).join(" · ")} figure={seat.since !== undefined && <Duration since={seat.since} />}
        actions={[seat.since !== undefined && <IconButton key="stop" size="xs" icon="stop" label={say.stop} onClick={() => void stop(room, seat)} />, about(seat.id).length > 0 && <MenuButton key="more" size="xs" entries={about(seat.id)} />]} />)}</RailRows>
      : <TeamPanel className="beside-team" heading={false} members={room.seats.map(seat => ({ id: seat.id, who: who.get(seat.id)!, state: seat.asks ? "needs-you" : seat.waits ? "waiting" : seat.since === undefined ? "idle" : "running", since: seat.since, latest: previewText(statuses[seat.session]?.lastAssistantMessage ?? "", 200) }))}
        onSay={(id, text) => speak(room, text, [], { to: [id] })} onStop={id => stop(room, seatOf(id))}
        menu={({ id }) => about(id)} />}
      {room.group && <Invite open={inviting} there={there} onClose={() => invite(false)} onInvite={have} />}
    </RailSection>
    {tools.length > 0 && <RailSection id="tools" title={words.tools.title} count={tools.length} needed={tools.some(({ status }) => status === "needs-auth" || status === "failed")}><RailRows most={4}>
      {tools.map(({ name, status, toolCount, error }) => <RailRow key={name} mark={<StatusDot tone={stands[status] ?? "neutral"} />} label={name} detail={status === "connected" && toolCount ? say.toolCount(toolCount) : say.reach[status]} hint={error ?? undefined} onOpen={() => go({ to: "settings", section: "tools" })} />)}
    </RailRows></RailSection>}
    {!!room.folder && !room.isGone && <RailSection id="place" title={say.place} actions={<MenuButton label={say.ways} entries={ways} />}><RailRows>
      <RailRow icon="folder" label={project?.name ?? say.ownFolder} detail={project && (tree && !tree.isMain ? say.copy(branchName(tree.branch)) : project.kind === "git" ? say.git : say.plain)} hint={room.folder} onOpen={() => void bridge.open(room.folder)} />
    </RailRows></RailSection>}
  </ContextRail>;
}

/** What stands there, beside the files that are open to be read. */
export function Beside({ room }: { room: Room }) {
  const all = useSay(), say = all.talk, { inspector } = useWorkspace()!, [, stay] = useKept("beside"), { view: { placement }, place } = useOutputs(), files = placement === "side", close = () => inspector.setOpen(false);
  const wanted = useStore(state => state.side), show = (side: Side) => side === "pages" ? lookAtPages(room.id) : put({ side }), isWeb = useStore(state => hasPages(state.plugins)) && !room.isBefore && !room.isGone, project = useStore(state => placeOf(room, state)), tree = useStore(state => treeOf(room, state, project)), side = useStore(state => sideOf(room, state)), isAt = side === "pages";
  // The first page that somebody opens here is looked at where nothing else is.
  const isAny = useStore(state => pagesIn(room, state).length > 0), had = useRef({ id: room.id, isAny });
  useEffect(() => { if (isAny && !had.current.isAny && had.current.id === room.id && wanted === "overview" && !files) lookAtPages(room.id); had.current = { id: room.id, isAny }; }, [room.id, isAny, wanted, files]);
  // It stays as wide as it is while whoever works there closes one page and opens another.
  useEffect(() => { if (isAt) lookAtPages(room.id); }, [isAt, room.id]);
  // Once the side is closed nothing is open in it: the same thing can be opened again, and the side opens on the overview.
  useEffect(() => { if (files && !inspector.open) place("closed"); }, [files, inspector.open, place]);
  // A page has the side to itself, and its tabs have at their ends what this line has.
  if (side === "pages" && !files) return <div className="beside"><Pages key={room.id} room={room} onStop={stop} onBack={() => show("overview")} onClose={close} /></div>;
  return <div className="beside">
    <header><Segments size="sm" label={say.beside} value={files ? "files" : side} onChange={tab => { if (tab === "files") return place("side"); show(tab); if (!inspector.over) stay(true); place("closed"); }}
      options={[{ value: "overview", label: say.overview }, ...isWeb ? [{ value: "pages" as const, label: all.pages.title }] : [], { value: "files", label: say.files }, ...project?.kind === "git" ? [{ value: "changes" as const, label: say.changes }] : [], ...tree ? [{ value: "folder" as const, label: say.contents }] : []]} /><IconButton size="sm" icon="close" label={say.closeBeside} onClick={close} /></header>
    <div className="beside-room">{files ? <OutputDesk onLeave={close} /> : side === "overview" || side === "pages" ? <Overview room={room} /> : side === "changes" ? <Changes key={tree!.id} project={project!} tree={tree!} room={room} /> : <Folder key={tree!.id} room={room} tree={tree!} />}</div>
  </div>;
}
