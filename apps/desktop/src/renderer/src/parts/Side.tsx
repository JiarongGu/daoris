// The left side: the ways to every place, the conversations under their projects, and the person's accounts at the foot.
import { useMemo, type RefObject } from "react";
import { ConversationList, type ConversationListHandle } from "@daoris/ui/conversation";
import { Button, Shortcut, StatusDot, Text } from "@daoris/ui/foundation";
import { Menu, MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator, Sidebar, SidebarItem, useWorkspace } from "@daoris/ui/navigation";
import { nameOf, speaksFor, standOf, tightnessOf } from "../core/accounts.ts";
import { beginAnew, itemOf, mark, removalOf, removeAll, rename, startWith, useDesk, usualMaker, type Stop } from "../core/desk.ts";
import { useKept } from "../core/kept.ts";
import { makerName, usePeople } from "../core/people.ts";
import { call, useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";

/** Whose agents are at hand: those in the conversation on screen, or whoever new work would be with. */
function useAtHand(): readonly string[] {
  const { at, start } = useDesk(), rooms = useStore(state => state.rooms), companions = useStore(state => state.companions);
  const makers = at.to === "room" ? rooms.find(({ id }) => id === at.room)?.seats.map(({ maker }) => maker) : at.to !== "start" && at.to !== "home" ? [] : start.people.length ? companions.filter(({ id }) => start.people.includes(id)).map(({ maker }) => maker) : [usualMaker()];
  return [...new Set(makers)].filter(Boolean);
}

/** Each maker with its accounts, whoever is nearest to having none left first. One that is pressed is used from then on. It names the account that whoever is
 *  at hand works with, and where nobody is, the one nearest to having nothing left. */
function AccountMenu() {
  const say = useSay(), { go } = useDesk(), makers = useStore(state => state.makers), accounts = useStore(state => state.accounts), to = (section: string, account?: string) => () => go({ to: "settings", section, account });
  const listed = accounts.filter(({ accounts }) => accounts.length).map(one => ({ ...one, name: makerName(makers, one.agent), speaks: speaksFor(one.accounts) })).sort((one, other) => tightnessOf(other.speaks, say.accounts) - tightnessOf(one.speaks, say.accounts));
  const hand = useAtHand(), used = listed.filter(({ agent }) => hand.includes(agent)), [first] = used.length ? used : listed, tight = first?.speaks && standOf(first.speaks, say.accounts);
  const accountOf = ({ name, speaks }: (typeof listed)[number]) => [name, speaks && nameOf(speaks), speaks && standOf(speaks, say.accounts).text].filter(Boolean).join(" · ");
  // One that works with a sign-in of its own program has no account here.
  const own = !used.length && hand[0] !== undefined && makers.some(({ agent, accounts }) => agent === hand[0] && !accounts) ? makerName(makers, hand[0]) : undefined;
  const all = own ? say.accounts.hereOwn(own) : used.length ? say.accounts.here(used.map(accountOf)) : [say.nav.accounts, first?.name, tight?.text].filter(Boolean).join(" · ");
  return <Menu side="top" align="end" label={say.nav.accounts} trigger={<Button variant="ghost" size="sm" className="side-account" end="chevronUp" icon={!own && tight?.tone ? <StatusDot tone={tight.tone} /> : undefined} aria-label={all} title={all}>
    {own ?? (used.length > 1 ? used.map(({ name }) => name).join(say.accounts.comma) : used.length ? <>{first!.name}<Text tone="subtle" className="side-account-name">{first!.speaks && nameOf(first!.speaks)}</Text>{tight?.short && <Text tone={tight.tone ?? "subtle"}>{tight.short}</Text>}</> : tight?.short ? <>{first!.name}<Text tone={tight.tone ?? "subtle"}>{tight.short}</Text></> : say.nav.accounts)}</Button>}>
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
  const projects = useStore(state => state.projects), rooms = useStore(state => state.rooms), waiting = useStore(state => state.waiting), [marks] = useKept("marks"), [drafts] = useKept("drafts"), [view, setView] = useKept("list"), [folded, fold] = useKept("folded");
  const isListed = useStore(state => !!state.isListed), companions = useStore(state => state.companions), plugins = useStore(state => state.plugins), times = useStore(state => state.times), ran = useStore(state => state.ran), items = useMemo(() => rooms.map(room => itemOf(room, { waiting, companions, plugins, times, ran }, marks, people, drafts, say)), [rooms, waiting, companions, plugins, times, ran, marks, people, drafts, say]);
  const to = (stop: Stop) => { go(stop); leave(); }, here = (name: Stop["to"]) => at.to === name;
  const place = ({ project }: { project?: string }) => { startWith({ people: [], place: project ? { project } : undefined }); to({ to: "start" }); };
  return <div className="side">
    <Sidebar label={say.name} className="side-places">
      <ul>
        <SidebarItem icon="edit" label={say.nav.start} current={here("start")} onSelect={() => go({ to: "start" })} />
        <SidebarItem icon="search" label={say.nav.search} meta={<Shortcut keys="Mod+K" />} onSelect={search} />
        <SidebarItem icon="home" label={say.nav.home} current={here("home")} onSelect={() => go({ to: "home" })} />
        <SidebarItem icon="bell" label={say.nav.inbox} current={here("inbox")} meta={waiting.length ? <Text tone="warning" weight="medium">{waiting.length}</Text> : undefined} onSelect={() => go({ to: "inbox" })} />
        <SidebarItem icon="clock" label={say.nav.times} current={here("times")} onSelect={() => go({ to: "times" })} />
        <SidebarItem icon="person" label={say.nav.members} current={here("members")} onSelect={() => go({ to: "members" })} />
      </ul>
    </Sidebar>
    <ConversationList ref={list} className="side-talks" loading={!isListed} items={items} current={at.to === "room" ? at.room : undefined} preview="active" showCreateButton={false}
      projects={[...view.groupBy === "project" ? [{ id: "", title: say.find.talks, icon: "chat" as const }] : [], ...projects.map(({ id, name, folder }) => ({ id, title: name, description: folder }))]} onOpenProject={openFolder}
      view={view} onViewChange={setView} closed={folded} onClosedChange={fold} ordered={false} onOpen={(id, { entry }) => to({ to: "room", room: id, entry })} onCreate={place}
      menu={({ id }) => { const room = rooms.find(room => room.id === id), quiet = marks[id]?.quiet; return room ? [!!room.group && { id: "anew", label: say.talk.anew, icon: "edit", onSelect: () => void beginAnew(room).then(room => to({ to: "room", room })) }, { id: "quiet", label: quiet ? say.talk.loud : say.talk.quiet, icon: quiet ? "bell" : "bellOff", onSelect: () => mark([id], { quiet: !quiet }) }] : []; }}
      removal={ids => removalOf(rooms.filter(({ id }) => ids.includes(id)), rooms, say)} onDelete={ids => removeAll(rooms.filter(({ id }) => ids.includes(id)), say, ({ id }) => { if (at.to === "room" && at.room === id) go({ to: "home" }); })}
      onRename={(id, name) => rename(rooms.find(room => room.id === id)!, name)} onPin={(id, pinned) => mark([id], { pinned })} onArchive={(ids, archived) => mark(ids, { archived })}
      onUnread={(ids, unread) => { for (const id of ids) mark([id], { read: unread ? 0 : rooms.find(room => room.id === id)?.last?.at }); }} />
    <div className="side-foot">
      <Sidebar label={say.nav.settings} className="side-places"><ul><SidebarItem icon="sliders" label={say.nav.settings} current={here("settings")} onSelect={() => go({ to: "settings" })} /></ul></Sidebar>
      <AccountMenu />
    </div>
  </div>;
}
