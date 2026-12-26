// Before another maker's agent takes over from somebody: what goes along, how much that is, and what it may do then.
import { useEffect, useState } from "react";
import { Row, Stack, Text } from "@daoris/ui/foundation";
import { ConfirmDialog } from "@daoris/ui/navigation";
import { makerName } from "../core/people.ts";
import { nextAt, type Runs } from "../core/running.ts";
import { call, useStore, type Choice, type Seat } from "../core/store.ts";
import { calledOf } from "../core/tasks.tsx";
import { useSay } from "../core/words.ts";
import type { Result } from "../../../bridge.ts";

export interface Move { seat: Seat; choice: Choice & { maker: string }; /** What it runs on until then. */ now: Runs }

export function Moving({ move, folder, onClose, onMove }: { move: Move | undefined; folder: string; onClose: () => void; onMove: (move: Move) => Promise<unknown> }) {
  const all = useSay(), say = all.moved, makers = useStore(state => state.makers), besides = useStore(state => state.besides), rows = useStore(state => state.sessions[move?.seat.session ?? ""]), [what, tell] = useState<Result<"room.handing">>();
  useEffect(() => {
    let here = true;
    tell(undefined);
    // Without the numbers it can be chosen all the same.
    if (move) void call("room.handing", { seat: move.seat.id, maker: move.choice.maker, ...move.choice.model && { model: move.choice.model } }).then(what => { if (here) tell(what); }, () => {});
    return () => { here = false; };
  }, [move]);
  const modes = all.cast.permissions, may = what && (what.permission ? modes[what.permission]?.[0] ?? what.permission : all.cast.never), isTighter = what?.permission === "ask" && (move?.now.permissions ?? "ask") !== "ask";
  // It would have to ask, and cannot.
  const isShut = !!what && !what.permission && move?.now.permissions !== "full-access";
  const going = move ? nextAt({ ...move.seat, choice: move.choice }, undefined, besides)?.going.map(one => calledOf(one, rows ?? [], folder)) ?? [] : [];
  return <ConfirmDialog open={!!move} onOpenChange={onClose} title={move && say.ask(makerName(makers, move.choice.maker), move.seat.name)} description={say.same} confirmLabel={say.go} cancelLabel={say.stay} onConfirm={() => isShut ? Promise.reject(new Error(all.cast.openOnly)) : onMove(move!)}>
    {what && <Stack gap={2}>
      <Text as="p">{say.said(what.said)}</Text>
      {what.steps > 0 && <Text as="p">{say.steps(what.steps)}</Text>}
      {what.out > 0 && <Text as="p">{say.out(what.out)}</Text>}
      <Text as="p" tone="subtle">{say.along(what.tokens, what.holds)}</Text>
      {what.shortened > 0 ? <Text as="p" tone="subtle">{say.shortened(what.shortened, 0)}</Text> : what.holds === undefined && <Text as="p" tone="subtle">{say.unsure}</Text>}
      <Row justify="between"><Text>{say.may}</Text><Text weight="medium">{may}</Text></Row>
      {isTighter && <Text as="p" tone="subtle">{say.tighter}</Text>}
      {going.length > 0 && <Text as="p" tone="warning">{say.after(going)}</Text>}
    </Stack>}
  </ConfirmDialog>;
}
