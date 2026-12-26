// What the work here took: tokens by day and by model, what they would have cost, and when the subscriptions have room again. A
// subscription's limit is another measure than tokens, so the two stand apart and neither is worked out from the other.
import { useEffect, useMemo, useState } from "react";
import { addDays, BarChart, dayKey, DataPanel, formatDate, formatMoney, formatNumber, Metric, MetricGroup, RankBars, UpcomingTimeline, type BarSeries, type DataColor, type UpcomingItem } from "@daoris/ui/data";
import { Segmented } from "@daoris/ui/forms";
import { Empty, IconButton, InlineMessage, Loading, Row, Stack, Text } from "@daoris/ui/foundation";
import { modelName } from "@daoris/refs/orca-tools";
import { nameOf, when, windowsOf } from "../core/accounts.ts";
import { makerName } from "../core/people.ts";
import { call, useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import type { Result } from "../../../bridge.ts";

type Read = Result<"usage.read">["makers"][number];
type Tokens = Pick<Read["days"][number], "input" | "cached" | "output">;
/** What was read again out of what the maker had kept is most of it and costs least, so it is the paler of the two that are read. */
const COLORS = { input: 5, cached: "color-mix(in oklab, var(--du-hue-5) 55%, var(--du-surface))", output: 1 } satisfies Record<keyof Tokens, DataColor>;
const KINDS = ["input", "cached", "output"] as const, RANGES = ["7d", "30d", "90d"] as const;
const all = ({ input, cached, output }: Tokens) => input + cached + output;
const add = (one: Tokens, other: Tokens): Tokens => ({ input: one.input + other.input, cached: one.cached + other.cached, output: one.output + other.output });
const none: Tokens = { input: 0, cached: 0, output: 0 };

/** Every day of the range from the first with any use on, those without any too. */
function daysOf(makers: readonly Read[]): ({ day: string } & Tokens)[] {
  const known = new Map<string, Tokens>();
  for (const { day, ...tokens } of makers.flatMap(({ days }) => days)) known.set(day, add(known.get(day) ?? none, tokens));
  const [first] = [...known.keys()].sort(), today = dayKey(Date.now()), found: ({ day: string } & Tokens)[] = [];
  if (first) for (let at = new Date(`${first}T12:00`).getTime(); dayKey(at) <= today; at = addDays(at, 1)) found.push({ day: dayKey(at), ...known.get(dayKey(at)) ?? none });
  return found;
}

/** When each account that was used has room again. */
function useComing(): UpcomingItem[] {
  const say = useSay().accounts, accounts = useStore(state => state.accounts), makers = useStore(state => state.makers);
  return useMemo(() => accounts.flatMap(({ agent, accounts }) => accounts.filter(({ needsSignIn, off, sameAs }) => !needsSignIn && !off && !sameAs).flatMap(one => windowsOf(one, say).filter(({ used, resetsAt }) => used && resetsAt).map(({ id, label, used, resetsAt, level }): UpcomingItem => ({
    key: `${one.accountId}/${id}`, at: resetsAt!, title: `${makerName(makers, agent)} · ${nameOf(one)}`, note: `${label} · ${say.taken(Math.round(used! * 100))}`, tone: level === "spent" ? "danger" : level === "close" ? "warning" : undefined,
  })))), [accounts, makers, say]);
}

export function Usage() {
  const say = useSay().usage, names = useStore(state => state.makers), coming = useComing(), [range, choose] = useState<(typeof RANGES)[number]>("30d"), [again, ask] = useState(0);
  const [read, put] = useState<{ range: string; makers: readonly Read[] }>(), [error, fail] = useState<string>(), [busy, work] = useState(true), lang = document.documentElement.lang;
  useEffect(() => {
    let here = true;
    work(true);
    fail(undefined);
    call("usage.read", { range, again: again > 0 }).then(({ makers }) => { if (here) put({ range, makers }); }, (why: Error) => { if (here) fail(why.message); }).finally(() => { if (here) work(false); });
    return () => { here = false; };
  }, [range, again]);

  const makers = read?.makers ?? [], days = useMemo(() => daysOf(makers), [makers]), sum = days.reduce<Tokens>(add, none), costs = makers.flatMap(({ cost }) => cost ?? []), talks = makers.reduce((sum, { conversations }) => sum + conversations, 0);
  const money = (cost: number) => formatMoney(cost, "USD", {}, lang), short = (value: number) => formatNumber(value, { compact: true }, lang), exact = (value: number) => formatNumber(value, {}, lang);
  const series = KINDS.map((key): BarSeries => ({ key, name: say[key], color: COLORS[key], values: days.map(day => day[key]) }));
  const models = makers.flatMap(({ agent, models }) => models.map(({ model, cost, ...tokens }) => ({ key: `${agent}/${model}`, name: modelName(agent, model), value: all(tokens), parts: KINDS.map(key => ({ key, value: tokens[key], color: COLORS[key] })), note: [makerName(names, agent), cost === null ? say.noPrice : say.about(money(cost))].join(" · ") })));
  return <Stack gap={6}>
    <Row justify="between" wrap>
      <Segmented size="sm" aria-label={say.range} value={range} onChange={choose} options={RANGES.map(value => ({ value, label: say.ranges[value] }))} />
      <IconButton size="sm" icon="refresh" label={say.again} busy={busy} onClick={() => ask(again + 1)} />
    </Row>
    {error && <InlineMessage tone="danger">{say.failed} {error}</InlineMessage>}
    {makers.filter(({ error }) => error).map(({ agent, error, readAt }) => <InlineMessage key={agent} tone="warning"><span title={error!}>{say.uncounted(makerName(names, agent), readAt ? when(readAt) : undefined)}</span></InlineMessage>)}
    {!read ? !error && <Loading label={say.counting} /> : !days.length ? <Empty title={say.nothing} description={say.only} /> : <>
      <MetricGroup label={say.total} minWidth={150} joined>
        <Metric size="sm" label={say.total} value={<span title={exact(all(sum))}>{short(all(sum))}</span>} description={say.only} />
        <Metric size="sm" label={say.cost} hint={say.costNote} value={costs.length ? say.about(money(costs.reduce((sum, cost) => sum + cost, 0))) : null} description={makers.some(({ isPart }) => isPart) ? say.part : undefined} />
        <Metric size="sm" label={say.talks} value={exact(talks)} />
      </MetricGroup>
      <DataPanel title={say.daily} switchable>
        <BarChart label={say.daily} mode="stack" height={200} series={series} format={exact} formatAxis={short} categories={days.map(({ day }) => { const at = `${day}T12:00`; return { key: day, label: formatDate(at, "weekday", lang), tick: formatDate(at, "day", lang) }; })} />
      </DataPanel>
      <DataPanel title={say.models}><RankBars label={say.models} basis="total" format={short} items={models} /></DataPanel>
    </>}
    <DataPanel title={say.coming} description={say.comingNote}>{coming.length ? <UpcomingTimeline label={say.coming} items={coming} /> : <Text tone="subtle">{say.noComing}</Text>}</DataPanel>
  </Stack>;
}
