// One line over the box before the next words, where somebody's work is to go on with another maker's agent: who takes over and what goes
// along, or why whoever is there goes on. Nothing has to be confirmed. It can be called off until the words are said.
import { useEffect, useState } from "react";
import { ActivityBar } from "@daoris/ui/conversation";
import { makerName, usePeople } from "../core/people.ts";
import { runsOf } from "../core/running.ts";
import { call, now, useStore, type Seat } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import type { Result } from "../../../bridge.ts";

/** Whoever works there now goes on after all, with what was chosen of what it may do, and on the model it has, whatever the role names. */
export const stay = ({ id: seat, role, session = "", maker, choice: { permissions } = {} }: Seat) => {
  const { runs, everybody } = now(), model = everybody?.roles.find(({ id }) => id === role)?.model && runs[session]?.model;
  return call("room.choose", { seat, maker, ...model && { model }, ...permissions !== undefined && { permissions } });
};

export function Next({ seat }: { seat: Seat }) {
  const { id, maker, session, choice, stays } = seat, all = useSay(), say = all.talk, people = usePeople(), makers = useStore(state => state.makers), everybody = useStore(state => state.cast?.permissions), role = useStore(state => state.everybody?.roles.find(({ id }) => id === seat.role));
  const { maker: next, model, permissions } = runsOf(role, choice, everybody), isNext = !!session && next !== maker, [along, tell] = useState<Result<"room.handing">>();
  useEffect(() => {
    let here = true;
    tell(undefined);
    if (isNext && !stays) void call("room.handing", { seat: id, maker: next, ...model && { model } }).then(what => { if (here) tell(what); }, () => {});
    return () => { here = false; };
  }, [id, next, model, permissions, isNext, stays]);
  if (!isNext) return null;
  const name = makerName(makers, next), given = along ? [along.said && all.moved.said(along.said), along.steps && all.moved.steps(along.steps)].filter(one => !!one) as string[] : [];
  return <ActivityBar activity={{ id: `next-${id}`, who: people.seat(seat), state: "waiting", now: stays ? say.cannot(name, makerName(makers, maker!)) : say.comes(name, given, along?.permission === "ask" && permissions !== "ask") }}
    other={stays ? { label: say.letGo, onPress: () => call("room.choose", { seat: id, ...choice, permissions: "full-access" }) } : { label: say.stays, onPress: () => stay(seat) }} />;
}
