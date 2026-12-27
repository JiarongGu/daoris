// The companions, what each is on now, and the way to speak to them.
import { useMemo } from "react";
import { Button, IconButton, Section, Text } from "@daoris/ui/foundation";
import { CrewLine } from "@daoris/ui/operations";
import { startWith, titleOf, useDesk } from "../core/desk.ts";
import { usePeople } from "../core/people.ts";
import { letRest, useStore, type Companion, type Room } from "../core/store.ts";
import { useSay } from "../core/words.ts";

export function Members() {
  const say = useSay(), people = usePeople(), { go } = useDesk(), companions = useStore(state => state.companions), rooms = useStore(state => state.rooms), seated = useMemo(() => rooms.flatMap(room => room.seats.map(seat => ({ room, seat }))), [rooms]);
  const line = (one: Companion) => {
    const at = seated.filter(({ seat }) => seat.companion === one.id), busy = at.filter(({ seat }) => seat.since !== undefined), wants = at.find(({ seat }) => seat.asks), held = busy.find(({ seat }) => seat.waits), [now] = wants ? [wants] : busy, settings = () => go({ to: "settings", section: "companions", id: one.id });
    const last = at.reduce<Room | undefined>((last, { room }) => !last || (room.last?.at ?? 0) > (last.last?.at ?? 0) ? room : last, undefined);
    return <CrewLine key={one.id} who={people.companion(one)} turn={wants ? "you" : held ? "held" : busy.length ? "busy" : one.rests ? "off" : "free"} said={now ? undefined : one.rests ? say.members.rests : say.members.resting} at={now?.seat.since ?? last?.last?.at} lines={[now ? titleOf(now.room) : one.nature.split("\n")[0]]}
      hint={now && titleOf(now.room)} onClick={() => now ? go({ to: "room", room: now.room.id }) : settings()}
      actions={<><IconButton size="sm" icon={one.rests ? "play" : "moon"} label={one.rests ? say.members.wake : say.members.rest} action={() => letRest(one.id, !one.rests)} /><IconButton size="sm" icon="chat" label={say.nav.start} onClick={() => { startWith({ people: [one.id], place: undefined }); go({ to: "start" }); }} /><IconButton size="sm" icon="sliders" label={say.nav.settings} onClick={settings} /></>} />;
  };
  return <Section title={say.members.companions} actions={<Button size="sm" icon="plus" onClick={() => go({ to: "settings", section: "companions", id: "new" })}>{say.people.addCompanion}</Button>}>
    {companions.length ? <div>{companions.map(line)}</div> : <Text tone="subtle">{say.members.none}</Text>}
  </Section>;
}
