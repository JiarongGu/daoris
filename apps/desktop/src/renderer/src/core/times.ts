// What is done when its time comes. Orca keeps the times and has them kept. Here they are put as the person reads and chooses them, and put back.
import { timeFrom, toInstant, toWall, localZone, minutesOf } from "@daoris/ui/calendar";
import type { RuleCheck, ScheduleOutcome, ScheduleRule } from "@daoris/ui/operations";
import type { Automation, AutomationRun } from "@daoris/refs/orca";
import { nextAutomationOccurrenceAfter, parseSchedule } from "@daoris/refs/orca-tools";
import type { Say } from "./words.ts";

type Weekday = NonNullable<Extract<ScheduleRule, { kind: "daily" }>["weekdays"]>[number];
const codes = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"], sorted = (all: Iterable<number>) => [...all].sort((one, other) => one - other), clock = (hour: number, minute = 0) => timeFrom(hour * 60 + minute);
/** All days is said by naming none. */
const onDays = (days: readonly number[]) => days.length && days.length < 7 ? { weekdays: days as readonly Weekday[] } : {};
/** Whether these follow one another, `by` so many. */
const isEven = (all: readonly number[], by: number) => all.every((one, at) => !at || one - all[at - 1]! === by);

/** When one comes round. What is kept in a way that cannot be chosen here is told as it is kept. */
export function ruleOf({ once, on, rrule, timezone = localZone() }: Pick<Automation, "once" | "on" | "rrule" | "timezone">, say: Say): ScheduleRule {
  if (once) return once.by ? { kind: "once", at: toWall(once.by, timezone) } : { kind: "other", said: say.times.waits };
  if (on?.length) return { kind: "other", said: say.times.waits };
  try {
    const rule = parseSchedule(rrule);
    if (rule.kind === "rrule") return rule.freq === "HOURLY" ? rule.byMinute ? { kind: "other", said: say.times.hourly(rule.byMinute) } : { kind: "interval", minutes: 60 } : { kind: "daily", times: [clock(rule.byHour, rule.byMinute)], ...rule.freq === "WEEKLY" && onDays(sorted(rule.byDay.map(day => codes.indexOf(day)))) };
    const minutes = sorted(rule.minutes), hours = sorted(rule.hours), days = onDays(sorted(rule.daysOfWeek)), [first = 0] = minutes, last = hours.at(-1)!, step = hours.length > 1 ? hours[1]! - hours[0]! : 24, allDay = hours[0] === 0 && last + step >= 24;
    if (rule.months.size < 12 || rule.dayOfMonthRestricted && rule.dayOfWeekRestricted) return { kind: "other", said: rrule };
    if (rule.dayOfMonthRestricted) return minutes.length > 1 ? { kind: "other", said: rrule } : { kind: "monthly", days: sorted(rule.daysOfMonth), times: hours.map(hour => clock(hour, first)) };
    if (minutes.length > 1) return first === 0 && isEven(minutes, 60 / minutes.length) && isEven(hours, 1) ? { kind: "interval", minutes: 60 / minutes.length, ...!allDay && { from: clock(hours[0]!), until: last === 23 ? "24:00" : clock(last + 1) }, ...days } : { kind: "other", said: rrule };
    return first === 0 && hours.length > 3 && isEven(hours, step) ? { kind: "interval", minutes: step * 60, ...!allDay && { from: clock(hours[0]!), until: clock(last) }, ...days } : { kind: "daily", times: hours.map(hour => clock(hour, first)), ...days };
  } catch { return { kind: "other", said: rrule }; }
}

type Kept = Pick<Automation, "rrule" | "once">;
/** The same as Orca keeps it, or why it cannot keep that: it knows the hours of a day and one minute for all of them. */
export function keptAs(rule: ScheduleRule, zone: string, say: Say, now = Date.now()): Kept | { error: string } {
  const why = say.times.cannot, days = "weekdays" in rule && rule.weekdays ? rule.weekdays.length ? [...rule.weekdays].sort().join() : "" : "*";
  if (!days) return { error: why.noDays };
  switch (rule.kind) {
    case "once": {
      if (!rule.at) return { error: why.noTime };
      const by = toInstant(rule.at, zone);
      return by <= now ? { error: why.past } : by > now + 360 * 86_400_000 ? { error: why.far } : { rrule: "FREQ=DAILY;BYHOUR=9;BYMINUTE=0", once: { by } };
    }
    case "daily": case "monthly": {
      const times = rule.times.filter(Boolean).map(minutesOf), minutes = new Set(times.map(time => time % 60));
      if (!times.length || times.length < rule.times.length) return { error: why.noTime };
      if (minutes.size > 1) return { error: why.minutes };
      if (rule.kind === "monthly" && !rule.days.length) return { error: why.noDays };
      if (rule.kind === "monthly" && rule.days.includes(-1)) return { error: why.lastDay };
      return { rrule: `${[...minutes][0]} ${sorted(times.map(time => Math.floor(time / 60))).join()} ${rule.kind === "monthly" ? sorted(rule.days).join() : "*"} * ${rule.kind === "monthly" ? "*" : days}` };
    }
    case "interval": {
      const { minutes, from = "00:00", until = "24:00" } = rule;
      if (!from || !until) return { error: why.noTime };
      const start = minutesOf(from), end = until === "24:00" ? 1440 : minutesOf(until);
      if (start % 60 || end % 60 || end <= start) return { error: why.hours };
      if (minutes >= 60 ? minutes % 60 : !minutes || 60 % minutes) return { error: why.every };
      const first = start / 60, last = end / 60, all = minutes < 60 ? last - 1 : Math.min(23, last), step = Math.max(1, minutes / 60);
      return { rrule: `${minutes < 60 ? `*/${minutes}` : 0} ${Array.from({ length: Math.floor((all - first) / step) + 1 }, (_, at) => first + at * step).join()} * * ${days}` };
    }
    default: return { error: why.noTime };
  }
}
/** The next few times, from Orca itself. */
export function nextOf({ rrule, once, on, timezone, dtstart = 0 }: Kept & Partial<Pick<Automation, "on" | "timezone" | "dtstart">>, few = 3, now = Date.now()): number[] {
  if (once) return once.by && once.by > now ? [once.by] : [];
  const next: number[] = [];
  if (!on?.length) try { while (next.length < few) next.push(nextAutomationOccurrenceAfter(rrule, dtstart, next.at(-1) ?? now, timezone)); } catch { /* it does not come round again */ }
  return next;
}
export function checkRule(rule: ScheduleRule, zone: string, say: Say): RuleCheck {
  if (rule.kind === "other") return {};
  const kept = keptAs(rule, zone, say);
  return "error" in kept ? { error: kept.error } : { next: nextOf({ ...kept, timezone: zone }), ...rule.kind === "interval" && rule.minutes < 30 && { warning: say.times.often } };
}

const states: Record<AutomationRun["status"], ScheduleOutcome["state"]> = { pending: "running", dispatching: "running", dispatched: "running", completed: "done", skipped_precheck: "skipped", skipped_missed: "missed", skipped_unavailable: "skipped", skipped_needs_interactive_auth: "skipped", dispatch_failed: "failed" };
export const isUnderWay = ({ status }: AutomationRun) => states[status] === "running";
export const outcomeOf = (run: AutomationRun): ScheduleOutcome => ({ id: run.id, at: run.dispatchedAt ?? run.createdAt, state: states[run.status], ...run.chatSessionId && { run: run.chatSessionId }, text: (run.error ?? run.outputSnapshot?.content ?? "").trim().split("\n")[0]!.slice(0, 160) });
