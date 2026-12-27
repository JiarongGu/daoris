// Whom new work is with: the companions, looked through and chosen at once. With several it is a room of theirs. And the way in for somebody who has not
// signed in anywhere yet.
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { SearchField } from "@daoris/ui/forms";
import { Avatar, Button, Row, Stack, Text, TextButton } from "@daoris/ui/foundation";
import { Dialog } from "@daoris/ui/navigation";
import { RecipientSeats, type Recipient } from "@daoris/ui/prompt";
import { startWith, useDesk } from "../core/desk.ts";
import { agentOf, makerName, usePeople } from "../core/people.ts";
import { call, readCompanions, useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";

/** What stands under the box until there is an account, and whether anybody can be given anything. */
export function useSignIn(): { offers: ReactNode; ready: boolean } {
  const say = useSay(), { go } = useDesk(), accounts = useStore(state => state.accounts), makers = useStore(state => state.makers), show = () => go({ to: "settings", section: "accounts" });
  if (accounts.some(({ accounts }) => accounts.some(({ needsSignIn }) => !needsSignIn))) return { offers: undefined, ready: true };
  // It is gone through where the account will be, so that nobody has to look for it afterwards.
  const begin = (agent: string) => { show(); void call("accounts.add", { agent }); };
  return { ready: false, offers: <Row justify="center" wrap><Text tone="subtle">{say.start.connect}</Text>
    {accounts.map(({ agent, signIn }) => <Button key={agent} icon={<Avatar name={makerName(makers, agent)} size="xs" kind="agent" decorative />} onClick={() => signIn ? show() : begin(agent)}>{makerName(makers, agent)}</Button>)}
    <TextButton onClick={show}>{say.start.manage}</TextButton></Row> };
}

export function Directory({ open, onClose }: { open: boolean; onClose: () => void }) {
  const say = useSay().people, people = usePeople(), { start, go } = useDesk(), companions = useStore(state => state.companions), [query, seek] = useState("");
  const all = companions.map((one): Recipient & { companion: string } => ({ who: people.companion(one), duty: one.nature.split("\n")[0], note: agentOf(people.companion(one)), companion: one.id })), wanted = query.trim();
  const shown = all.filter(({ who, duty, note }) => [who.name, duty, note].join("\n").toLowerCase().includes(wanted.toLowerCase())), chosen = start.people.flatMap(id => all.find(({ companion }) => companion === id)?.who.id ?? []), isNew = !!wanted && !all.some(({ who }) => who.name.toLowerCase() === wanted.toLowerCase());
  const choose = (ids: string[]) => startWith({ people: ids.flatMap(id => all.find(({ who }) => who.id === id)?.companion ?? []) }), manage = (id?: string) => { onClose(); go({ to: "settings", section: "companions", id }); };
  /** Written on the spot, there is one more, and it is with them. */
  const create = async () => { const { id } = await call("companion.add", { name: wanted }); await readCompanions(); startWith({ people: [...start.people, id] }); seek(""); };
  const keyed = (event: KeyboardEvent) => { if (event.key !== "Enter" || event.nativeEvent.isComposing) return; if (shown[0]) { event.preventDefault(); if (chosen.length) onClose(); else choose([shown[0].who.id]); } else if (isNew) { event.preventDefault(); void create(); } };
  return <Dialog open={open} width="lg" title={say.title} onOpenChange={onClose} footerStart={<TextButton tone="neutral" onClick={() => { startWith({ people: [] }); onClose(); }}>{say.alone}</TextButton>}
    footer={<Button variant="solid" onClick={onClose}>{say.done}</Button>}>
    <Stack gap={4}>
      <SearchField block autoFocus label={say.search} value={query} onChange={seek} onKeyDown={keyed} />
      {shown.length ? <RecipientSeats grid label={say.title} people={shown} value={chosen} onChange={choose} /> : <Text tone="subtle">{say.none}</Text>}
      {isNew && <Row><Button size="sm" icon="heart" action={create}>{say.create(wanted)}</Button></Row>}
      <Row><TextButton icon="plus" onClick={() => manage("new")}>{say.addCompanion}</TextButton><TextButton icon="sliders" onClick={() => manage()}>{say.manage}</TextButton></Row>
    </Stack>
  </Dialog>;
}
