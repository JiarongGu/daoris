// A conversation: what was said and done, what waits for the person, and the box to speak in.
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ActivityBar, Conversation, ConversationEmpty, ConversationFind, ConversationFlow, ConversationHeader, ConversationOutline, useConversationFind, useConversationSettings, useReadingPlace, type ConversationEntry, type ConversationFlowHandle, type ReadingPlace } from "@daoris/ui/conversation";
import { Button, Callout, IconButton, useToast } from "@daoris/ui/foundation";
import { useWorkspace } from "@daoris/ui/navigation";
import { outputOfCall, OutputTasks, useOutputs } from "@daoris/ui/outputs";
import { PromptChip, RecipientPicker, type PromptDraft, type PromptEditorHandle, type QueuedPrompt } from "@daoris/ui/prompt";
import { goOnFrom, useUnsent } from "../core/before.ts";
import { callable, isUnread, letAnswer, mark, optionsOf, pickedIn, rename, roomDraft, setDraft, setPlace, speak, titleOf, useDesk, waitsIn } from "../core/desk.ts";
import { dropFiles, giveFiles } from "../core/files.ts";
import { kept, useKept } from "../core/kept.ts";
import { usePeople } from "../core/people.ts";
import { fillingOf, runsOf, type Runs } from "../core/running.ts";
import { stepsIn } from "../core/steps.ts";
import { act, bridge, useStore, type Choice, type Room, type Seat } from "../core/store.ts";
import { doing } from "../core/talk.ts";
import { useSay } from "../core/words.ts";
import { stop } from "../parts/Beside.tsx";
import { Box } from "../parts/Box.tsx";
import { GoBack } from "../parts/GoBack.tsx";
import { Held } from "../parts/Held.tsx";
import { Teach, type Lesson } from "../parts/Learned.tsx";
import { Next, setNext } from "../parts/Next.tsx";
import { Told } from "../parts/Told.tsx";
import { WaitingCard } from "../parts/Waiting.tsx";

/** The one line that says what goes on now, over the box. */
function AtWork({ seat, folder }: { seat: Seat; folder: string }) {
  const say = useSay(), { words } = useConversationSettings(), people = usePeople(), rows = useStore(state => state.sessions[seat.session]), now = useMemo(() => doing(rows, folder, say, words), [rows, folder, say, words]), plan = useMemo(() => stepsIn(rows), [rows]);
  return <ActivityBar activity={{ id: seat.id, who: people.seat(seat), state: "running", now, startedAt: seat.since, plan }} />;
}

export function Talk({ room, entries, flow, entry }: { room: Room; entries: ConversationEntry[]; flow: RefObject<ConversationFlowHandle | null>; entry?: string }) {
  const say = useSay(), people = usePeople(), { go } = useDesk(), { sidebar, inspector } = useWorkspace()!, { items, open, place, made } = useOutputs(), { id } = room, [marks] = useKept("marks"), { archived } = marks[id] ?? {};
  const waiting = useStore(state => state.waiting), project = useStore(state => state.projects.find(one => one.id === room.project)), isRead = useStore(state => room.group ? !!state.lines[id] : !!state.sessions[id]), everybody = useStore(state => state.settings?.permissions), companions = useStore(state => state.companions);
  const [drafts] = useKept("drafts"), draftId = roomDraft(id), draft = drafts[draftId], editor = useRef<PromptEditorHandle>(null), finding = useConversationFind(flow);
  const [places] = useState(() => new Map<string, ReadingPlace>(Object.entries(kept("places")))), folds = useReadingPlace(flow, id, { ready: isRead, skip: !!entry, places, onRest: (at, id) => setPlace(id, at) });
  const working = room.seats.filter(({ since }) => since !== undefined), [first, ...later] = waitsIn(room, waiting);

  const toast = useToast(), [lesson, teach] = useState<Lesson>(), failed = (why: Error) => { toast.show({ title: why.message, tone: "danger" }); };
  /** Somebody can be told to remember something of any words here, whoever said them, and so can the project. Those who are here come first. */
  const here = new Set(room.seats.map(({ companion }) => companion)), learners = [...companions.toSorted((one, other) => Number(here.has(other.id)) - Number(here.has(one.id))).map(({ id, name }) => ({ is: "companion" as const, id, name })), ...project?.memory === "daoris" ? [{ is: "project" as const, id: project.id, name: project.name }] : []];
  const unsent = useUnsent(), [backTo, goBack] = useState<{ item: string; text: string; files: readonly string[] }>();

  // What was new when the person came is marked, and with that they have seen it.
  const [readTo] = useState(() => isUnread(room, marks) ? marks[id]?.read ?? kept("since") : undefined), unreadFrom = readTo === undefined ? undefined : entries.find(({ kind, at = 0 }) => kind !== "turn" && Number(at) > readTo)?.id;
  useEffect(() => {
    const see = () => { if (document.hasFocus() && isUnread(room, kept("marks"))) mark([id], { read: room.last!.at }); };
    see();
    window.addEventListener("focus", see);
    return () => window.removeEventListener("focus", see);
  }, [room, id]);
  useEffect(() => {
    if (!isRead) return;
    const frame = requestAnimationFrame(() => { if (entry) flow.current?.toEntry(entry, { mark: true, focus: true }); else editor.current?.focus("end"); });
    return () => cancelAnimationFrame(frame);
  }, [entry, isRead, flow]);

  // Whom it is for where no name is said is kept with the room: everybody, one of them, or nobody. A few of them together are chosen for as long as the person is here.
  const [few, choose] = useState<string[]>([]), recipients = useMemo(() => room.seats.map(seat => ({ who: people.seat(seat), id: seat.id })), [room.seats, people]), calls = useMemo(() => room.group ? callable(recipients, say) : [], [room.group, recipients, say]), arrangement = useStore(state => state.settings?.arrangement ?? "usual");
  const rule = room.group?.replyMode, to = few.length ? few : rule?.kind === "bot" ? [rule.botId] : [];
  const speakTo = (ids: readonly string[]) => {
    const seats = ids.flatMap(id => recipients.find(({ who }) => who.id === id)?.id ?? []), [one] = seats;
    choose(seats.length > 1 ? seats : []);
    if (seats.length < 2) void letAnswer(id, one ? { kind: "bot", botId: one } : { kind: ids.length ? "mentions" : "all" }, say).catch(failed);
    editor.current?.focus("end");
  };
  // What several in a room run on is said of each companion. With one it is said here.
  const alone = room.group ? undefined : room.seats[0], [nexts] = useKept("next"), next = alone && nexts[id], run = useStore(state => state.runs[alone?.session ?? ""]), rows = useStore(state => state.sessions[alone?.session ?? ""]), runs = alone && runsOf(alone, next, everybody, run), filling = useMemo(() => fillingOf(rows, run, say), [rows, run, say]), queued = useStore(state => state.queues[alone?.session ?? ""]);
  /** What one runs on until its turn is over, where something else was chosen in the middle of it. */
  const [was, note] = useState<{ since: number; runs: Runs }>(), still = alone && was?.since === alone.since ? was?.runs : next && alone ? runsOf(alone, undefined, everybody, run) : undefined;
  /** Another maker's agent takes over with the next words. Whatever else is chosen holds from the next turn. */
  const runOn = async (choice: Choice) => {
    if (!alone) return;
    if (choice.maker !== undefined && choice.maker !== alone.maker) return setNext(id, choice);
    setNext(id);
    if (alone.since !== undefined && !still) note({ since: alone.since, runs: runs! });
    const { model, effort, permissions } = alone;
    for (const [key, value] of Object.entries(optionsOf({ ...choice.model !== model && { model: choice.model }, ...choice.effort !== effort && { effort: choice.effort }, ...choice.permissions !== permissions && { permissions: choice.permissions } }))) await act("setOption", id, { key, value });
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
  const show = (call: string | undefined, target: string) => { const item = call && outputOfCall(items, call); if (item) open(item.id, target); };

  return <div className="talk" onKeyDown={finding.onKeyDown}>
    <Conversation header={
      <ConversationHeader title={titleOf(room)} people={room.seats.map(people.seat)} onRename={name => rename(room, name)}
        menu={[
          { id: "find", label: say.talk.search, icon: "search", shortcut: "Mod+F", onSelect: () => finding.show() }, made.length > 0 && { id: "made", label: say.talk.results, icon: "layers", onSelect: () => place("side") }, { type: "separator" },
          !!room.folder && { id: "folder", label: say.talk.folder, icon: "folderOpen", onSelect: () => void bridge.open(room.folder) },
          { id: "unread", label: say.talk.unread, icon: "circleDot", disabled: !room.last, onSelect: () => { go({ to: "home" }); mark([id], { read: 0 }); } }, { type: "separator" },
          { id: "archive", label: archived ? say.talk.unarchive : say.talk.archive, icon: "archive", onSelect: () => { mark([id], { archived: !archived }); if (!archived) go({ to: "home" }); } },
        ]}>
        <Told />
        <span className="talk-ways">
          {made.length > 0 && <Button size="sm" variant="ghost" icon="layers" onClick={() => place("side")}>{say.talk.results} {made.length}</Button>}
          <IconButton size="sm" icon="search" label={say.talk.search} shortcut="Mod+F" hintSide="bottom" pressed={finding.open} onClick={() => finding.show()} />
        </span>
        <IconButton size="sm" icon="panelRight" label={say.talk.beside} shortcut="Mod+Shift+B" hintSide="bottom" pressed={inspector.open} onClick={inspector.toggle} />
      </ConversationHeader>}
      dock={<>
        <OutputTasks />
        {!first && working.map(seat => !seat.waits && <AtWork key={seat.id} seat={seat} folder={room.folder || seat.folder} />)}
        {!first && alone && next?.maker && <Next room={id} seat={alone} maker={next.maker} />}
        {room.isBefore ? <Callout icon="archive" title={say.before.readOnly} actions={<Button size="sm" variant="outline" onClick={() => { goOnFrom(room, unsent); go({ to: "start" }); }}>{say.before.goOn}</Button>}>{unsent.some(({ sessions }) => sessions.includes(id)) ? say.before.withWords : undefined}</Callout> : <Box key={id} draftId={draftId} editorRef={editor} placeholder={say.talk.placeholder} run={runs} still={still} now={alone?.maker} choice={next ?? alone} who={alone?.name} filling={filling}
          onRun={choice => { void runOn(choice).catch(failed); }}
          activity={working.length ? "running" : "idle"} send={{ ways: ["queue", "steer"] }} onStop={() => stop(room)}
          notice={!first && working.map(seat => seat.waits && <Held key={seat.id} seat={seat} waits={seat.waits} />)}
          queue={queue && { items: queue, onEdit: takeBack, onRemove: messageId => act("queuedMessageDelete", id, { messageId }), onSendNow: messageId => act("queuedMessageSend", id, { messageId }) }}
          request={first && <WaitingCard key={first.id} wait={first} more={later.length} drafted={!!draft} overComposer />} requestKey={first?.id}
          sources={calls}
          end={room.group && <RecipientPicker people={recipients} everyone={say.talk.everyone} everyoneDetail={say.talk.everyoneSays[arrangement]!} others={[{ id: "named", label: say.talk.named, detail: say.talk.namedNote, icon: "person" }]}
            value={to.length ? to.flatMap(id => recipients.find(one => one.id === id)?.who.id ?? []) : rule?.kind === "mentions" ? ["named"] : []} onChange={speakTo} />}
          footer={project && <PromptChip icon="folder" folds onClick={() => go({ to: "settings", section: "projects" })}>{project.name}</PromptChip>}
          onSend={send} />}
      </>}>
      <ConversationFlow key={id} ref={flow} entries={entries} loading={!isRead} folds={folds} together={room.seats.length > 1} unreadFrom={unreadFrom}
        onOpenTarget={(target, call) => show(call, target)} onOpenChange={(path, call) => show(call, path)} onOpenAttachment={({ id }) => void bridge.open(id)} menu={({ id: item, from, text, state, attachments }) => [
          learners.length > 0 && state !== "streaming" && { id: "learn", label: say.learn.menu, icon: "bulb", onSelect: () => teach({ whose: learners, quote: text }) },
          // Orca goes back in a conversation with one of them. In a room each has their own.
          from.kind === "person" && !!alone && !room.isBefore && { id: "back", label: say.back.menu, icon: "undo", disabled: working.length > 0, onSelect: () => goBack({ item, text, files: attachments?.map(({ id }) => id) ?? [] }) },
        ]}
        empty={<ConversationEmpty title={say.talk.empty} />}>
        {finding.open && <ConversationFind {...finding.bar} entries={entries} />}
        {!sidebar.over && <ConversationOutline flow={flow} entries={entries} />}
      </ConversationFlow>
    </Conversation>
    <GoBack session={id} item={backTo?.item} onClose={() => goBack(undefined)} onBack={() => { setDraft(draftId, [backTo!.text]); dropFiles(draftId); giveFiles(draftId, backTo!.files); editor.current?.focus("end"); }} />
    <Teach lesson={lesson} onClose={() => teach(undefined)} onKept={() => toast.show({ title: say.learn.kept })} />
  </div>;
}
