// What a companion dreams of what they remember while nobody is there, where the person wants that: when, whose agent does it and whose holds it against the words it came of,
// what each night made, and how to take one back. And where their memory is, which can be a file that was there before they were.
import { useCallback, useEffect, useState } from "react";
import type { TidyUp } from "@daoris/refs/orca";
import { Field, FileButton, Select, Switch } from "@daoris/ui/forms";
import { Button, InlineMessage, Row, Stack, Text, Timestamp, useToast } from "@daoris/ui/foundation";
import { Dialog } from "@daoris/ui/navigation";
import { useContextWords } from "@daoris/ui/context";
import { SettingsRow } from "@daoris/ui/preferences";
import { readyMakers } from "../core/people.ts";
import { choicesOf } from "../core/running.ts";
import { bridge, call, orca, readCompanions, readModels, setCompanion, useStore, type Companion } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { useDone } from "./Done.tsx";
import { kindOf } from "./Learned.tsx";
import type { Result } from "../../../bridge.ts";

const halves = Array.from({ length: 48 }, (_, at) => `${`${Math.floor(at / 2)}`.padStart(2, "0")}:${at % 2 ? "30" : "00"}`);
type Night = Result<"companion.nights">["nights"][number];
type Doer = NonNullable<Companion["nights"]["by"]>;

/** Whose agent does it, and on which model. `ways` are those that name nobody else's, by what each is called. */
function Who({ label, value, ways, onChange }: { label: string; value: Doer | string; ways: Readonly<Record<string, string>>; onChange: (value: Doer | string) => void }) {
  const all = useSay(), makers = useStore(state => state.makers), accounts = useStore(state => state.accounts), installed = useStore(state => state.installed), models = useStore(state => state.models), doer = typeof value === "string" ? undefined : value, agent = doer?.agent;
  const ready = readyMakers({ makers, accounts, installed }), known = makers.filter(maker => ready.includes(maker) || maker.agent === agent);
  useEffect(() => { if (agent) readModels(agent, true); }, [agent]);
  return <Field label={label} group><Row gap={2} className="halves">
    <Select size="sm" aria-label={label} value={doer ? `agent/${doer.agent}` : value as string} options={[...Object.entries(ways).map(([value, label]) => ({ value, label })), ...known.map(({ agent, name }) => ({ value: `agent/${agent}`, label: name }))]} onChange={to => { if (to) onChange(to.startsWith("agent/") ? { agent: to.slice(6) } : to); }} />
    {doer && <Select size="sm" clearable aria-label={`${label} · ${all.cast.model}`} placeholder={all.cast.modelDefault} value={doer.model ?? null} options={choicesOf(doer.agent, models[doer.agent], doer.model, all).map(({ id, label, description }) => ({ value: id, label, description }))} onChange={model => onChange({ agent: doer.agent, ...model && { model } })} />}
  </Row></Field>;
}

const brief = (text: string) => text.length > 40 ? `${text.slice(0, 40)}…` : text;
/** What the nights made, each of them whole, and with the last the way to take it back. */
function Made({ nights, busy, onUndo }: { nights: readonly Night[]; busy: boolean; onUndo: (night: Night) => Promise<unknown> }) {
  const say = useSay().habits, { memory: words } = useContextWords();
  return <Stack gap={5}>{nights.map(night => <Stack key={night.id} gap={2}>
    <Row gap={3} justify="between"><Text weight="medium"><Timestamp at={night.at} format="date" /> · {night.by}</Text>{night.undone ? <Text size="sm" tone="subtle">{say.undone}</Text> : night.isLast && <Button size="sm" variant="ghost" icon="undo" disabled={busy} action={() => onUndo(night)}>{say.undo}</Button>}</Row>
    {night.made.map(one => <Text key={one.id} as="p" size="sm"><Text tone="subtle">{words.kinds[kindOf[one.is]]}{say.colon}</Text>{one.text}{one.until !== undefined && <Text tone="subtle">{say.since}</Text>}</Text>)}
    {night.links.map(({ text, between: [one, other] }) => <Text key={`${one} ${other} ${text}`} as="p" size="sm"><Text tone="subtle">{say.tied}{say.colon}</Text>{text}<Text tone="subtle">{say.both(brief(one!), brief(other!))}</Text></Text>)}
    {!night.undone && !night.made.length && !night.links.length && <Text as="p" size="sm" tone="subtle">{say.quietNight}</Text>}
  </Stack>)}</Stack>;
}

/** So long after somebody asked for one it can take until it has begun. */
const BEGINS = 15_000;
export function Nights({ of }: { of: Companion }) {
  const { id, rests, nights: { by, check } } = of, [asked, ask] = useState(0);
  const say = useSay().habits, [now, tell] = useState<{ setting: TidyUp; running: boolean; turnedOff: string | null; error: string | null }>(), [nights, count] = useState<readonly Night[]>([]), [looking, look] = useState(false), { error, done } = useDone();
  const again = useCallback(async () => { const [{ tidyUp }, { nights }] = await Promise.all([orca<{ tidyUp: NonNullable<typeof now> }>("bots.tidyUp.get", { botId: id }), call("companion.nights", { companion: id })]); tell(tidyUp); count(nights); return tidyUp; }, [id]), set = async (tidyUp: Partial<TidyUp>) => { await setCompanion(id, { tidyUp }); await again(); };
  const have = (change: Companion["nights"]) => done(async () => { await call("companion.change", { id, nights: { by, check, ...change } }); await readCompanions(); })();
  // What is known of them comes anew with every change of theirs, and a night can be one.
  useEffect(() => { void again().catch(() => {}); }, [again, of]);
  // It is asked after while they are at it. Nobody tells of the end of it where nothing has changed.
  const goesOn = !!now?.running || !!now && Date.now() - asked < BEGINS;
  useEffect(() => { if (!goesOn) return; const was = now?.running, later = setTimeout(() => void again().then(({ running }) => { if (!was || running) return; ask(0); return readCompanions(); }).catch(() => {}), 1500); return () => clearTimeout(later); }, [now, again, goesOn]);
  if (!now) return null;
  const { setting: { on, every, at } } = now, [last] = nights, doerIn = (to: Doer | string) => typeof to === "string" ? undefined : to;
  const undo = async ({ id: night }: Night) => { await call("companion.undoNight", { companion: id, night }); await again(); await readCompanions(); };
  return <SettingsRow title={say.nights} description={say.nightsNote} control={<Switch aria-label={say.nights} checked={on} onChange={on => set({ on })} />}>
    {on && <>
      <Row gap={2} className="halves"><Select size="sm" aria-label={say.when} value={every} options={[{ value: "night", label: say.nightly }, { value: "week", label: say.weekly }]} onChange={every => { if (every) void set({ every }); }} /><Select size="sm" aria-label={say.from} value={at} options={[...new Set([...halves, at])].sort().map(value => ({ value, label: say.fromAt(value) }))} onChange={at => { if (at) void set({ at }); }} /></Row>
      <Who label={say.nightBy} value={by ?? "own"} ways={{ own: say.themselves }} onChange={to => void have({ by: doerIn(to) })} />
      <Who label={say.nightCheck} value={check === false ? "none" : check ?? "same"} ways={{ same: say.sameChecks, none: say.nobodyChecks }} onChange={to => void have({ check: to === "none" ? false : doerIn(to) })} />
    </>}
    <Row gap={3} justify="between"><Text size="sm" tone="subtle">{now.running ? say.tidying : last ? <><Timestamp at={last.at} /> {last.undone ? say.undone : say.tidied(last.made.length + last.links.length)}</> : say.neverTidied}</Text>
      <Row gap={1}>{nights.length > 0 && <Button size="sm" variant="ghost" icon="history" onClick={() => look(true)}>{say.lookNights}</Button>}<Button size="sm" variant="outline" icon="moon" busy={now.running} disabled={rests} action={done(async () => { await orca("bots.tidyUp.now", { botId: id }); ask(Date.now()); await again(); })}>{say.tidyNow}</Button></Row></Row>
    {now.turnedOff && <InlineMessage tone="warning">{say.turnedOff}</InlineMessage>}
    {error}
    <Dialog open={looking} width="lg" title={say.nightsMade} description={say.nightsMadeNote} onOpenChange={look}><Made nights={nights} busy={now.running} onUndo={undo} /></Dialog>
  </SettingsRow>;
}

/** Where their memory is. One that was there before they were goes on where it is, under the numbers it has. */
export function MemoryFile({ of: { id, name, memory, isMemoryGone, sharesMemoryWith } }: { of: Companion }) {
  const all = useSay(), say = all.habits, toast = useToast(), [found, find] = useState<{ file: string; names: Result<"companion.memoryNames">["names"] }>(), [chosen, choose] = useState<string>(), [sides, side] = useState<{ person?: string | undefined; self?: string | undefined }>({}), { error, done } = useDone(), key = ({ engine, task }: { engine: string; task: string }) => `${engine}/${task}`;
  // Named as we name the two, or as the companion is called, nobody has to say who is who.
  const take = (one: Result<"companion.memoryNames">["names"][number]) => { const has = (known: readonly string[]) => one.by.find(({ name }) => known.includes(name))?.name; choose(key(one)); side({ person: has(["the person"]), self: has(["they themselves", name]) }); };
  const look = (picked: File | undefined) => done(async () => { if (!picked) return; const file = bridge.pathOf(picked), { names } = await call("companion.memoryNames", { file }); if (!names.length) throw new Error(say.noMemory); take(names[0]!); find({ file, names }); })();
  const have = async () => { const { file, names } = found!, { task, engine } = names.find(one => key(one) === chosen)!, { copy } = await call("companion.haveMemory", { companion: id, place: { file, task, engine, ...sides.person && { person: sides.person }, ...sides.self && { self: sides.self } } }); await readCompanions(); find(undefined); toast.show({ title: copy ? say.copied(copy) : say.moved }); };
  const by = found?.names.find(one => key(one) === chosen)?.by ?? [], isSaid = !by.length || sides.person !== undefined && sides.self !== undefined;
  /** The two cannot be one. That it says neither is an answer as well. */
  const whoIs = (is: "person" | "self", label: string) => <Field label={label}><Select value={sides[is] ?? null} onChange={to => side({ ...sides, [is]: to ?? undefined })} options={[...by.filter(({ name }) => name !== sides[is === "person" ? "self" : "person"]).map(({ name, entries }) => ({ value: name, label: all.learn.by[name] ?? name, description: say.pieces(entries) })), { value: "", label: say.nobody }]} /></Field>;
  return <SettingsRow title={say.keptIn} description={memory ? `${memory.file} · ${memory.task}` : say.keptHere} control={<><FileButton size="sm" variant="outline" icon="database" accept=".db,.sqlite,.sqlite3" multiple={false} onFiles={([file]) => void look(file)}>{say.useFile}</FileButton>{memory && <Button size="sm" variant="ghost" icon="undo" action={done(async () => { await call("companion.haveMemory", { companion: id, place: null }); await readCompanions(); })}>{say.backHere}</Button>}</>}>
    {isMemoryGone && <InlineMessage tone="warning">{say.fileGone}</InlineMessage>}
    {sharesMemoryWith.length > 0 && <Text as="p" size="sm" tone="subtle">{say.sameFile(sharesMemoryWith.join(say.comma))}</Text>}
    {error}
    <Dialog open={!!found} title={say.useFile} description={found?.file} onOpenChange={() => find(undefined)} footer={<><Button onClick={() => find(undefined)}>{all.fresh.leave}</Button><Button variant="solid" disabled={!isSaid} action={have}>{say.goOnWith}</Button></>}>
      {found && <Stack gap={3}><Field label={say.whichIs}><Select value={chosen ?? null} onChange={to => { const one = found.names.find(one => key(one) === to); if (one) take(one); }} options={found.names.map(one => ({ value: key(one), label: one.task, description: say.pieces(one.entries) }))} /></Field>{by.length > 0 && <>{whoIs("person", say.whoIsYou)}{whoIs("self", say.whoIsIt)}</>}<Text as="p" size="sm" tone="subtle">{say.useFileNote}</Text></Stack>}
    </Dialog>
  </SettingsRow>;
}
