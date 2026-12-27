// One line over the box before the next words, where another maker's agent is to go on with them. It can be called off until they are said.
import { ActivityBar } from "@daoris/ui/conversation";
import { keep, kept } from "../core/kept.ts";
import { makerName, usePeople } from "../core/people.ts";
import { useStore, type Choice, type Seat } from "../core/store.ts";
import { useSay } from "../core/words.ts";

/** What the next words there are to be for. Without a choice they are for whoever is there. */
export function setNext(room: string, choice?: Choice) {
  const { [room]: _, ...rest } = kept("next");
  keep("next", choice ? { ...rest, [room]: choice } : rest);
}

export function Next({ room, seat, maker }: { room: string; seat: Seat; maker: string }) {
  const say = useSay().talk, people = usePeople(), makers = useStore(state => state.makers);
  return <ActivityBar activity={{ id: `next-${seat.id}`, who: people.seat(seat), state: "waiting", now: say.comes(makerName(makers, maker)) }} other={{ label: say.stays, onPress: () => setNext(room) }} />;
}
