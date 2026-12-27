// What an agent runs on: which model, how hard it thinks, what it may do, and how full the model is.
import { useMemo } from "react";
import type { Filling, Item } from "@daoris/refs/orca";
import type { ContextUsage } from "@daoris/ui/context";
import type { EffortOption, ModelMaker, ModelOption } from "@daoris/ui/prompt";
import { makerName, type Role } from "./people.ts";
import { readModels, useStore, type Choice, type Maker, type Reading, type Run, type Seat, type State } from "./store.ts";
import type { Say } from "./words.ts";

/** What is known of it. What is missing nobody has said yet. */
export interface Runs { maker: string; model?: string | undefined; effort?: string | undefined; permissions?: string | undefined }

/** As the person chose it for this conversation, or as its role says, or as its maker does by itself. What it may do is as they said it for
 *  this conversation, or for the role, or for everybody, whoever's agent it is. */
export function runsOf(role: Pick<Role, "maker" | "model" | "permissions"> | undefined, choice: Choice | undefined, everybody?: string, run?: Run): Runs {
  const maker = choice?.maker ?? role?.maker ?? "claude", as = role?.maker === maker ? role : undefined;
  return { maker, model: choice?.model ?? as?.model ?? run?.model, effort: choice?.effort ?? run?.effort, permissions: (choice?.permissions ?? role?.permissions ?? everybody) as string | undefined };
}

/** What is chosen for several goes for the first of them. The others may do the same, and run on what is theirs. */
export const choiceFor = (at: number, choice: Choice | undefined): Choice | undefined => !at ? choice : choice?.permissions === undefined ? undefined : { permissions: choice.permissions };

/** What there is to let a maker's agent do. One that never asks does everything. */
export const modesOf = (maker: Maker | undefined): readonly string[] => maker?.permissions.length ? maker.permissions : ["full-access"];
/** What it does then: one that has no such mode asks. */
export const mayOf = (maker: Maker | undefined, permissions: string | undefined) => { const modes = maker ? modesOf(maker) : [permissions ?? "ask"]; return modes.find(id => id === permissions) ?? modes[0]!; };

/** Whose agent is to take over from the one that works there now, and what that one still has going. It takes over once nothing is. Where it
 *  cannot, whoever is there `stays`. */
export function nextAt({ maker, role: id, choice, session = "", stays }: Seat, roles: readonly Role[] | undefined, besides: State["besides"]) {
  const next = choice?.maker ?? roles?.find(role => role.id === id)?.maker;
  return maker && next && next !== maker && !stays ? { maker: next, going: besides[session]?.children?.filter(({ settledAt }) => settledAt === undefined) ?? [] } : undefined;
}

/** Models are told apart across makers. */
export const modelKey = (maker: string, model: string) => `${maker}/${model}`;
export const fromKey = (key: string) => { const at = key.indexOf("/"); return { maker: key.slice(0, at), model: key.slice(at + 1) }; };

/** What stands where a maker's models would as long as there are none. */
export const noModels = (agent: string, how: Reading = "reading", say: Say) => how === "reading" ? { note: say.run.reading, reading: true } : { note: say.run.unread[how], onRetry: () => readModels(agent, true) };

/** Every model there is to choose from, of the makers that are signed in, those already at work and those the person has a role with. */
export function useModels(own: readonly string[], say: Say) {
  const makers = useStore(state => state.makers), accounts = useStore(state => state.accounts), models = useStore(state => state.models), readings = useStore(state => state.readings), roles = useStore(state => state.cast?.roles), key = [...own, ...roles?.map(({ maker }) => maker) ?? []].join();
  const offered = useMemo(() => [...new Set([...key.split(",").filter(Boolean), ...accounts.filter(({ accounts }) => accounts.some(({ needsSignIn }) => !needsSignIn)).map(({ agent }) => agent)])], [key, accounts]);
  return useMemo(() => {
    const efforts = new Map<string, EffortOption>();
    for (const agent of offered) for (const model of models[agent] ?? []) for (const { id, label, description } of model.efforts ?? []) efforts.set(id, { id, name: say.run.efforts[id] ?? label, description });
    return {
      offered, efforts: [...efforts.values()],
      models: offered.flatMap(agent => (models[agent] ?? []).map(({ id, label, description, efforts, defaultEffort }): ModelOption => ({ id: modelKey(agent, id), code: id, name: label, maker: makerName(makers, agent), description, efforts: efforts?.map(({ id }) => id), defaultEffort }))),
      makers: offered.map((agent): ModelMaker => ({ name: makerName(makers, agent), ...!models[agent]?.length && noModels(agent, readings?.[agent], say) })),
      /** What a maker takes where nobody names one. */
      usual: (agent: string) => models[agent]?.find(({ isDefault }) => isDefault)?.id,
    };
  }, [offered, models, readings, makers, say]);
}

/** As the newest turn that was told of it says, or as it was when the conversation was opened. */
export function fillingOf(rows: readonly Item[] | undefined, run: Run | undefined, say: Say): ContextUsage | undefined {
  const told = rows?.flatMap(({ body, agentId }) => body.kind === "turn" && !agentId && body.contextUsage ? body.contextUsage : []) ?? [];
  const used = told.findLast(({ used }) => used)?.used ?? run?.filling?.used, window = told.findLast(({ window }) => window)?.window ?? run?.filling?.window;
  return usageOf(used, window?.tokens, say);
}

function usageOf(used: Filling["used"], limit: number | undefined, say: Say): ContextUsage | undefined {
  if (used?.kind === "estimate") { const { inputTokens, cacheCreationInputTokens, cacheReadInputTokens } = used.usage; return { shares: [], total: inputTokens + cacheCreationInputTokens + cacheReadInputTokens, limit, measured: "provider" }; }
  if (used?.kind !== "report") return undefined;
  const part = ({ id, name, tokens }: (typeof used.categories)[number]) => ({ id: id ?? name, label: say.run.parts[name.toLowerCase()] ?? name, tokens });
  // Claude counts what is free, and what it keeps free, among the rest.
  const free = /^free space$/i, held = /^autocompact buffer$/i, taken = used.categories.filter(({ name, tokens }) => tokens > 0 && !free.test(name) && !held.test(name));
  return { shares: taken.filter(({ deferred }) => !deferred).map(part), deferred: taken.filter(({ deferred }) => deferred).map(part), total: used.usedTokens, limit: used.windowTokens, reserved: used.categories.find(({ name }) => held.test(name))?.tokens, compactAt: used.autoCompactAtTokens, measured: "provider", split: "provider" };
}
