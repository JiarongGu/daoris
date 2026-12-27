// The companions, what each is on now, and the way to speak to them: in the one conversation that is always there, in a new one, or in any there was.
import { useEffect, useMemo, useState } from "react";
import { ConversationStateMark } from "@daoris/ui/conversation";
import { SearchField } from "@daoris/ui/forms";
import { Button, Empty, IconButton, Section, Stack, Text, Timestamp, useToast } from "@daoris/ui/foundation";
import { List } from "@daoris/ui/navigation";
import { CrewLine } from "@daoris/ui/operations";
import { itemOf, startWith, titleOf, useDesk } from "../core/desk.ts";
import { useKept } from "../core/kept.ts";
import { usePeople } from "../core/people.ts";
import { homeOf, letRest, searchSaid, useStore, type Companion, type Found, type Room } from "../core/store.ts";
import { useSay } from "../core/words.ts";

/** All the conversations with one of them, looked through by any word that was said there. */
function Talks({ of: { id, name } }: { of: Companion }) {
  const all = useSay(), say = all.members, people = usePeople(), { go } = useDesk(), state = useStore(state => state), [marks] = useKept("marks"), [drafts] = useKept("drafts"), [query, seek] = useState(""), [found, tell] = useState<{ query: string; found: readonly Found[] }>(), words = query.trim();
  const rooms = state.rooms.filter(({ seats, last }) => last && seats.some(({ companion }) => companion === id)).toSorted((one, other) => other.last!.at - one.last!.at);
  useEffect(() => {
    if (words.length < 2) return;
    let gone = false;
    const late = setTimeout(() => void searchSaid(words, rooms).then(found => { if (!gone) tell({ query: words, found }); }, () => { if (!gone) tell({ query: words, found: [] }); }), 250);
    return () => { gone = true; clearTimeout(late); };
  }, [words]);
  const passages = new Map(found?.query === words ? found.found.map(({ room, said }) => [room.id, said]) : []), holds = (room: Room) => passages.has(room.id) || `${titleOf(room)}\n${room.last!.text}`.toLowerCase().includes(words.toLowerCase()), shown = words ? rooms.filter(holds) : rooms;
  return <Stack gap={2} className="talks">
    {rooms.length > 0 && <SearchField size="sm" aria-label={say.find} placeholder={say.find} value={query} onChange={seek} />}
    {shown.length ? <List label={say.talks(name)} activateOnPress onOpen={({ id }) => go({ to: "room", room: id })} items={shown.map(room => { const item = itemOf(room, state, marks, people, drafts, all); return { id: room.id, label: item.title, description: passages.get(room.id) ?? item.now ?? item.preview?.slice(0, 200), start: <ConversationStateMark state={item.unread ? "done" : item.state ?? "idle"} />, meta: item.at && <Timestamp at={item.at} /> }; })} /> : <Text as="p" size="sm" tone="subtle">{rooms.length ? say.notFound : say.noTalks}</Text>}
  </Stack>;
}

export function Members() {
  const say = useSay(), people = usePeople(), { go } = useDesk(), toast = useToast(), companions = useStore(state => state.companions), rooms = useStore(state => state.rooms), seated = useMemo(() => rooms.flatMap(room => room.seats.map(seat => ({ room, seat }))), [rooms]), [open, show] = useState<string>();
  const line = (one: Companion) => {
    const at = seated.filter(({ seat }) => seat.companion === one.id), busy = at.filter(({ seat }) => seat.since !== undefined), wants = at.find(({ seat }) => seat.asks), held = busy.find(({ seat }) => seat.waits), [now] = wants ? [wants] : busy;
    const last = at.reduce<Room | undefined>((last, { room }) => !last || (room.last?.at ?? 0) > (last.last?.at ?? 0) ? room : last, undefined);
    return <div key={one.id}>
      <CrewLine who={people.companion(one)} turn={wants ? "you" : held ? "held" : busy.length ? "busy" : one.rests ? "off" : "free"} said={now ? undefined : one.rests ? say.members.rests : say.members.resting} at={now?.seat.since ?? last?.last?.at} lines={[now ? titleOf(now.room) : one.nature.split("\n")[0]]}
        hint={now && titleOf(now.room)} onClick={() => now ? go({ to: "room", room: now.room.id }) : void homeOf(one.id).then(room => go({ to: "room", room }), (why: Error) => toast.show({ title: why.message, tone: "danger" }))}
        actions={<><IconButton size="sm" icon={one.rests ? "play" : "moon"} label={one.rests ? say.members.wake : say.members.rest} action={() => letRest(one.id, !one.rests)} /><IconButton size="sm" icon="edit" label={say.nav.start} onClick={() => { startWith({ people: [one.id], place: undefined }); go({ to: "start" }); }} /><IconButton size="sm" icon="list" label={say.members.talks(one.name)} pressed={open === one.id} onClick={() => show(open === one.id ? undefined : one.id)} /><IconButton size="sm" icon="sliders" label={say.nav.settings} onClick={() => go({ to: "settings", section: "companions", id: one.id })} /></>} />
      {open === one.id && <Talks of={one} />}
    </div>;
  };
  const add = (variant: "outline" | "solid") => <Button size="sm" variant={variant} icon="plus" onClick={() => go({ to: "settings", section: "companions", id: "new" })}>{say.people.addCompanion}</Button>;
  if (!companions.length) return <Empty art="chat" title={say.members.none} description={say.members.noneNote} actions={add("solid")} />;
  return <Section title={say.members.companions} actions={add("outline")}><div>{companions.map(line)}</div></Section>;
}
