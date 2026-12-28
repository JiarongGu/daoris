// What waits for the person in some other place, in the window's top line. It says the most pressing of it. Of several it lists all.
import { Button, StatusDot, Text } from "@daoris/ui/foundation";
import { Menu } from "@daoris/ui/navigation";
import { lapsedIn } from "../core/accounts.ts";
import { isUnread, titleOf, useDesk } from "../core/desk.ts";
import { useKept } from "../core/kept.ts";
import { makerName } from "../core/people.ts";
import { appName, brokenIn } from "../core/phones.ts";
import { useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";

export function Told() {
  const all = useSay(), say = all.nav, { at, go } = useDesk(), makers = useStore(state => state.makers), [marks] = useKept("marks"), waiting = useStore(state => state.waiting), lapsed = lapsedIn(useStore(state => state.accounts));
  const companions = useStore(state => state.companions), phones = useStore(state => state.phones), broken = brokenIn({ companions, phones });
  const fresh = useStore(state => state.rooms).filter(room => !marks[room.id]?.archived && isUnread(room, marks) && !(at.to === "room" && at.room === room.id));
  const told = [
    ...waiting.length && at.to !== "inbox" ? [{ id: "waiting", tone: "warning" as const, label: say.needs(waiting.length), description: undefined, onSelect: () => go({ to: "inbox" }) }] : [],
    ...lapsed[0] && !(at.to === "settings" && at.section === "accounts") ? [{ id: "lapsed", tone: "warning" as const, label: lapsed[1] ? say.lapsed(lapsed.length) : say.lapsedOne(makerName(makers, lapsed[0].agent)), description: undefined, onSelect: () => go({ to: "settings", section: "accounts", account: lapsed[0]!.accountId }) }] : [],
    ...broken[0] && !(at.to === "settings" && at.section === "companions") ? [{ id: "phone", tone: "warning" as const, label: broken[1] ? say.phones(broken.length) : say.phone(broken[0].companion.name, all.phone.apps[appName(broken[0].app, broken[0].region)]), description: undefined, onSelect: () => go({ to: "settings", section: "companions", id: broken[0]!.companion.id }) }] : [],
    ...fresh[0] ? [{ id: "fresh", tone: "accent" as const, label: say.unread(fresh.length), description: titleOf(fresh[0]), onSelect: () => go({ to: "room", room: fresh[0]!.id }) }] : [],
  ], [first, ...more] = told;
  if (!first) return null;
  const whole = told.map(({ label }) => label).join(" · "), button = { size: "sm", variant: "ghost", className: at.to === "room" ? "told talk-told" : "told", title: more.length ? whole : first.description, "aria-label": whole, icon: <span className="told-dots">{told.map(({ id, tone }) => <StatusDot key={id} tone={tone} />)}</span> } as const, words = <Text tone={first.tone}>{first.label}</Text>;
  if (!more.length) return <Button {...button} onClick={first.onSelect}>{words}</Button>;
  return <Menu align="end" label={whole}trigger={<Button {...button} end="chevronDown">{words}</Button>} entries={told.map(({ tone, ...one }) => ({ ...one, icon: <StatusDot tone={tone} /> }))} />;
}
