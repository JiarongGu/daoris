// That agents act without asking for as long as the person says nothing else. It is said where a new window begins, with the switch for it.
import { Switch } from "@daoris/ui/forms";
import { Stack, Text } from "@daoris/ui/foundation";
import { changeSettings, useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";

export function Unasked() {
  const say = useSay().unasked, may = useStore(state => state.settings!.permissions);
  // As in Orca: where the maker's program judges for itself, the person is hardly asked either.
  const isOn = may === "full-access" || may === "auto";
  return <div className="unasked"><Stack gap={2}>
    <Switch side label={say.title} description={say.note} checked={isOn} onChange={on => changeSettings({ permissions: on ? "full-access" : "ask" })} />
    <Text as="p" size="sm" tone="subtle">{isOn ? say.on : say.off}</Text>
  </Stack></div>;
}
