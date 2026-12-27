// Somebody whose accounts are used up, over the box: until when, and what the person can do other than wait.
import { Button, useToast } from "@daoris/ui/foundation";
import { ComposerNotice } from "@daoris/ui/prompt";
import { nearOf, when } from "../core/accounts.ts";
import { goesOnAt, useDesk } from "../core/desk.ts";
import { useKept } from "../core/kept.ts";
import { makerName } from "../core/people.ts";
import { orca, useStore, type Seat } from "../core/store.ts";
import { useSay } from "../core/words.ts";

/** That what one of them works with is nearly used up, said once for each limit until it has begun anew. */
export function Near({ seats }: { seats: readonly Seat[] }) {
  const say = useSay(), { go } = useDesk(), makers = useStore(state => state.makers), accounts = useStore(state => state.accounts), [seen, see] = useKept("near"), near = accounts.flatMap(one => seats.some(({ maker }) => maker === one.agent) ? nearOf(one, makers, say.accounts) ?? [] : [])[0];
  return near && near.id !== seen ? <ComposerNotice icon="clock" onDismiss={() => see(near.id)} actions={<Button size="xs" onClick={() => go({ to: "settings", section: "accounts" })}>{say.start.manage}</Button>}>{near.text}</ComposerNotice> : null;
}

export function Held({ seat, waits }: { seat: Seat; waits: NonNullable<Seat["waits"]> }) {
  const say = useSay().held, { go } = useDesk(), name = useStore(state => makerName(state.makers, seat.maker)), toast = useToast(), { turnItemId, resetsAt } = waits, sessionId = seat.session;
  const ask = (method: string, params: object) => () => orca(`agentSession.${method}`, { sessionId, turnItemId, ...params }).catch((why: Error) => { toast.show({ title: why.message, tone: "danger" }); });
  return <ComposerNotice tone="warning" icon="clock" description={say.goesOn(when(goesOnAt(waits)))} actions={<>
    <Button size="xs" onClick={() => go({ to: "settings", section: "accounts" })}>{say.accounts}</Button>
    <Button size="xs" action={ask("continueInterrupted", {})}>{say.again}</Button>
    <Button size="xs" action={ask("cancelUsageLimitContinue", { resetsAt })}>{say.stop}</Button>
  </>}>{say.usedUp(seat.name, name)}</ComposerNotice>;
}
