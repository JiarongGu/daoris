// What the companions have under way: how each thing stands, what was said about it, and what the person can do about it without going to the
// conversation it came up in.
import { useEffect, useMemo, useState } from "react";
import type { BotItem, BotItemEvent, ItemStatus } from "@daoris/refs/orca";
import { ConversationStateMark, ParticipantMark, type RunState } from "@daoris/ui/conversation";
import { Markdown, spoken } from "@daoris/ui/documents";
import { TextArea } from "@daoris/ui/forms";
import { Button, Facts, Loading, Row, Section, Segments, Stack, Text, Timestamp } from "@daoris/ui/foundation";
import { Dialog, List, Menu } from "@daoris/ui/navigation";
import { when } from "../core/accounts.ts";
import { useDesk } from "../core/desk.ts";
import { usePeople } from "../core/people.ts";
import { isPutOff, orca, readItems, readOlderItems, useStore, type Room } from "../core/store.ts";
import { useUnsaid } from "../core/kept.ts";
import { useSay } from "../core/words.ts";
import { WaitingCard } from "./Waiting.tsx";

const marks: Record<ItemStatus, RunState> = { planned: "queued", working: "running", waiting: "waiting", needs_you: "needs-you", done: "done", canceled: "stopped" };
const isOver = ({ status }: BotItem) => status === "done" || status === "canceled", DAY = 86_400_000;
/** So early on that day that it is there when the person comes. */
const morning = (days: number) => new Date(new Date(Date.now() + days * DAY).setHours(8, 0, 0, 0)).getTime();

/** What can be done about one. */
export function useItemActs({ uid: item, owner: { botId }, othersLastEventId }: BotItem) {
  const say = useSay().work, done = async (method: string, params: object) => {
    try { await orca(`bots.items.owner.${method}`, { botId, ...params }); } catch (why) { throw /changed since/.test((why as Error).message) ? new Error(say.moved, { cause: why }) : why; } finally { await readItems(); }
  };
  return {
    put: (status: ItemStatus) => done("status", { items: [item], status }),
    give: (to: string) => done("reassign", { item, assignee: { kind: "bot", botId: to } }),
    /** Null has it asked again at once. */
    sleep: (until: number | null) => done("snooze", { items: [{ item, othersLastEventId }], until }),
    say: (text: string) => done("comment", { item, text, requestId: crypto.randomUUID(), plain: true }),
  };
}

/** Put off, done with, or somebody else's, beside the question itself or below what was said. */
export function ItemMenu({ item, trigger }: { item: BotItem; trigger: Parameters<typeof Menu>[0]["trigger"] }) {
  const say = useSay().work, { put, give, sleep } = useItemActs(item), others = useStore(state => state.companions).filter(({ id }) => id !== item.owner.botId);
  return <Menu label={say.later} align="end" trigger={trigger} entries={isOver(item) ? [{ id: "again", label: say.again, icon: "play", onSelect: () => void put("working") }] : [
    isPutOff(item) && { id: "now", label: say.awake, icon: "bell", onSelect: () => void sleep(null) }, { id: "tomorrow", label: say.tomorrow, icon: "clock", onSelect: () => void sleep(morning(1)) }, { id: "week", label: say.week, icon: "clock", onSelect: () => void sleep(morning(7)) }, { type: "separator" },
    ...others.map(({ id, name }) => ({ id: `give/${id}`, label: `${say.give} ${name}`, icon: "person" as const, onSelect: () => void give(id) })), others.length > 0 && { type: "separator" as const },
    { id: "finish", label: say.finish, icon: "check", onSelect: () => void put("done") }, { id: "drop", label: say.drop, icon: "close", onSelect: () => void put("canceled") },
  ]} />;
}

function Item({ item, close }: { item: BotItem; close: () => void }) {
  const all = useSay(), say = all.work, { go } = useDesk(), { say: tell } = useItemActs(item), companions = useStore(state => state.companions), rooms = useStore(state => state.rooms), [whole, read] = useState<{ item: BotItem; events: BotItemEvent[] }>(), [words, write] = useUnsaid(`item/${item.uid}`, ""), wait = useStore(state => state.waiting.find(({ of }) => of === item));
  // It is read again whenever something about it has changed.
  useEffect(() => { let gone = false; void orca<{ item: BotItem; events: BotItemEvent[] }>("bots.items.owner.show", { botId: item.owner.botId, item: item.uid, newest: true }).then(found => { if (!gone) read(found); }, () => {}); return () => { gone = true; }; }, [item]);
  const nameOf = ({ kind, botId }: BotItemEvent["actor"]) => kind === "owner" ? say.you : companions.find(({ id }) => id === botId)?.name ?? all.talk.helper;
  const told = ({ kind, data }: BotItemEvent) => kind === "made" ? say.made : kind === "commented" ? data.text : kind === "status" ? [say.now(say.states[data.to ?? ""] ?? data.to ?? ""), data.note, data.comment].filter(Boolean).join("，") : kind === "linked" ? say.linked : kind === "edited" ? say.changed : kind === "snoozed" ? say.putOff : kind === "unsnoozed" ? say.woken : kind === "wait_ended" ? say.came : say.passed;
  const room = rooms.find(({ id, seats }) => id === item.chat.id || seats.some(({ session }) => session === item.chat.id)), { doneMeans, description } = whole?.item ?? item;
  return <Stack gap={5}>
    <Facts items={[{ term: all.members.companions, value: nameOf({ kind: "bot", botId: item.owner.botId }) }, { term: say.stands, value: [say.states[item.status], item.closeNote ?? item.wait?.text].filter(Boolean).join("，") }, ...doneMeans ? [{ term: say.means, value: <Text>{doneMeans}</Text> }] : []]} />
    {description && <Text as="p">{description}</Text>}
    {wait && <WaitingCard key={wait.id} wait={wait} overComposer={false} />}
    {whole ? <Stack gap={3}>{whole.events.map(event => <div key={event.id}><Text size="sm" tone="subtle">{nameOf(event.actor)} · <Timestamp at={event.at} /></Text>{event.kind === "commented" ? <Markdown text={told(event) ?? ""} {...spoken} /> : <Text as="p">{told(event)}</Text>}</div>)}</Stack> : <Loading />}
    {!isOver(item) && <Stack gap={2}>
      <TextArea aria-label={say.say} placeholder={say.sayHint} minRows={2} maxRows={8} value={words} onChange={write} />
      <Row justify="end"><Button size="sm" disabled={!words.trim()} action={async () => { await tell(words.trim()); write(""); }}>{say.send}</Button></Row>
    </Stack>}
    <Row justify="between">{room ? <Button size="sm" variant="ghost" icon="chat" onClick={() => { close(); go({ to: "room", room: room.id }); }}>{say.talk}</Button> : <span />}<ItemMenu item={item} trigger={<Button size="sm" variant="outline" end="chevronDown">{say.states[item.status]}</Button>} /></Row>
  </Stack>;
}

/** One of them, over whatever place it was looked at from. */
export function ItemDialog({ item, onClose }: { item: BotItem | undefined; onClose: () => void }) {
  return <Dialog open={!!item} width="md" title={item?.title ?? ""} onOpenChange={onClose}>{item && <Item key={item.uid} item={item} close={onClose} />}</Dialog>;
}
/** What came up in a conversation and is not done with, for the side of it. */
export function useItemsOf(room: Room) {
  const items = useStore(state => state.items);
  return useMemo(() => { const here = new Set(room.seats.map(({ session }) => session)); return items.filter(one => !isOver(one) && here.has(one.chat.id)); }, [items, room.seats]);
}
export const markOf = ({ status }: BotItem) => marks[status];

export function Work() {
  const say = useSay().work, people = usePeople(), items = useStore(state => state.items), hasOlder = useStore(state => state.hasOlderItems), companions = useStore(state => state.companions), [view, show] = useState<"under" | "over">("under"), [open, look] = useState<string>(), at = items.find(({ uid }) => uid === open), shown = items.filter(one => isOver(one) === (view === "over"));
  return <Section title={say.title} description={say.note} actions={<Segments size="sm" label={say.title} value={view} onChange={show} options={[{ value: "under", label: say.under }, { value: "over", label: say.over }]} />}>
    {shown.length ? <Stack gap={5}>{companions.flatMap(one => {
      const own = shown.filter(({ owner }) => owner.botId === one.id).toSorted((a, b) => b.lastActivityAt - a.lastActivityAt);
      return own.length ? [<Stack key={one.id} gap={2}>
        <Row gap={2}><ParticipantMark who={people.companion(one)} size="xs" /><Text weight="medium">{one.name}</Text></Row>
        <List className="flush" label={one.name} activateOnPress onOpen={({ id }) => look(id)} items={own.map(item => ({ id: item.uid, label: item.title, start: <ConversationStateMark state={marks[item.status]} />, meta: <Timestamp at={item.lastActivityAt} />, description: [say.states[item.status], isPutOff(item) ? say.sleeps(when(item.snoozedUntil!)) : item.closeNote ?? item.wait?.text].filter(Boolean).join(" · ") }))} />
      </Stack>] : [];
    })}</Stack> : <Text as="p" tone="subtle">{!companions.length ? say.nobody : view === "over" ? say.noneOver : say.none}</Text>}
    {view === "over" && hasOlder && <Row justify="center"><Button size="sm" variant="ghost" action={readOlderItems}>{say.older}</Button></Row>}
    <ItemDialog item={at} onClose={() => look(undefined)} />
  </Section>;
}
