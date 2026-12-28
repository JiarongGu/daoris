// A conversation: what was said and done, what waits for the person, and the box to speak in.
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ActivityBar, Conversation, ConversationEmpty, ConversationFind, ConversationFlow, ConversationHeader, ConversationOutline, useConversationFind, useConversationSettings, useReadingPlace, type ConversationEntry, type ConversationFlowHandle, type Quote, type ReadingPlace } from "@daoris/ui/conversation";
import { Button, Callout, IconButton, StatusDot, useToast } from "@daoris/ui/foundation";
import { ConfirmDialog, useWorkspace } from "@daoris/ui/navigation";
import { outputOfCall, OutputTasks, useOutputs } from "@daoris/ui/outputs";
import { ComposerNotice, PromptChip, RecipientPicker, type PromptDraft, type PromptEditorHandle, type QueuedPrompt } from "@daoris/ui/prompt";
import { goOnFrom, hasUnsent, useUnsent } from "../core/before.ts";
import { beginAnew, branch, callable, calling, commandsFor, filesFor, filesIn, goOn, isAway, isUnread, keptFrom, letAnswer, mark, optionsOf, pickedIn, putBack, remove, rename, setDraft, setPlace, speak, tellTalk, titleOf, useDesk, waitsIn } from "../core/desk.ts";
import { treeOf } from "../core/copies.ts";
import { giveFiles } from "../core/files.ts";
import { keep, kept, roomDraft, useKept } from "../core/kept.ts";
import { awayIn, usePeople } from "../core/people.ts";
import { begunElsewhere, isAtPages, pagesIn } from "../core/plugins.ts";
import { fillingOf, paceOf, runsOf, type Runs } from "../core/running.ts";
import { stepsIn } from "../core/steps.ts";
import { act, bridge, helperStands, lookAtPages, orca, readCommands, readCompanions, readRun, useStore, type Choice, type Helper, type Room, type Seat } from "../core/store.ts";
import { doing, homeOf, retryIn } from "../core/talk.ts";
import { useSay } from "../core/words.ts";
import type { Result } from "../../../bridge.ts";
import { agentSessionRewindContextFloor, agentSessionRewindTargetIds } from "@daoris/refs/orca-tools";
import { stop } from "../parts/Beside.tsx";
import { Box } from "../parts/Box.tsx";
import { GoBack } from "../parts/GoBack.tsx";
import { Held, Near } from "../parts/Held.tsx";
import { Teach, type Lesson } from "../parts/Learned.tsx";
import { Next, setNext } from "../parts/Next.tsx";
import { useToPages } from "../parts/Pages.tsx";
import { Told } from "../parts/Told.tsx";
import { answerWith } from "../parts/Visual.tsx";
import { WaitingCard } from "../parts/Waiting.tsx";

/** The one line that says what goes on now, over the box. With `at` that is something of the person's, such as another program, and they can have it left alone there. */
function AtWork({ seat, folder, at, onStop }: { seat: Seat; folder: string; at: string | undefined; onStop: () => Promise<unknown> }) {
  const say = useSay(), { words } = useConversationSettings(), people = usePeople(), rows = useStore(state => state.sessions[seat.session]), home = homeOf(seat), now = useMemo(() => doing(rows, folder, say, words, { home }), [rows, folder, say, words, home]), plan = useMemo(() => stepsIn(rows), [rows]), retry = useMemo(() => retryIn(rows, say), [rows, say]), { go } = useDesk();
  // Whoever cannot be reached time and again may have to be reached another way, and only the person knows which.
  return <ActivityBar activity={{ id: seat.id, who: people.seat(seat), state: retry ? "waiting" : "running", now: retry?.said ?? (at === undefined ? now : say.isAt(at)), startedAt: seat.since, plan }} onStop={at === undefined ? undefined : async () => { await onStop(); }} {...retry && retry.times > 2 && { other: { label: say.talk.reach, onPress: () => go({ to: "settings", section: "general", setting: say.settings.proxy }) } }} />;
}

/** Whom somebody here sent off and who are still at it, on one line. Opened it tells who does what and where, and each leads to where they do it. */
function Out({ room, out }: { room: Room; out: readonly Helper[] }) {
  const say = useSay().talk, people = usePeople(), { go } = useDesk(), statuses = useStore(state => state.statuses), projects = useStore(state => state.projects);
  const steps = out.map(one => ({ id: one.session ?? one.id, title: one.title, description: awayIn(one, projects, room), state: helperStands(one, statuses), who: people.seat({ name: "", maker: one.maker }), startedAt: one.startedAt })), [first] = steps;
  return <ActivityBar activity={{ id: `out/${room.id}`, state: steps.some(({ state }) => state === "needs-you") ? "needs-you" : "running", now: out.length > 1 ? say.outMany(out.length) : [first!.who.name, first!.description, first!.title].filter(Boolean).join(" · "), startedAt: Math.min(...out.map(({ startedAt }) => startedAt)), steps }}
    onOpenStep={({ id }) => { if (statuses[id]) go({ to: "room", room: id }); }} />;
}

export function Talk({ room, entries, flow, entry }: { room: Room; entries: ConversationEntry[]; flow: RefObject<ConversationFlowHandle | null>; entry?: string }) {
  /** It can be read, and nobody goes on with it. */
  const isOver = !!room.isBefore || !!room.isGone;
  const say = useSay(), { words } = useConversationSettings(), people = usePeople(), { go } = useDesk(), { sidebar, inspector } = useWorkspace()!, { items, open, place, made, view: { placement } } = useOutputs(), { id } = room, [marks] = useKept("marks"), { quiet } = marks[id] ?? {}, archived = isAway(room, marks);
  const waiting = useStore(state => state.waiting), project = useStore(state => state.projects.find(one => one.id === room.project)), isRead = useStore(state => room.group ? !!state.lines[id] : !!state.sessions[id]), everybody = useStore(state => state.settings?.permissions), companions = useStore(state => state.companions);
  const [drafts] = useKept("drafts"), draftId = roomDraft(id), draft = drafts[draftId], editor = useRef<PromptEditorHandle>(null), finding = useConversationFind(flow);
  const [places] = useState(() => new Map<string, ReadingPlace>(Object.entries(kept("places")))), folds = useReadingPlace(flow, id, { ready: isRead, skip: !!entry, places, onRest: (at, id) => setPlace(id, at) });
  // Begun in another application. What is written here stays here.
  const plugins = useStore(state => state.plugins), elsewhere = begunElsewhere(room, { companions, plugins }), [isTold, putAway] = useKept("staysHere"), pages = useStore(state => pagesIn(room, state).length), isAsked = useStore(state => pagesIn(room, state).some(({ questions }) => questions?.length)), isPages = useStore(state => isAtPages(room, state)) && inspector.open && placement !== "side";
  const lead = useToPages(), toPages = () => lead(id);
  /** What they are at outside of here just now, such as another program. */
  const isAt = ({ session }: Seat) => { const at = plugins.flatMap(({ isOpen, at = [] }) => isOpen ? at : []).find(one => one.session === session); return at && say.said(at.text); };
  const working = room.seats.filter(({ since }) => since !== undefined),   // A turn that was cut off says itself that it can go on, and other words are as good.
    // What a page asks is on that page, for whoever looks at it.
    [first, ...later] = waitsIn(room, waiting).filter(({ cut, asked }) => !cut && !(asked && isPages));

  const toast = useToast(), [lesson, teach] = useState<Lesson>(), failed = (why: Error) => { toast.show({ title: why.message, tone: "danger" }); };
  /** Somebody can be told to remember something of any words here, whoever said them, and so can the project. Those who are here come first. */
  const here = new Set(room.seats.map(({ companion }) => companion)), learners = [...companions.toSorted((one, other) => Number(here.has(other.id)) - Number(here.has(one.id))).map(({ id, name }) => ({ is: "companion" as const, id, name })), ...project?.memory === "daoris" ? [{ is: "project" as const, id: project.id, name: project.name }] : []];
  const helpers = useStore(state => state.helpers), requests = useStore(state => state.requests), rooms = useStore(state => state.rooms), sessions = useStore(state => state.sessions), rowsHere = room.seats.flatMap(({ session }) => sessions[session] ?? []);
  const [asking, ask] = useState<"remove" | "clear" | "fresh">(), unsent = useUnsent(), [going, goBack] = useState<{ item: string; text: string; files: readonly string[] }>();

  // What was new when the person came is marked, and with that they have seen it.
  const [readTo] = useState(() => isUnread(room, marks) ? marks[id]?.read ?? kept("since") : undefined), unreadFrom = readTo === undefined ? undefined : entries.find(({ kind, at = 0 }) => kind !== "turn" && Number(at) > readTo)?.id;
  useEffect(() => {
    const see = () => { if (document.hasFocus() && isUnread(room, kept("marks"))) mark([id], { read: room.last!.at }); };
    see();
    window.addEventListener("focus", see);
    return () => window.removeEventListener("focus", see);
  }, [room, id]);
  // What stands far back is read after the last of it.
  const isThere = isRead && (!entry || entries.some(({ id }) => id === entry));
  useEffect(() => {
    if (!isThere) return;
    const frame = requestAnimationFrame(() => { if (entry) flow.current?.toEntry(entry, { mark: true, focus: true }); else editor.current?.focus("end"); });
    return () => cancelAnimationFrame(frame);
  }, [entry, isThere, flow]);

  // Whom it is for where no name is said is kept with the room: everybody, one of them, or nobody. A few of them together are chosen for as long as the person is here.
  const [few, choose] = useState<string[]>([]), recipients = useMemo(() => room.seats.map(seat => ({ who: people.seat(seat), id: seat.id })), [room.seats, people]), arrangement = useStore(state => state.settings?.arrangement ?? "usual");
  const rule = room.group?.replyMode, to = few.length ? few : rule?.kind === "bot" ? [rule.botId] : [];
  const speakTo = (ids: readonly string[]) => {
    const seats = ids.flatMap(id => recipients.find(({ who }) => who.id === id)?.id ?? []), [one] = seats;
    choose(seats.length > 1 ? seats : []);
    if (seats.length < 2) void letAnswer(room.group!.id, one ? { kind: "bot", botId: one } : { kind: ids.length ? "mentions" : "all" }, say).catch(failed);
    editor.current?.focus("end");
  };
  // What several in a room run on is said of each companion. With one it is said here.
  const alone = room.group ? undefined : room.seats[0], companion = alone?.companion === undefined ? undefined : alone.name, [nexts] = useKept("next"), next = alone && nexts[id], run = useStore(state => state.runs[alone?.session ?? ""]), rows = useStore(state => state.sessions[alone?.session ?? ""]), runs = alone && runsOf(alone, next, everybody, run), filling = useMemo(() => fillingOf(rows, run, say), [rows, run, say]), queued = useStore(state => state.queues[alone?.session ?? ""]);
  /** The words it can go back to before, as Orca lists them. It can still refuse one, and says why then. All of the rows are here, so what cannot be gone behind stands among them. */
  const sent = useStore(state => state.sent[alone?.session ?? ""]), targets = useMemo(() => { const items = rows ?? []; return agentSessionRewindTargetIds({ items, submissions: sent ?? [] }, agentSessionRewindContextFloor({ items, epoch: null }, undefined), run?.rewind?.supported === true && !!run.rewind.portable); }, [rows, sent, run?.rewind]);
  // Cut off in the middle of it, how far that came is found out by Orca as the conversation is opened, which it may have been since this was read.
  const never = run?.rewind?.supported === false && run.rewind.reason !== "outcome-unknown" ? run.rewind.reason : undefined;
  const whyNotBack = (item: string) => working.length ? say.back.whyNot.busy : never !== undefined ? say.back.whyNot[never] ?? say.back.whyNot.unsupported : !targets.has(item) ? say.back.whyNot["invalid-target"] : undefined;
  /** The conversation is back, and the files may not be. Orca tells of that once, and so it is told here: where some are and some are not, until the person has read it. */
  const wentBack = ({ filesRestored, filesPartlyRestored: left }: Result<"talk.rewind">) => {
    editor.current?.focus("end");
    if (left) toast.show({ title: say.back.partly(left.folder, left.backupDir), tone: "danger", duration: 0 });
    else if (filesRestored === false) toast.show({ title: say.back.behind, tone: "danger" });
  };
  // What can be written with a sign: who is here, a file of what this is about, and what the agent can be told by its name.
  const commands = useStore(state => state.commands[alone?.session ?? ""]), hint = useStore(state => state.hints[alone?.session ?? ""]), session = alone && !isOver ? alone.session : undefined, isIdle = !working.length;
  useEffect(() => { if (session && isIdle) void readCommands(session).catch(() => {}); }, [session, isIdle, alone?.maker]);
  // Whoever works in a copy has the files of that copy.
  const tree = useStore(state => treeOf(room, state, project)), files = useMemo(() => filesIn(project, say, tree), [project, tree, say]);
  const sources = useMemo(() => [...room.group ? callable(recipients, say) : [], ...filesFor(files, room.seats.some(({ companion }) => companion !== undefined), say), ...session ? commandsFor(commands, run, alone?.maker, say) : []], [room.group, recipients, files, room.seats, commands, run, alone?.maker, session, say]);
  /** What the person said here, the last first, to be said again or put otherwise. */
  const history = useMemo(() => ({ records: entries.flatMap(entry => entry.kind === "message" && entry.message.from.id === people.me.id && entry.message.text.trim() ? { id: entry.id, draft: entry.message.text, ...entry.at !== undefined && { at: entry.at } } : []).toReversed().slice(0, 100) }), [entries]);
  /** What one runs on until its turn is over, where something else was chosen in the middle of it. */
  const [was, note] = useState<{ since: number; runs: Runs }>(), still = alone && was?.since === alone.since ? was?.runs : next && alone ? runsOf(alone, undefined, everybody, run) : undefined;
  /** Another maker's agent takes over with the next words. Whatever else is chosen holds from the next turn. */
  const runOn = async (choice: Choice) => {
    if (!alone) return;
    if (choice.maker !== undefined && choice.maker !== alone.maker) return setNext(id, choice);
    setNext(id);
    if (alone.since !== undefined && !still) note({ since: alone.since, runs: runs! });
    const { model, effort, permissions } = alone;
    for (const [key, value] of Object.entries(optionsOf({ ...choice.model !== model && { model: choice.model }, ...choice.effort !== effort && { effort: choice.effort }, ...choice.permissions !== permissions && { permissions: choice.permissions }, pace: choice.pace, ...choice.plans !== runs!.plans && { plans: choice.plans } }, true, run && paceOf(run.current)))) await act("setOption", id, { key, value });
    // Its status says nothing of how soon it answers, nor that it only plans.
    if (choice.pace !== undefined || choice.plans !== undefined) await readRun(id);
  };
  const send = async (text: string, files: readonly string[], how: string, draft: PromptDraft) => { await speak(room, text, files, { to: few, picked: pickedIn(draft, room.seats.map(({ id }) => id)), queue: how === "queue", next }); setNext(id); flow.current?.toLatest(); };
  const textIn = ({ body }: NonNullable<typeof queued>[number]) => body.blocks.map(({ text }) => text ?? "").join("\n"), picturesIn = ({ body }: NonNullable<typeof queued>[number]) => body.blocks.flatMap(({ path }) => path ?? []);
  const queue = queued?.map((one): QueuedPrompt => ({ id: one.messageId, text: textIn(one), attachments: picturesIn(one).length || undefined, state: one.state === "returned" || one.paused || one.queuePaused ? "held" : "waiting" }));
  const takeBack = async (messageId: string) => {
    const one = queued?.find(one => one.messageId === messageId);
    await act("queuedMessageDelete", id, { messageId });
    if (!one) return;
    setDraft(draftId, [[textIn(one), ...draft?.length ? ["\n"] : []].join(""), ...draft ?? []]);
    giveFiles(draftId, picturesIn(one));
    editor.current?.focus("end");
  };
  const reorder = async (ids: string[]) => {
    // The one that was moved stands before another one than it did.
    const was = queued!.map(({ messageId }) => messageId), moved = ids.find((one, at) => was.filter(other => other !== one).join() === ids.filter(other => other !== one).join() && was[at] !== one);
    if (moved) await act("queuedMessageMove", id, { messageId: moved, beforeMessageId: ids[ids.indexOf(moved) + 1] ?? null });
  };
  const quoteIn = (quote: Quote) => { const all = kept("quotes"); keep("quotes", { ...all, [draftId]: [...all[draftId] ?? [], { ...quote, id: crypto.randomUUID() }] }); editor.current?.focus("end"); };
  const again = async (item: string) => { const said = entries.find(one => one.id === item); if (said?.kind === "message") await speak(room, said.message.text, said.message.attachments?.map(({ id }) => id) ?? []); };
  /** An answer can have pages in it, which are in the conversation of whoever gave it. */
  const content = useCallback(({ id, from, state }: { id: string; from: { id: string }; state?: string }) => from.id === people.me.id ? undefined : answerWith(id, (room.seats.find(seat => people.seat(seat).id === from.id) ?? room.seats[0])?.session ?? "", state === "streaming"), [room.seats, people]);
  const show = (call: string | undefined, target: string) => { const item = call && outputOfCall(items, call); if (item) open(item.id, target); };

  return <div className="talk" onKeyDown={finding.onKeyDown}>
    <Conversation header={
      <ConversationHeader title={titleOf(room)} people={room.seats.map(people.seat)} onRename={name => rename(room, name)}
        menu={[
          { id: "find", label: say.talk.search, icon: "search", shortcut: "Mod+F", onSelect: () => finding.show() }, made.length > 0 && { id: "made", label: say.talk.results, icon: "layers", onSelect: () => place("side") }, pages > 0 && { id: "pages", label: say.pages.title, icon: "globe", onSelect: toPages }, { type: "separator" },
          !!room.folder && !room.isGone && { id: "folder", label: say.talk.folder, icon: "folderOpen", onSelect: () => void bridge.open(room.folder) },
          !!room.group && { id: "anew", label: say.talk.anew, icon: "edit", onSelect: () => void beginAnew(room).then(room => go({ to: "room", room }), failed) },
          // A companion remembers, whichever conversation it is in. The one they always have is begun again in its place.
          alone?.companion !== undefined && !isOver ? { id: "fresh", label: say.talk.fresh, icon: "refresh", disabled: !isIdle, onSelect: () => { if (room.isAlways) return ask("fresh"); goOnFrom(room, unsent); go({ to: "start" }); } } : !!run?.conversationCommands?.includes("clear") && !isOver && { id: "clear", label: say.box.clear, icon: "refresh", disabled: !isIdle, onSelect: () => ask("clear") },
          { id: "quiet", label: quiet ? say.talk.loud : say.talk.quiet, icon: quiet ? "bell" : "bellOff", onSelect: () => mark([id], { quiet: !quiet }) },
          { id: "unread", label: say.talk.unread, icon: "circleDot", disabled: !room.last, onSelect: () => { go({ to: "home" }); mark([id], { read: 0 }); } }, { type: "separator" },
          { id: "archive", label: archived ? say.talk.unarchive : say.talk.archive, icon: "archive", onSelect: () => { mark([id], { archived: !archived }); if (!archived) go({ to: "home" }); } },
          { id: "remove", label: say.remove.talk, icon: "trash", danger: true, onSelect: () => { const cannot = keptFrom([room], say); if (cannot) toast.show({ title: cannot }); else ask("remove"); } },
        ]}>
        <Told />
        <span className="talk-ways">
          {pages > 0 && <Button size="sm" variant="ghost" icon="globe" aria-expanded={isPages} onClick={() => { if (isPages) inspector.setOpen(false); else toPages(); }}>{say.pages.title} {pages}{isAsked && !isPages && <> <StatusDot tone="warning" label={say.pages.waits} /></>}</Button>}
          {made.length > 0 && <Button size="sm" variant="ghost" icon="layers" onClick={() => place("side")}>{say.talk.results} {made.length}</Button>}
          <IconButton size="sm" icon="search" label={say.talk.search} shortcut="Mod+F" hintSide="bottom" pressed={finding.open} onClick={() => finding.show()} />
        </span>
        <IconButton size="sm" icon="panelRight" label={say.talk.beside} shortcut="Mod+Shift+B" hintSide="bottom" pressed={inspector.open} onClick={inspector.toggle} />
      </ConversationHeader>}
      dock={<>
        <OutputTasks />
        {!first && working.map(seat => !seat.waits && <AtWork key={seat.id} seat={seat} folder={room.folder || seat.folder} at={isAt(seat)} onStop={() => stop(room, seat)} />)}
        {!first && !!room.out?.length && <Out room={room} out={room.out} />}
        {!first && alone && next?.maker && <Next room={id} seat={alone} maker={next.maker} />}
        {isOver ? <Callout icon="archive" title={room.isGone ? say.copies.gone : say.before.readOnly} actions={<Button size="sm" variant="outline" onClick={() => { goOnFrom(room, unsent); go({ to: "start" }); }}>{say.before.goOn}</Button>}>{hasUnsent(room, unsent) ? say.before.withWords : undefined}</Callout> : <Box key={id} draftId={draftId} editorRef={editor} placeholder={elsewhere !== undefined ? say.elsewhere.onlyHere : say.talk.placeholder} run={runs} still={still} now={alone?.maker} choice={next ?? alone} who={companion} filling={filling}
          onRun={choice => { void runOn(choice).catch(failed); }}
          activity={working.length ? "running" : "idle"} send={{ ways: ["queue", "steer"] }} onStop={() => stop(room)}
          notice={!first && (working.some(({ waits }) => waits) ? working.map(seat => seat.waits && <Held key={seat.id} seat={seat} waits={seat.waits} />) : elsewhere !== undefined && !isTold ? <ComposerNotice icon="phone" description={say.elsewhere.hereNote} onDismiss={() => putAway(true)}>{say.elsewhere.here(people.app(elsewhere))}</ComposerNotice> : <Near seats={room.seats} />)}
          queue={queue && { items: queue, paused: queued!.some(({ queuePaused }) => queuePaused), onPausedChange: paused => { if (!paused) act("queuedMessagesResume", id).catch(failed); }, onReorder: ids => { reorder(ids).catch(failed); }, onEdit: takeBack, onRemove: messageId => act("queuedMessageDelete", id, { messageId }), onSendNow: messageId => act("queuedMessageSend", id, { messageId }) }}
          request={first && <WaitingCard key={first.id} wait={first} more={later.length} drafted={!!draft} overComposer />} requestKey={first?.id}
          sources={sources} history={history} ghost={hint && !draft?.length && isIdle ? hint : undefined} onCompact={run?.conversationCommands?.includes("compact") ? async () => { await tellTalk(id, "compact"); } : undefined}
          end={room.group && <RecipientPicker people={recipients} everyone={say.talk.everyone} everyoneDetail={say.talk.everyoneSays[arrangement]!} others={[{ id: "named", label: say.talk.named, detail: say.talk.namedNote, icon: "person" }]}
            value={to.length ? to.flatMap(id => recipients.find(one => one.id === id)?.who.id ?? []) : rule?.kind === "mentions" ? ["named"] : []} onChange={speakTo} />}
          footer={project && <PromptChip icon="folder" folds onClick={() => go({ to: "settings", section: "projects" })}>{project.name}</PromptChip>}
          onSend={send} />}
      </>}>
      <ConversationFlow key={id} ref={flow} entries={entries} loading={!isRead} folds={folds} together={room.seats.length > 1} unreadFrom={unreadFrom} content={content}
        onOpenTarget={(target, call) => show(call, target)} onOpenChange={(path, call) => show(call, path)} onOpenAttachment={({ id }) => void bridge.open(id)} {...!isOver && { onQuote: quoteIn }} {...session && { onResend: again, onContinue: turn => goOn(session, turn.replace(/^turn-/, ""), say) }} menu={({ id: item, from, text, state, attachments, via }) => [
          !!room.group && recipients.some(({ who }) => who.id === from.id) && { id: "reply", label: say.box.reply, icon: "chat", onSelect: () => { editor.current?.insert(calling(recipients.find(({ who }) => who.id === from.id)!)); editor.current?.focus("end"); } },
          // An answer that is whole can be gone on from elsewhere.
          from.kind !== "person" && !!session && run?.forkSupport !== "unsupported" && state !== "streaming" && { id: "branch", label: words.message.branch, icon: "branch", disabled: !isIdle, onSelect: () => void branch(room, item, say).then(room => go({ to: "room", room }), failed) },
          learners.length > 0 && state !== "streaming" && { id: "learn", label: say.learn.menu, icon: "bulb", onSelect: () => teach({ whose: learners, quote: text }) },
          // Orca goes back in a conversation with one of them. In a room each has their own, and what was written on a phone stays there as well.
          from.kind === "person" && !via && !!alone && !isOver && { id: "back", label: say.back.menu, icon: "undo", disabledReason: whyNotBack(item), onSelect: () => goBack({ item, text, files: attachments?.map(({ id }) => id) ?? [] }) },
        ]}
        onHandoff={handoff => { const row = rowsHere.find(({ itemId }) => itemId === handoff)?.body, there = row?.kind === "agent-start" ? helpers.find(({ id }) => id === row.dispatchId)?.session : row?.kind === "status" ? [requests[row.botRequest?.messageId ?? ""]?.chatId, companions.find(({ id }) => id === row.botRequest?.toBotId)?.chat].find(chat => rooms.some(({ id }) => id === chat)) : undefined; if (there) go({ to: "room", room: there }); }}
        empty={<ConversationEmpty title={say.talk.empty} />}>
        {finding.open && <ConversationFind {...finding.bar} entries={entries} />}
        {!sidebar.over && <ConversationOutline flow={flow} entries={entries} />}
      </ConversationFlow>
    </Conversation>
    <GoBack session={id} companion={companion} item={going?.item} onClose={() => goBack(undefined)} onBegin={() => putBack(id, going!.text, going!.files)} onBack={wentBack} />
    <ConfirmDialog open={asking === "remove"} onOpenChange={() => ask(undefined)} tone="danger" title={room.group ? say.remove.askRoom : say.remove.askTalk} description={room.group ? say.remove.noteRoom : say.remove.noteTalk(companion)} confirmLabel={say.remove.talk} onConfirm={async () => { await remove(room, say); go({ to: "home" }); }} />
    <ConfirmDialog open={asking === "clear"} onOpenChange={() => ask(undefined)} title={say.box.askClear} description={say.box.noteClear} confirmLabel={say.box.clear} onConfirm={() => tellTalk(id, "clear")} />
    <ConfirmDialog open={asking === "fresh"} onOpenChange={() => ask(undefined)} title={say.talk.askFresh} description={say.talk.noteFresh} confirmLabel={say.talk.fresh} onConfirm={async () => { const { sessionId } = await orca<{ sessionId: string }>("bots.chat.reset", { botId: alone!.companion }); await readCompanions(); go({ to: "room", room: sessionId }); }} />
    <Teach lesson={lesson} onClose={() => teach(undefined)} onKept={() => toast.show({ title: say.learn.kept })} />
  </div>;
}
