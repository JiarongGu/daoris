// What is done when its time comes. Orca keeps the times and has them kept. Here they are put as the person reads and chooses them, and put back.
import { timeFrom, toInstant, toWall, localZone, minutesOf } from "@daoris/ui/calendar";
import type { RuleCheck, ScheduleDraft, ScheduleOutcome, ScheduleRule } from "@daoris/ui/operations";
import type { Automation, AutomationRun } from "@daoris/refs/orca";
import { EVENT_ONLY_SCHEDULE, nextAutomationOccurrenceAfter, parseSchedule } from "@daoris/refs/orca-tools";
import { isReached } from "./plugins.ts";
import type { Companion, Project, State } from "./store.ts";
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
    const minutes = sorted(rule.minutes), hours = sorted(rule.hours), days = onDays(sorted(rule.daysOfWeek)), [first = 0] = minutes, last = hours.at(-1)!, step = hours.length > 1 ? hours[1]! - hours[0]! : 24;
    if (rule.months.size < 12 || rule.dayOfMonthRestricted && rule.dayOfWeekRestricted) return { kind: "other", said: rrule };
    if (rule.dayOfMonthRestricted) return minutes.length > 1 ? { kind: "other", said: rrule } : { kind: "monthly", days: sorted(rule.daysOfMonth), times: hours.map(hour => clock(hour, first)) };
    if (minutes.length > 1) return first === 0 && isEven(minutes, 60 / minutes.length) && isEven(hours, 1) ? { kind: "interval", minutes: 60 / minutes.length, ...hours.length < 24 && { from: clock(hours[0]!), until: last === 23 ? "24:00" : clock(last + 1) }, ...days } : { kind: "other", said: rrule };
    return first === 0 && hours.length > 3 && isEven(hours, step) ? { kind: "interval", minutes: step * 60, ...(hours[0] !== 0 || last + step < 24) && { from: clock(hours[0]!), until: clock(last) }, ...days } : { kind: "daily", times: hours.map(hour => clock(hour, first)), ...days };
  } catch { return { kind: "other", said: rrule }; }
}

/** Without a companion a maker's agent does it, in the folder itself. */
export const agentKey = (maker: string) => `agent/${maker}`;
/** Where one is done that is not simply in the folder of its project: in a copy of it, or each time in one of its own. It can stay there, and cannot be chosen. */
export const AS_IT_IS = "as-it-is";
/** One as the person changes it. */
export function draftOf(one: Automation, { projects, prompt, project }: { projects: readonly Project[]; /** What it is to do, without the folder it is told of, and the project that is. */ prompt: string; project: Project | undefined }, say: Say): ScheduleDraft {
  const at = !one.bot && projects.flatMap(project => project.workspaces.map(place => ({ project, place }))).find(({ place }) => place.id === one.workspaceId);
  return { title: one.name, prompt, rule: ruleOf(one, say), zone: one.timezone ?? localZone(), who: one.bot?.botId ?? agentKey(one.agentId), place: one.workspaceMode === "new_per_run" || at && !at.place.isMain ? AS_IT_IS : (project ?? (at || undefined)?.project)?.id ?? "", tell: one.bot?.resultsTo ?? "chat", missed: (one.missedRunGraceMinutes ?? 720) > 1 ? "run-once" : "skip" };
}
/** Where a companion can tell what came of it. Their own conversation of that time is there in any case. */
export const tellsOf = (companion: Companion | undefined, plugins: State["plugins"], say: Say) => companion ? [{ id: "chat", label: say.times.tells.chat }, ...isReached(companion, plugins) ? [{ id: "owner", label: say.times.tells.owner }] : [], { id: "none", label: say.times.tells.none }] : [];
/** What is to be told to Orca of one: all of a new one, and of one that is there what the person changed and nothing else. The rest stays as it is kept, also what
 *  is not shown here. */
export function toldOf(next: ScheduleDraft, was: { one: Automation; draft: ScheduleDraft } | undefined, { companions, plugins, projects, home, told }: Pick<State, "companions" | "plugins" | "projects" | "home"> & { /** The words with the folder they are about. */ told: (prompt: string, project: Project | undefined) => string }, say: Say): { updates: Record<string, unknown> } | { error: string } {
  const { title: name, rule, zone: timezone, who = "", place, missed } = next, isNew = (what: keyof ScheduleDraft) => !was || JSON.stringify(was.draft[what]) !== JSON.stringify(next[what]);
  const companion = companions.find(({ id }) => id === who), project = projects.find(({ id }) => id === place), at = project ?? home;
  const updates: Record<string, unknown> = { ...isNew("title") && { name }, ...isNew("missed") && { missedRunGraceMinutes: missed === "skip" ? 1 : 720 } };
  if (isNew("prompt") || companion && isNew("place")) updates.prompt = companion ? told(next.prompt, project) : next.prompt;
  if (isNew("rule") || isNew("zone")) {
    const kept = rule.kind === "other" ? undefined : keptAs(rule, timezone, say);
    if (kept && "error" in kept) return kept;
    Object.assign(updates, kept && { dtstart: Date.now() }, kept, { timezone });
  }
  // Whoever does not reach the person elsewhere has no way to tell them anything there.
  const resultsTo = companion && tellsOf(companion, plugins, say).some(({ id }) => id === next.tell) ? next.tell : "chat";
  if (companion ? isNew("who") || (was?.one.bot?.resultsTo ?? "chat") !== resultsTo && isNew("tell") : isNew("who")) Object.assign(updates, companion ? { ...isNew("who") && { agentId: companion.maker }, bot: { runsIn: "new", ...was?.one.bot, resultsTo, botId: companion.id } } : { agentId: who.slice(agentKey("").length) });
  if (!companion && isNew("place") && place !== AS_IT_IS) Object.assign(updates, { workspace: `id:${at!.workspaces.find(({ isMain }) => isMain)!.id}`, workspaceMode: "existing" });
  return { updates };
}

type Kept = Pick<Automation, "rrule" | "once"> & { /** Only of what does not come round. */ dtstart?: number };
/** The same as Orca keeps it, or why it cannot keep that: it knows the hours of a day and one minute for all of them. */
export function keptAs(rule: ScheduleRule, zone: string, say: Say, now = Date.now()): Kept | { error: string } {
  const why = say.times.cannot, days = "weekdays" in rule && rule.weekdays ? rule.weekdays.length ? [...rule.weekdays].sort().join() : "" : "*";
  if (!days) return { error: why.noDays };
  switch (rule.kind) {
    case "once": {
      if (!rule.at) return { error: why.noTime };
      const by = toInstant(rule.at, zone);
      return by <= now ? { error: why.past } : by > now + 360 * 86_400_000 ? { error: why.far } : { ...EVENT_ONLY_SCHEDULE, once: { by } };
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
/** Orca writes one that was stopped down as one that failed. */
const isStopped = ({ error }: AutomationRun) => !!error && /^Cancelled/.test(error);
export const outcomeOf = (run: AutomationRun): ScheduleOutcome => ({ id: run.id, at: run.dispatchedAt ?? run.createdAt, state: isStopped(run) ? "stopped" : states[run.status], ...run.chatSessionId && { run: run.chatSessionId }, text: isStopped(run) ? "" : (run.error ?? run.outputSnapshot?.content ?? "").trim().split("\n")[0]!.slice(0, 160) });
