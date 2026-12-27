// Who is in a room: more of the companions can be asked in, and those there can be let go.
import { useState } from "react";
import { Button, Stack } from "@daoris/ui/foundation";
import { SearchField } from "@daoris/ui/forms";
import { Dialog } from "@daoris/ui/navigation";
import { RecipientSeats } from "@daoris/ui/prompt";
import { agentOf, usePeople } from "../core/people.ts";
import { useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";

export function Invite({ open, there, onClose, onInvite }: { open: boolean; there: readonly string[]; onClose: () => void; onInvite: (ids: readonly string[]) => Promise<unknown> }) {
  const say = useSay(), people = usePeople(), companions = useStore(state => state.companions), [chosen, choose] = useState<readonly string[]>(), [query, seek] = useState(""), ids = chosen ?? there;
  const all = companions.map(one => { const who = people.companion(one); return { who, duty: one.nature.split("\n")[0], note: agentOf(who), companion: one.id }; }), shown = all.filter(({ who, duty }) => `${who.name}\n${duty}`.toLowerCase().includes(query.trim().toLowerCase()));
  const close = () => { choose(undefined); seek(""); onClose(); };
  return <Dialog open={open} width="lg" title={say.people.title} onOpenChange={close} footer={<Button variant="solid" disabled={!ids.length} action={async () => { await onInvite(ids); close(); }}>{say.people.done}</Button>}>
    <Stack gap={4}>
      {all.length > 8 && <SearchField block label={say.people.search} value={query} onChange={seek} />}
      <RecipientSeats grid label={say.people.title} people={shown} value={all.flatMap(({ who, companion }) => ids.includes(companion) ? who.id : [])} onChange={next => { const hidden = all.filter(one => !shown.includes(one) && ids.includes(one.companion)); choose([...all.filter(({ who }) => next.includes(who.id)), ...hidden].map(({ companion }) => companion)); }} />
    </Stack>
  </Dialog>;
}
