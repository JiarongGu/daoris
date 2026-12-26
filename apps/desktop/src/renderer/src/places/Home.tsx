// Where new work begins. The question and the box stay together; with nothing there yet they have the page to themselves. Below
// them: what waits for the person, what is under way and what came back.
import { useEffect, useMemo, useRef, useState } from "react";
import { ConversationStateMark, ParticipantMark, ParticipantStack } from "@daoris/ui/conversation";
import { Button, Heading, IconButton, Section, Text, Timestamp } from "@daoris/ui/foundation";
import { List } from "@daoris/ui/navigation";
import { PlacePicker, RecipientPicker, type PromptEditorHandle } from "@daoris/ui/prompt";
import { baseName, begin, itemOf, setDraft, startWith, useDesk, waitsIn } from "../core/desk.ts";
import { useKept } from "../core/kept.ts";
import { usePeople } from "../core/people.ts";
import { choiceFor, runsOf } from "../core/running.ts";
import { useStore, type Room } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { Box } from "../parts/Box.tsx";
import { Directory, useSignIn } from "../parts/Directory.tsx";
import { Inbox } from "./Inbox.tsx";
import { Mark } from "../parts/Mark.tsx";
import { Unasked } from "../parts/Unasked.tsx";

const few = 5, blank: readonly [] = [];

function Rooms({ title, rooms }: { title: string; rooms: readonly Room[] }) {
  const say = useSay(), people = usePeople(), { go } = useDesk(), [all, show] = useState(false), state = useStore(state => state), [drafts] = useKept("drafts");
  if (!rooms.length) return null;
  const items = (all ? rooms : rooms.slice(0, few)).map(room => itemOf(room, state, people, drafts, say));
  return <Section title={title} actions={<Text tone="faint">{rooms.length}</Text>}>
    <List label={title} items={items.map(item => ({ id: item.id, label: item.title, description: item.now ?? item.preview?.slice(0, 200), start: <ConversationStateMark state={item.unread ? "done" : item.state ?? "idle"} />, meta: item.at && <Timestamp at={item.at} /> }))} activateOnPress onOpen={({ id }) => go({ to: "room", room: Number(id) })} />
    {rooms.length > few && <Button size="sm" variant="ghost" aria-expanded={all} onClick={() => show(!all)}>{all ? say.start.less : say.start.all(rooms.length)}</Button>}
  </Section>;
}

function Greeting({ alone }: { alone: boolean }) {
  const say = useSay(), people = usePeople(), { start } = useDesk(), cast = useStore(state => state.cast)!;
  const who = start.people.flatMap(({ companion, role }) => { const own = cast.companions.find(({ id }) => id === companion), as = cast.roles.find(({ id }) => id === role); return own ? people.companion(own, role) : as ? people.role(as) : []; });
  const { place } = start, project = cast.projects.find(({ id }) => id === place?.project)?.name ?? place?.name ?? (place?.folder && baseName(place.folder)), names = new Intl.ListFormat(document.documentElement.lang).format(who.map(({ name }) => name));
  return <Heading level={1} size="3xl" className="greeting" data-alone={alone || undefined}>
    {who.length > 1 ? <ParticipantStack people={who} size={alone ? "lg" : "md"} /> : who[0] ? <ParticipantMark who={who[0]} size={alone ? "lg" : "md"} /> : alone && <Mark />}
    <span>{who.length ? project ? say.start.withWhoIn(names, project) : say.start.withWho(names) : project ? say.start.askIn(project) : say.start.ask}</span>
  </Heading>;
}

export function Home({ fresh }: { fresh: boolean }) {
  const say = useSay(), people = usePeople(), { start, go, openFolder } = useDesk(), { place = {} } = start, cast = useStore(state => state.cast)!, rooms = useStore(state => state.rooms), waiting = useStore(state => state.waiting);
  const [drafts] = useKept("drafts"), draft = drafts.start ?? blank, editor = useRef<PromptEditorHandle>(null), [browsing, browse] = useState(false), [example, another] = useState(0);
  const { offers, ready } = useSignIn(), shown = useMemo(() => rooms.filter(({ archived, last }) => !archived && last).sort((a, b) => b.last!.at - a.last!.at), [rooms]);
  const active = shown.filter(room => room.seats.some(({ since }) => since !== undefined) && !waitsIn(room, waiting).length), back = shown.filter(room => !active.includes(room) && !waitsIn(room, waiting).length);
  const alone = fresh || !shown.length && !waiting.length, focus = () => editor.current?.focus("end");
  // Signed in just now, one can go on to say what it is about.
  useEffect(() => { if (ready) editor.current?.focus("end"); }, [ready]);
  const chosen = start.people.flatMap(({ companion, role }) => { const own = cast.companions.find(({ id }) => id === companion), as = cast.roles.find(({ id }) => id === role); return own ? { who: people.companion(own, role) } : as ? { who: people.role(as) } : []; });
  // Whoever is spoken to first, and with nobody chosen whoever leads.
  const accounts = useStore(state => state.accounts), signedIn = accounts.find(({ accounts }) => accounts.some(({ needsSignIn }) => !needsSignIn))?.agent, usual = cast.projects.find(({ id }) => id === place.project)?.companions?.[0];
  const lead = cast.roles.find(({ id }) => id === (start.people[0] ?? usual)?.role) ?? cast.roles[0] ?? (signedIn ? { maker: signedIn } : undefined);
  // Whoever leads may be of a maker whose accounts are not kept here, and needs none of those.
  const makers = useStore(state => state.makers), can = ready || makers.some(({ agent, accounts }) => agent === lead?.maker && !accounts);
  // Whatever goes along is said here, also where it goes for several.
  const run = can || start.people.length ? runsOf(lead, start.choice, cast.permissions) : undefined, team = start.people.length > 1 ? start.people.map(({ role }, at) => runsOf(cast.roles.find(({ id }) => id === role) ?? cast.roles[0], choiceFor(at, start.choice), cast.permissions)) : undefined;
  const folders = [{ id: "", name: say.start.nowhere, description: say.start.nowhereNote, ask: say.start.place }, ...cast.projects.map(({ id, name, folder }) => ({ id: String(id), name, path: folder })),
    ...place.folder ? [{ id: "folder", name: baseName(place.folder), path: place.folder }] : [], ...place.name ? [{ id: "name", name: place.name }] : []];
  return <div className="page">
    <div className="home" data-alone={alone || undefined}>
      <Greeting alone={alone} />
      <Box draftId="start" variant="hero" autoFocus editorRef={editor} run={run} team={team} choice={start.choice} who={chosen[0]?.who.name ?? (cast.roles[0]?.name || say.team.lead)} onRun={choice => startWith({ choice })} placeholder={say.start.placeholder} blocked={can || start.people.length ? undefined : say.start.needAccount}
        end={<RecipientPicker people={chosen} value={chosen.map(({ who }) => who.id)} everyone={say.start.people} browse={() => browse(true)} />}
        footer={<PlacePicker side="bottom" label={say.start.place} folders={folders} folder={place.folder ? "folder" : place.name ? "name" : place.project === undefined ? "" : String(place.project)}
          onFolder={id => { if (id !== "folder" && id !== "name") startWith({ place: id ? { project: Number(id) } : undefined }); focus(); }} onOtherFolder={openFolder}
          entry={{ search: say.start.projectName, onCreate: name => { startWith({ place: { name } }); focus(); }, createLabel: say.start.newProject, createIcon: "folderPlus" }} />}
        onSend={async (text, files) => { const room = await begin(text, files, start, say); startWith({ people: [], place: undefined, choice: undefined }); go({ to: "room", room }); }} />
      {(can ? undefined : offers) ?? (alone && !draft.length && !start.people.length && <div className="tries">
        <Button variant="ghost" icon="arrowRight" onClick={() => { setDraft("start", [say.start.tries[example]!]); focus(); }}>{say.start.tries[example]}</Button>
        <IconButton icon="refresh" label={say.start.another} onClick={() => another((example + 1) % say.start.tries.length)} />
      </div>)}
      {!rooms.some(({ last }) => last) && <Unasked />}
      {!alone && <>
        <Inbox inline />
        <Rooms title={say.start.active} rooms={active} />
        <Rooms title={say.start.results} rooms={back} />
      </>}
    </div>
    <Directory open={browsing} onClose={() => { browse(false); requestAnimationFrame(focus); }} />
  </div>;
}
