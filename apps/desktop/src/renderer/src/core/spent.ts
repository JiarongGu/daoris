// What a stretch of work took, by what the maker's program wrote down of each reply.
import { formatNumber } from "@daoris/ui/data";
import type { TurnData } from "@daoris/ui/conversation";
import { modelName } from "@daoris/refs/orca-tools";
import type { Spent } from "./store.ts";
import type { Say } from "./words.ts";

/** What was given after the line before and up to this one. A turn's first can be stamped a moment before the turn began. */
export const spentIn = (replies: readonly Spent[] = [], after: number, to: number) => replies.filter(({ at }) => after < at && at <= to);
/** The models that did it, which need not be the one that was chosen, how hard they thought and how many tokens that came to. */
export function tookOf(replies: readonly Spent[], say: Say): { runs: string; facts: TurnData["facts"] } {
  const each = (told: (one: Spent) => string | null | undefined) => [...new Set(replies.flatMap(one => told(one) || []))].join(", ");
  const models = each(({ agent, model }) => model && modelName(agent, model)), effort = each(({ effort }) => effort && (say.run.efforts[effort] ?? effort));
  const sum = (kind: "input" | "cached" | "output") => ({ label: say.talk.facts[kind], value: formatNumber(replies.reduce((sum, one) => sum + one[kind], 0), {}, document.documentElement.lang) });
  return { runs: [models, effort].filter(Boolean).join(" · "), facts: [sum("input"), sum("cached"), sum("output")] };
}
