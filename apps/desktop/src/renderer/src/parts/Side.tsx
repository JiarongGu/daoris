// The left side: the ways to every place, the conversations under their projects, and the person's accounts at the foot.
import { useMemo, type RefObject } from "react";
import { ConversationList, type ConversationListHandle } from "@daoris/ui/conversation";
import { Button, IconButton, StatusDot, Text } from "@daoris/ui/foundation";
import { Menu, MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator, Sidebar, SidebarItem, useWorkspace } from "@daoris/ui/navigation";
import { nameOf, speaksFor, standOf, tightnessOf } from "../core/accounts.ts";
import { itemOf, startWith, useDesk, type Stop } from "../core/desk.ts";
import { useKept } from "../core/kept.ts";
import { makerName, usePeople } from "../core/people.ts";
import { call, useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { Mark } from "./Mark.tsx";

/** Each maker with its accounts, whoever is nearest to having none left first. One that is pressed is used from then on. */
function AccountMenu() {
  const say = useSay(), { go } = useDesk(), makers = useStore(state => state.makers), accounts = useStore(state => state.accounts), to = (section: string, account?: string) => () => go({ to: "settings", section, account });
  const listed = accounts.filter(({ accounts }) => accounts.length).map(one => ({ ...one, name: makerName(makers, one.agent), speaks: speaksFor(one.accounts) })).sort((one, other) => tightnessOf(other.speaks, say.accounts) - tightnessOf(one.speaks, say.accounts));
  const [first] = listed, tight = first?.speaks && standOf(first.speaks, say.accounts);
  return <Menu side="top" align="end" label={say.nav.accounts} trigger={<Button variant="ghost" size="sm" className="side-account" end="chevronUp" icon={tight?.tone ? <StatusDot tone={tight.tone} /> : undefined} aria-label={[say.nav.accounts, first?.name, tight?.text].filter(Boolean).join(" · ")}>
    {tight?.short ? <>{first!.name} <Text tone={tight.tone ?? "subtle"}>{tight.short}</Text></> : say.nav.accounts}</Button>}>
    {listed.map(({ agent, name, accounts }) => <MenuRadioGroup key={agent} label={name} value={accounts.find(({ selected }) => selected)?.accountId} onChange={accountId => void call("accounts.select", { agent, accountId })}>
      {accounts.filter(({ off, sameAs, selected }) => !off && (!sameAs || selected)).map(one => { const { text, tone } = standOf(one, say.accounts); return one.needsSignIn
        ? <MenuItem key={one.accountId} icon="alert" description={<Text size="xs" tone="warning">{text}</Text>} onSelect={to("accounts", one.accountId)}>{nameOf(one)}</MenuItem>
        : <MenuRadioItem key={one.accountId} value={one.accountId} description={<Text size="xs" tone={tone ?? "subtle"}>{text}</Text>}>{nameOf(one)}</MenuRadioItem>; })}
    </MenuRadioGroup>)}
    {listed.length > 0 && <MenuSeparator />}
    <MenuItem icon="sliders" onSelect={to("accounts")}>{say.start.manage}</MenuItem>
    <MenuItem icon="chart" onSelect={to("usage")}>{say.settings.usage}</MenuItem>
    {listed.length > 0 && <MenuItem icon="refresh" keepOpen onSelect={() => void call("accounts.refresh")}>{say.accounts.refresh}</MenuItem>}
  </Menu>;
}

export function Side({ list }: { list: RefObject<ConversationListHandle | null> }) {
  const say = useSay(), people = usePeople(), { at, go, search, openFolder } = useDesk(), { leave } = useWorkspace()!;
  const cast = useStore(state => state.cast), rooms = useStore(state => state.rooms), waiting = useStore(state => state.waiting), [drafts] = useKept("drafts"), [view, setView] = useKept("list"), [folded, fold] = useKept("folded");
  const items = useMemo(() => rooms.filter(({ last }) => last).map(room => itemOf(room, { waiting, cast }, people, drafts, say)), [rooms, waiting, cast, people, drafts, say]);
  const to = (stop: Stop) => { go(stop); leave(); }, here = (name: Stop["to"]) => at.to === name;
  const each = (ids: readonly string[], change: { read?: number; archived?: boolean; pinned?: boolean }) => Promise.all(ids.map(id => call("room.change", { id: Number(id), ...change })));
  const place = ({ project }: { project?: string }) => { startWith({ people: [], place: project ? { project: Number(project) } : undefined }); to({ to: "start" }); };
  return <div className="side">
    <div className="side-brand"><button type="button" title={say.nav.home} onClick={() => to({ to: "home" })}><Mark />{say.name}</button><IconButton icon="search" label={say.nav.search} shortcut="Mod+K" onClick={search} /></div>
    <Sidebar label={say.name} className="side-places">
      <ul>
        <SidebarItem icon="edit" label={say.nav.start} current={here("start")} onSelect={() => go({ to: "start" })} />
        <SidebarItem icon="bell" label={say.nav.inbox} current={here("inbox")} meta={waiting.length ? <Text tone="warning" weight="medium">{waiting.length}</Text> : undefined} onSelect={() => go({ to: "inbox" })} />
        <SidebarItem icon="person" label={say.nav.members} current={here("members")} onSelect={() => go({ to: "members" })} />
      </ul>
    </Sidebar>
    <ConversationList ref={list} className="side-talks" items={items} current={at.to === "room" ? String(at.room) : undefined} preview="active" showCreateButton={false}
      projects={[...view.groupBy === "project" ? [{ id: "", title: say.find.talks, icon: "chat" as const }] : [], ...cast?.projects.map(({ id, name, folder }) => ({ id: String(id), title: name, description: folder })) ?? []]} onOpenProject={openFolder}
      view={view} onViewChange={setView} closed={folded} onClosedChange={fold} ordered={false} onOpen={(id, { entry }) => to({ to: "room", room: Number(id), entry })} onCreate={place}
      onRename={(id, name) => call("room.change", { id: Number(id), name })} onPin={(id, pinned) => each([id], { pinned })} onArchive={(ids, archived) => each(ids, { archived })}
      onUnread={(ids, unread) => Promise.all(ids.map(id => each([id], { read: unread ? 0 : rooms.find(room => String(room.id) === id)?.last?.seq })))} />
    <div className="side-foot">
      <Sidebar label={say.nav.settings} className="side-places"><ul><SidebarItem icon="sliders" label={say.nav.settings} current={here("settings")} onSelect={() => go({ to: "settings" })} /></ul></Sidebar>
      <AccountMenu />
    </div>
  </div>;
}
