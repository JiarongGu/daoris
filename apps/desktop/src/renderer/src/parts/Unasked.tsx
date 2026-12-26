// That agents act without asking for as long as the person says nothing else. It is said where a new window begins, with the switch for it,
// and once to somebody who was here when that was otherwise.
import { useEffect } from "react";
import { Switch } from "@daoris/ui/forms";
import { Button, Stack, Text } from "@daoris/ui/foundation";
import { Dialog } from "@daoris/ui/navigation";
import { useKept } from "../core/kept.ts";
import { letAll, useStore, type Cast } from "../core/store.ts";
import { useSay } from "../core/words.ts";

export function Unasked() {
  const say = useSay().unasked, may = useStore(state => state.cast!.permissions), [, tell] = useKept("toldOpen");
  useEffect(() => tell(true), [tell]);
  // As in Orca: where the maker's program judges for itself, the person is hardly asked either.
  const isOn = may === "full-access" || may === "auto";
  return <div className="unasked"><Stack gap={2}>
    <Switch side label={say.title} description={say.note} checked={isOn} onChange={on => letAll(on ? "full-access" : "ask")} />
    <Text as="p" size="sm" tone="subtle">{isOn ? say.on : say.off}</Text>
  </Stack></div>;
}

export function NowUnasked({ cast }: { cast: Cast }) {
  const all = useSay(), say = all.unasked, isOld = useStore(state => state.rooms.some(({ last }) => last)), [told, tell] = useKept("toldOpen");
  const own = cast.roles.flatMap(({ name, permissions }) => permissions ? say.of(name, all.cast.permissions[permissions as string]?.[0] ?? String(permissions)) : []);
  return <Dialog open={isOld && !told && !cast.permissionsChosen} role="alertdialog" width="sm" title={say.now} description={say.nowNote} onOpenChange={() => tell(true)}
    footer={<><Button onClick={async () => { await letAll("ask"); tell(true); }}>{say.ask}</Button><Button variant="solid" data-du-nav-start="" onClick={() => tell(true)}>{say.fine}</Button></>}>
    <Stack gap={2}>{own.length > 0 && <Text as="p">{say.kept(new Intl.ListFormat(document.documentElement.lang).format(own))}</Text>}<Text as="p" tone="subtle">{say.later}</Text></Stack>
  </Dialog>;
}
