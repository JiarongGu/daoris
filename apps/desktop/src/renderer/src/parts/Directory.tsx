// Whom new work is with: the companions, looked through and chosen at once. With several it is a room of theirs. And the way in for somebody who has not
// signed in anywhere yet.
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { SearchField } from "@daoris/ui/forms";
import { Avatar, Button, Row, Stack, Text, TextButton } from "@daoris/ui/foundation";
import { Dialog } from "@daoris/ui/navigation";
import { RecipientSeats, type Recipient } from "@daoris/ui/prompt";
import { startWith, useDesk, usualMaker } from "../core/desk.ts";
import { agentOf, makerName, readyMakers, usePeople } from "../core/people.ts";
import { call, readCompanions, useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { useInstalled, useRunFor } from "../places/Programs.tsx";

/** What stands under the box until there is an account, whether anybody can be given anything, and what is to be done first where nobody can. */
export function useSignIn(): { offers: ReactNode; ready: boolean; needs: string; toNeeds: () => void } {
  const say = useSay(), { go } = useDesk(), accounts = useStore(state => state.accounts), makers = useStore(state => state.makers), installed = useInstalled(), runFor = useRunFor(), isHere = (agent: string) => !installed || installed.includes(agent), show = () => go({ to: "settings", section: "accounts" });
  const able = readyMakers({ makers, accounts, installed }), isAny = able.length > 0, programs = () => go({ to: "settings", section: "programs" }), needs = accounts.some(({ agent }) => isHere(agent)) ? { needs: say.start.needAccount, toNeeds: show } : { needs: say.start.needProgram, toNeeds: programs };
  // One that is signed in to and whose program is gone can do nothing.
  if (able.some(({ accounts }) => accounts)) return { offers: undefined, ready: true, ...needs };
  // It is gone through where the account will be, so that nobody has to look for it afterwards.
  const begin = (agent: string) => { show(); void call("accounts.add", { agent }); };
  // A sign-in is gone through by its maker's program, so that has to be there first. Any other that is there can be put to work as it is.
  const ready = accounts.filter(({ agent }) => isHere(agent)), away = accounts.filter(({ agent }) => !isHere(agent)), others = makers.filter(({ agent, accounts }) => !accounts && installed?.includes(agent)), mark = (agent: string) => <Avatar name={makerName(makers, agent)} letters={makerName(makers, agent).slice(0, 2)} size="xs" kind="agent" decorative />;
  return { ready: isAny, ...needs, offers: <Stack gap={3} align="center">
    {ready.length > 0 && <Row justify="center" wrap><Text tone="subtle">{say.start.connect}</Text>
      {ready.map(({ agent, signIn }) => <Button key={agent} icon={mark(agent)} onClick={() => signIn ? show() : begin(agent)}>{makerName(makers, agent)}</Button>)}
      <TextButton onClick={show}>{say.start.manage}</TextButton></Row>}
    {others.length > 0 && <Row justify="center" wrap><Text tone="subtle">{say.start.orUse}</Text>{others.map(({ agent, name }) => <Button key={agent} variant="ghost" icon={mark(agent)} onClick={() => startWith({ choice: { maker: agent } })}>{name}</Button>)}</Row>}
    {!ready.length && <Row justify="center" wrap><Text tone="subtle">{others.length ? say.start.orGet : say.start.getOne}</Text>
      {away.map(({ agent }) => <Button key={agent} icon="download" action={() => runFor(agent, "install")}>{say.programs.get(makerName(makers, agent))}</Button>)}
      <TextButton onClick={programs}>{say.programs.title}</TextButton></Row>}
  </Stack> };
}

/** All that new work can be with, those it is with now, and how to have others. */
export function useWhom() {
  const people = usePeople(), { start } = useDesk(), companions = useStore(state => state.companions);
  const all = companions.map((one): Recipient & { companion: string } => ({ who: people.companion(one), duty: one.nature.split("\n")[0], note: agentOf(people.companion(one)), companion: one.id }));
  return { all, chosen: start.people.flatMap(id => all.find(({ companion }) => companion === id)?.who.id ?? []), choose: (ids: readonly string[]) => startWith({ people: ids.flatMap(id => all.find(({ who }) => who.id === id)?.companion ?? []) }) };
}

export function Directory({ open, onClose }: { open: boolean; onClose: () => void }) {
  const say = useSay().people, { start, go } = useDesk(), { all, chosen, choose } = useWhom(), [query, seek] = useState(""), wanted = query.trim();
  const shown = all.filter(({ who, duty, note }) => [who.name, duty, note].join("\n").toLowerCase().includes(wanted.toLowerCase())), isNew = !!wanted && !all.some(({ who }) => who.name.toLowerCase() === wanted.toLowerCase());
  const manage = (id?: string) => { onClose(); go({ to: "settings", section: "companions", id }); };
  /** Written on the spot, there is one more, and it is with them. */
  const create = async () => { const { id } = await call("companion.add", { name: wanted, maker: usualMaker() }); await readCompanions(); startWith({ people: [...start.people, id] }); seek(""); };
  const keyed = (event: KeyboardEvent) => { if (event.key !== "Enter" || event.nativeEvent.isComposing) return; if (shown[0]) { event.preventDefault(); if (chosen.length) onClose(); else choose([shown[0].who.id]); } else if (isNew) { event.preventDefault(); void create(); } };
  return <Dialog open={open} width="lg" title={say.title} onOpenChange={onClose} footerStart={<TextButton tone="neutral" onClick={() => { startWith({ people: [] }); onClose(); }}>{say.alone}</TextButton>}
    footer={<Button variant="solid" onClick={onClose}>{say.done}</Button>}>
    <Stack gap={4}>
      <SearchField block autoFocus label={say.search} value={query} onChange={seek} onKeyDown={keyed} />
      {shown.length ? <RecipientSeats grid label={say.title} people={shown} value={chosen} onChange={choose} /> : <Text tone="subtle">{all.length ? say.none : say.nobodyYet}</Text>}
      {isNew && <Row><Button size="sm" icon="heart" action={create}>{say.create(wanted)}</Button></Row>}
      <Row><TextButton icon="plus" onClick={() => manage("new")}>{say.addCompanion}</TextButton><TextButton icon="sliders" onClick={() => manage()}>{say.manage}</TextButton></Row>
    </Stack>
  </Dialog>;
}
