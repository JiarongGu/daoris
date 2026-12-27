// What an agent runs on: which model, how hard it thinks, what it may do, and how full the model is.
import { useMemo } from "react";
import type { Filling, Item } from "@daoris/refs/orca";
import type { ContextUsage } from "@daoris/ui/context";
import type { EffortOption, ModelMaker, ModelOption } from "@daoris/ui/prompt";
import { KNOWN_EFFORT_LEVELS, modelName, orderEffortLevels } from "@daoris/refs/orca-tools";
import { makerName, type Role } from "./people.ts";
import { readModels, useStore, type Choice, type Maker, type Model, type Run, type Seat, type State } from "./store.ts";
import type { Say } from "./words.ts";

/** What is known of it. What is missing nobody has said yet. */
export interface Runs {
  maker: string; model?: string | undefined; effort?: string | undefined; permissions?: string | undefined;
  /** How hard the agent at work there thinks until it is told otherwise, also while another maker's is chosen. */
  standing?: string | undefined;
}

/** As the person chose it for this conversation, or as its role says, or as its maker does by itself. What it may do is as they said it for
 *  this conversation, or for the role, or for everybody, whoever's agent it is. `run` is what the agent `at` work there runs on, which says
 *  nothing of another maker's. */
export function runsOf(role: Pick<Role, "maker" | "model" | "permissions"> | undefined, choice: Choice | undefined, everybody?: string, run?: Run, at?: string): Runs {
  const maker = choice?.maker ?? role?.maker ?? "claude", as = role?.maker === maker ? role : undefined, now = at === undefined || at === maker ? run : undefined;
  return { maker, model: choice?.model ?? as?.model ?? now?.model, effort: choice?.effort ?? now?.effort, permissions: (choice?.permissions ?? role?.permissions ?? everybody) as string | undefined, standing: run?.effort };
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

/** A maker's models to choose from, with the one that is chosen, also where its maker does not list it. */
export function choicesOf(agent: string, models: readonly Model[] = [], chosen: string | undefined, say: Say): readonly (Partial<Model> & Pick<Model, "id" | "label">)[] {
  return chosen === undefined || models.some(({ id }) => id === chosen) ? models : [...models, { id: chosen, label: modelName(agent, chosen), description: models.length ? say.run.unlisted : undefined }];
}
/** How it went when a maker's models were last read, and how to have that done again. What was read before is there meanwhile. */
export function readingOf(agent: string, { models, readings }: Pick<State, "models" | "readings">, say: Say) {
  const how = readings?.[agent] ?? (models[agent] ? undefined : "reading"), has = !!models[agent]?.length, reading = how === "reading";
  return { reading, note: reading ? has ? undefined : say.run.reading : how && (has ? say.run.before(say.run.unread[how]) : say.run.unread[how]), onRetry: () => readModels(agent, true, true) };
}

/** From the least to the most, whichever way round a maker lists them. */
const ordered = <Level extends { id: string }>(levels: readonly Level[]) => orderEffortLevels(levels.map(level => ({ value: level.id, level }))).map(({ level }) => level);
/** The level that is named for a person who names none, of a model of `maker`'s. An agent at work goes on thinking as hard as before then, so to have
 *  it think as hard as a model does by itself that level is named, and where nobody knows which that is the one it is at stands in for it, as
 *  with Orca. None is named to an agent that is yet to begin. */
export const unsaidOf = (run: Runs | undefined, working: string | undefined, maker: string, model: Pick<ModelOption, "defaultEffort"> | undefined) =>
  maker !== working ? undefined : model?.defaultEffort ?? run?.standing ?? (run?.maker === working ? run.effort : undefined);
/** How hard it thinks. What the person chose before it was known what `model` can do is kept, and counts for nothing where that has no such level: it
 *  thinks as hard as it does by itself then, or goes on as before where nobody knows how hard that is. The host goes by the same. */
export function levelOf(run: Runs | undefined, choice: Choice | undefined, model: Pick<ModelOption, "efforts" | "defaultEffort"> | undefined, working?: string) {
  const { effort, maker = "", standing } = run ?? {};
  if (effort === undefined || effort !== choice?.effort || !model?.efforts || model.efforts.includes(effort)) return effort;
  return model.defaultEffort ?? (maker === working && standing !== undefined && model.efforts.includes(standing) ? standing : undefined);
}

/** Every model there is to choose from, of the makers that are signed in, the one already at work and those the person has a role with. What is
 *  chosen is among them, and so is what the turn at hand runs on `still`. */
export function useModels(run: Runs | undefined, say: Say, still?: Runs) {
  const makers = useStore(state => state.makers), accounts = useStore(state => state.accounts), models = useStore(state => state.models), readings = useStore(state => state.readings), looks = useStore(state => state.looks), roles = useStore(state => state.cast?.roles), key = [run?.maker, still?.maker, ...roles?.map(({ maker }) => maker) ?? []].join();
  const { maker: own, model: chosen } = run ?? {}, { maker: before, model: used } = still ?? {};
  const offered = useMemo(() => [...new Set([...key.split(",").filter(Boolean), ...accounts.filter(({ accounts }) => accounts.some(({ needsSignIn }) => !needsSignIn)).map(({ agent }) => agent)])], [key, accounts]);
  return useMemo(() => {
    // One that no model has now can still be asked for, and is lower or higher than those there are.
    const efforts = new Map<string, EffortOption>(KNOWN_EFFORT_LEVELS.map(id => [id, { id, name: say.run.efforts[id] ?? id }]));
    const choices = (agent: string) => [...new Map([agent === own ? chosen : undefined, agent === before ? used : undefined].flatMap(model => choicesOf(agent, models[agent], model, say)).map(model => [model.id, model])).values()];
    for (const agent of offered) for (const model of models[agent] ?? []) for (const { id, label, description } of model.efforts ?? []) efforts.set(id, { id, name: say.run.efforts[id] ?? label, description, unranked: !KNOWN_EFFORT_LEVELS.includes(id.toLowerCase()) });
    return {
      offered, efforts: ordered([...efforts.values()]),
      models: offered.flatMap(agent => choices(agent).map(({ id, label, description, efforts, defaultEffort }): ModelOption => ({ id: modelKey(agent, id), code: id, name: label, maker: makerName(makers, agent), description, efforts: efforts && ordered(efforts).map(({ id }) => id), defaultEffort, reading: looks?.[modelKey(agent, id)] }))),
      makers: offered.map((agent): ModelMaker => ({ name: makerName(makers, agent), ...readingOf(agent, { models, readings }, say) })),
      /** What a maker takes where nobody names one. */
      usual: (agent: string) => models[agent]?.find(({ isDefault }) => isDefault)?.id,
    };
  }, [offered, models, readings, looks, makers, own, chosen, before, used, say]);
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
