// Where new work begins. The question and the box stay together; with nothing there yet they have the page to themselves. Below
// them: what waits for the person, what is under way and what came back.
import { useEffect, useMemo, useRef, useState } from "react";
import { ParticipantMark, ParticipantStack, type Participant } from "@daoris/ui/conversation";
import { Button, Heading, IconButton, Section, Text } from "@daoris/ui/foundation";
import { List } from "@daoris/ui/navigation";
import { PlacePicker, PromptChip, RecipientPicker, type PromptEditorHandle } from "@daoris/ui/prompt";
import { addToDraft, baseName, begin, callable, filesFor, filesIn, isAtIt, isAway, isUnread, itemOf, mark, pickedIn, roomDraft, setDraft, startWith, useDesk, usualMaker, waitsIn } from "../core/desk.ts";
import { useKept } from "../core/kept.ts";
import { usePeople } from "../core/people.ts";
import { runsOf } from "../core/running.ts";
import { homeOf, orca, readIdeas, useStore, type Idea, type Room } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { BeforeNotice } from "../parts/Before.tsx";
import { Box } from "../parts/Box.tsx";
import { Directory, useSignIn, useWhom } from "../parts/Directory.tsx";
import { Inbox } from "./Inbox.tsx";
import { Mark } from "../parts/Mark.tsx";
import { Stood } from "../parts/Stood.tsx";
import { Unasked } from "../parts/Unasked.tsx";

const few = 5, blank: readonly [] = [];

/** Whom something is with, in the room of one. */
const Who = ({ people }: { people: Participant[] }) => people.length > 1 ? <ParticipantStack people={people} most={2} size="xs" /> : people[0] ? <ParticipantMark who={people[0]} size="sm" /> : null;

/** With `fresh` they can be gone through: those that the person has not looked at yet by themselves, and all of them as looked at. */
function Rooms({ title, rooms: every, fresh = false }: { title: string; rooms: readonly Room[]; fresh?: boolean }) {
  const say = useSay(), people = usePeople(), { go } = useDesk(), [all, show] = useState(false), [isNarrow, narrow] = useState(false), state = useStore(state => state), [marks] = useKept("marks"), [drafts] = useKept("drafts"), unread = fresh ? every.filter(room => isUnread(room, marks)) : [], rooms = isNarrow && unread.length ? unread : every;
  if (!rooms.length) return null;
  const items = (all ? rooms : rooms.slice(0, few)).map(room => itemOf(room, state, marks, people, drafts, say));
  return <Section title={title} actions={<>
    {unread.length > 0 && <><Button size="xs" variant="ghost" aria-pressed={isNarrow} onClick={() => narrow(!isNarrow)}>{say.start.unread(unread.length)}</Button><Button size="xs" variant="ghost" icon="check" onClick={() => mark(unread.map(({ id }) => id), { read: Date.now() })}>{say.start.seen}</Button></>}
    <Text tone="faint">{rooms.length}</Text></>}>
    <List label={title} items={items.map(item => ({ id: item.id, label: item.title, description: item.now ?? item.preview?.slice(0, 200), start: <Who people={item.participants ?? []} />, meta: <Stood item={item} /> }))} activateOnPress onOpen={({ id }) => go({ to: "room", room: id })} />
    {rooms.length > few && <Button size="sm" variant="ghost" aria-expanded={all} onClick={() => show(!all)}>{all ? say.start.less : say.start.all(rooms.length)}</Button>}
  </Section>;
}

/** What the companions thought could be done next, as they looked around. Taken up it is in the box of the conversation there always is with that one, behind
 *  what the person has there already, to be read and said by them. */
function Ideas() {
  const say = useSay().start, { go } = useDesk(), people = usePeople(), ideas = useStore(state => state.ideas), companions = useStore(state => state.companions);
  if (!ideas.length) return null;
  const answer = async ({ companion, id }: Idea, how: "start" | "dismiss") => { await orca(`bots.suggestions.${how}`, { botId: companion, suggestionId: id }); await readIdeas(); };
  const take = async (idea: Idea) => { const room = await homeOf(idea.companion); addToDraft(roomDraft(room), [idea.ask]); go({ to: "room", room }); await answer(idea, "start"); };
  return <Section title={say.ideas} description={say.ideasNote}>
    <List label={say.ideas} activateOnPress items={ideas.map(one => { const who = companions.find(({ id }) => id === one.companion); return { id: `${one.companion}/${one.id}`, label: one.title, description: one.why, start: who && <ParticipantMark who={people.companion(who)} size="sm" />, data: one }; })}
      onOpen={({ data }) => void take(data!)} actions={({ data }) => <IconButton size="sm" icon="close" label={say.noIdea} action={() => answer(data!, "dismiss")} />} />
  </Section>;
}

function Greeting({ alone }: { alone: boolean }) {
  const say = useSay(), people = usePeople(), { start } = useDesk(), companions = useStore(state => state.companions), projects = useStore(state => state.projects);
  const who = start.people.flatMap(id => { const one = companions.find(one => one.id === id); return one ? people.companion(one) : []; });
  const { place } = start, project = projects.find(({ id }) => id === place?.project)?.name ?? (place?.folder && baseName(place.folder)), names = say.start.names(who.map(({ name }) => name));
  return <Heading level={1} size="3xl" className="greeting" data-alone={alone || undefined}>
    {who.length > 1 ? <ParticipantStack people={who} size={alone ? "lg" : "md"} /> : who[0] ? <ParticipantMark who={who[0]} size={alone ? "lg" : "md"} /> : alone && <Mark />}
    <span>{who.length ? project ? say.start.withWhoIn(names, project) : say.start.withWho(names) : project ? say.start.askIn(project) : say.start.ask}</span>
  </Heading>;
}

export function Home({ fresh }: { fresh: boolean }) {
  const say = useSay(), people = usePeople(), { start, go, openFolder } = useDesk(), { place = {} } = start, projects = useStore(state => state.projects), companions = useStore(state => state.companions), everybody = useStore(state => state.settings!.permissions), [marks] = useKept("marks"), rooms = useStore(state => state.rooms), waiting = useStore(state => state.waiting), hasIdeas = useStore(state => state.ideas.length > 0);
  const [drafts] = useKept("drafts"), draft = drafts.start ?? blank, editor = useRef<PromptEditorHandle>(null), [browsing, browse] = useState(false), whom = useWhom(), [example, another] = useState(0);
  const { offers, ready, needs } = useSignIn(), shown = useMemo(() => rooms.filter(room => !room.helps && !isAway(room, marks) && room.last).sort((a, b) => b.last!.at - a.last!.at), [rooms, marks]);
  const active = shown.filter(room => isAtIt(room) && !waitsIn(room, waiting).length), back = shown.filter(room => !active.includes(room) && !waitsIn(room, waiting).length);
  const alone = fresh || !shown.length && !waiting.length && !hasIdeas, focus = () => editor.current?.focus("end");
  // Signed in just now, one can go on to say what it is about.
  useEffect(() => { if (ready) editor.current?.focus("end"); }, [ready]);
  const chosen = useMemo(() => start.people.flatMap(id => { const one = companions.find(one => one.id === id); return one ? { id, who: people.companion(one) } : []; }), [start.people, companions, people]);
  const calls = useMemo(() => chosen.length > 1 ? callable(chosen, say) : [], [chosen, say]), files = useMemo(() => filesFor(filesIn(projects.find(({ id }) => id === place.project), say), start.people.length > 0, say), [projects, place.project, start.people, say]);
  // An agent alone is of the maker that was chosen last, or of the first there is an account with. A companion has theirs.
  const maker = start.choice?.maker ?? usualMaker(), can = ready, run = can && !chosen.length ? runsOf({ maker }, start.choice, everybody) : undefined;
  // A companion has a memory of their own, and can go without what is known in the project.
  const known = chosen.length > 0 && projects.some(({ id, memory }) => id === place.project && memory !== "none");
  const folders = [{ id: "", name: say.start.nowhere, description: say.start.nowhereNote, ask: say.start.place }, ...projects.map(({ id, name, folder }) => ({ id, name, path: folder })), ...place.folder ? [{ id: "folder", name: baseName(place.folder), path: place.folder }] : []];
  return <div className="page">
    <div className="home" data-alone={alone || undefined}>
      <Greeting alone={alone} />
      <Box draftId="start" variant="hero" autoFocus editorRef={editor} run={run} choice={start.choice} onRun={choice => startWith({ choice })} placeholder={say.start.placeholder} blocked={can || chosen.length ? undefined : needs} sources={[...calls, ...files]}
        end={<RecipientPicker people={whom.all} value={whom.chosen} onChange={ids => { whom.choose(ids); focus(); }} everyone={say.people.alone} unsaid={say.start.people} browse={companions.length ? undefined : () => browse(true)} more={{ label: say.people.more, onSelect: () => browse(true) }} />}
        footer={<><PlacePicker side="bottom" label={say.start.place} folders={folders} folder={place.folder ? "folder" : place.project ?? ""} onFolder={id => { if (id !== "folder") startWith({ place: id ? { project: id } : undefined }); focus(); }} onOtherFolder={openFolder} />
          {known && <PromptChip icon="bulb" folds aria-pressed={!start.alone} hint={say.start.knownNote} onClick={() => { startWith({ alone: !start.alone }); focus(); }}>{start.alone ? say.start.without : say.start.known}</PromptChip>}</>}
        onSend={async (text, files, _, draft) => { const room = await begin(text, files, start, say, pickedIn(draft, start.people)); startWith({ people: [], place: undefined, choice: undefined, alone: undefined }); go({ to: "room", room }); }} />
      {offers ?? (alone && !draft.length && !start.people.length && <div className="tries">
        <Button variant="ghost" icon="arrowRight" onClick={() => { setDraft("start", [say.start.tries[example]!]); focus(); }}>{say.start.tries[example]}</Button>
        <IconButton icon="refresh" label={say.start.another} onClick={() => another((example + 1) % say.start.tries.length)} />
        {!companions.length && <Button variant="ghost" icon="heart" onClick={() => go({ to: "settings", section: "companions", id: "new" })}>{say.start.firstOne}</Button>}
      </div>)}
      <BeforeNotice />
      {!rooms.some(({ last }) => last) && <Unasked />}
      {!alone && <>
        <Inbox inline />
        <Rooms title={say.start.active} rooms={active} />
        <Ideas />
        <Rooms title={say.start.results} rooms={back} fresh />
      </>}
    </div>
    <Directory open={browsing} onClose={() => { browse(false); requestAnimationFrame(focus); }} />
  </div>;
}
