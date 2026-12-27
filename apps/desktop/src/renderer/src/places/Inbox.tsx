// What waits for the person. One is open and can be answered where it stands, the others take a line each. On its own page all else that the companions
// have under way stands below.
import { useMemo } from "react";
import { Empty, Stack, TextButton } from "@daoris/ui/foundation";
import { RequestList, type RequestItem } from "@daoris/ui/prompt";
import { wantOf } from "../core/calls.ts";
import { titleOf, useDesk } from "../core/desk.ts";
import { usePeople } from "../core/people.ts";
import { useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { WaitingCard } from "../parts/Waiting.tsx";
import { ItemMenu, Work } from "../parts/Work.tsx";

export function Inbox({ inline }: { /** Among other things on a page: with nothing waiting it is not there. */ inline?: boolean }) {
  const say = useSay(), people = usePeople(), { go } = useDesk(), waiting = useStore(state => state.waiting);
  const items = useMemo(() => waiting.map((wait): RequestItem => ({ id: wait.id, from: people.seat(wait.seat), title: wantOf(wait, wait.room.folder || wait.seat.folder, say), about: titleOf(wait.room), writes: wait.item.body.kind === "question" && !wait.item.body.options.length })), [waiting, people, say]);
  const list = items.length > 0 && <RequestList title={say.waiting.title} items={items} autoFocus={!inline}>{({ id }) => {
    const wait = waiting.find(one => one.id === id);
    return wait && <WaitingCard wait={wait} overComposer={false} about={<><TextButton onClick={() => go({ to: "room", room: wait.room.id })}>{titleOf(wait.room)}</TextButton>{wait.of && <> · <ItemMenu item={wait.of} trigger={<TextButton tone="neutral" end="chevronDown">{say.work.later}</TextButton>} /></>}</>} />;
  }}</RequestList>;
  if (inline) return list || null;
  return <Stack gap={8}>{list || <Empty art="inbox" title={say.waiting.none} />}<Work /></Stack>;
}
