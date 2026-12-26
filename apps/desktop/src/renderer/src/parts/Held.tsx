// Somebody whose accounts are used up, over the box: until when, and what the person can do other than wait.
import { Button, useToast } from "@daoris/ui/foundation";
import { ComposerNotice } from "@daoris/ui/prompt";
import { when } from "../core/accounts.ts";
import { useDesk } from "../core/desk.ts";
import { makerName } from "../core/people.ts";
import { call, useStore, type Seat } from "../core/store.ts";
import { useSay } from "../core/words.ts";

export function Held({ seat, waits: { maker, until } }: { seat: Seat; waits: NonNullable<Seat["waits"]> }) {
  const say = useSay().held, { go } = useDesk(), name = useStore(state => makerName(state.makers, maker)), toast = useToast();
  const now = (action: "room.tryAgain" | "room.stop") => () => call(action, { seat: seat.id }).catch((why: Error) => { toast.show({ title: why.message, tone: "danger" }); });
  return <ComposerNotice tone="warning" icon="clock" description={until === null ? say.any : say.goesOn(when(until))} actions={<>
    <Button size="xs" onClick={() => go({ to: "settings", section: "accounts" })}>{say.accounts}</Button>
    <Button size="xs" action={now("room.tryAgain")}>{say.again}</Button>
    <Button size="xs" action={now("room.stop")}>{say.stop}</Button>
  </>}>{say.usedUp(seat.name, name)}</ComposerNotice>;
}
