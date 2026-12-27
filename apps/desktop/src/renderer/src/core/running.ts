// What an agent runs on: which model, how hard it thinks, what it may do, and how full the model is.
import { useMemo } from "react";
import type { Filling, Item } from "@daoris/refs/orca";
import type { ContextUsage } from "@daoris/ui/context";
import type { EffortOption, ModelMaker, ModelOption, TierOption } from "@daoris/ui/prompt";
import { KNOWN_EFFORT_LEVELS, modelName, orderEffortLevels } from "@daoris/refs/orca-tools";
import { makerName, readyMakers } from "./people.ts";
import { readModels, useStore, type Choice, type Maker, type Model, type Run, type State } from "./store.ts";
import type { Say } from "./words.ts";

/** What is known of it. What is missing nobody has said yet. */
export interface Runs {
  maker: string; model?: string | undefined; effort?: string | undefined; permissions?: string | undefined; pace?: string | undefined; plans?: boolean | undefined;
  /** Its agent can be had to plan first. */
  canPlan?: boolean | undefined;
  /** How hard the agent at work there thinks until it is told otherwise, also while another maker's is chosen. */
  standing?: string | undefined;
}

/** As the person chose it for the next words, or as it is there now, or as its maker does by itself. What it may do is as they said it there, or for
 *  everybody. `run` is what the agent at work `at` it runs on, which says nothing of another maker's. */
export function runsOf(at: Partial<Choice> | undefined, choice?: Choice, everybody?: string, run?: Run): Runs {
  const maker = choice?.maker ?? at?.maker ?? "claude", is = at?.maker === maker ? at : undefined, now = is && run?.current;
  return { maker, model: choice?.model ?? is?.model ?? now?.fallbackModel ?? now?.model, effort: choice?.effort ?? is?.effort ?? now?.effort, permissions: choice?.permissions ?? at?.permissions ?? everybody, pace: choice?.pace ?? (now ? paceOf(now) : undefined), plans: choice?.plans ?? now?.interactionMode === "plan", canPlan: now?.interactionMode !== undefined, standing: run?.current.effort ?? at?.effort };
}

/** What there is to let a maker's agent do. One that never asks does everything. */
export const modesOf = (maker: Maker | undefined): readonly string[] => maker?.permissions.length ? maker.permissions : ["full-access"];
/** What it does then: one that has no such mode asks. */
export const mayOf = (maker: Maker | undefined, permissions: string | undefined) => { const modes = maker ? modesOf(maker) : [permissions ?? "ask"]; return modes.find(id => id === permissions) ?? modes[0]!; };

/** Models are told apart across makers. */
export const modelKey = (maker: string, model: string) => `${maker}/${model}`;
export const fromKey = (key: string) => { const at = key.indexOf("/"); return { maker: key.slice(0, at), model: key.slice(at + 1) }; };

/** A maker's models to choose from, with the one that is chosen, also where its maker does not list it. */
export function choicesOf(agent: string, models: readonly Model[] = [], chosen: string | undefined, say: Say): readonly (Partial<Model> & Pick<Model, "id" | "label">)[] {
  return chosen === undefined || models.some(({ id }) => id === chosen) ? models : [...models, { id: chosen, label: modelName(agent, chosen), description: models.length ? say.run.unlisted : undefined }];
}
/** How it went when a maker's models were last read, and how to have that done again. What was read before is there meanwhile. */
export function readingOf(agent: string, { models, readings }: Pick<State, "models" | "readings">, say: Say) {
  const how = readings?.[agent] ?? (models[agent] ? undefined : "reading"), has = !!models[agent]?.length, reading = how === "reading", why = how && (say.run.unread[how] ?? say.run.unread.unread);
  return { reading, note: reading ? has ? undefined : say.run.reading : why && (has ? say.run.before(why) : why), onRetry: () => readModels(agent, true, true) };
}

/** The paces there are: as usual, sooner, and those that a maker has names of its own for. */
const USUAL = "usual", FAST = "fast";
const pacesOf = ({ fast, paces }: Partial<Pick<Model, "fast" | "paces">>) => paces?.length ? [USUAL, ...paces.map(({ id }) => `own/${id}`)] : fast ? [USUAL, FAST] : [];
/** Which one an agent goes at, and what Orca has to be told for that. */
export const paceOf = ({ fastMode, serviceTier }: Run["current"]) => serviceTier && serviceTier !== "default" ? `own/${serviceTier}` : fastMode ? FAST : USUAL;
export const paceAs = (pace: string | undefined, now: string = USUAL): { fastMode?: string; serviceTier?: string } =>
  pace === undefined || pace === now ? {} : pace === FAST ? { fastMode: "true" } : pace !== USUAL ? { serviceTier: pace.replace(/^own\//, "") } : now === FAST ? { fastMode: "false" } : { serviceTier: "default" };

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

/** Every model there is to choose from, of the makers whose agents can be put to work, the one already at work and those the person has a companion with. What is
 *  chosen is among them, and so is what the turn at hand runs on `still`. */
export function useModels(run: Runs | undefined, say: Say, still?: Runs) {
  const makers = useStore(state => state.makers), accounts = useStore(state => state.accounts), models = useStore(state => state.models), readings = useStore(state => state.readings), looks = useStore(state => state.looks), installed = useStore(state => state.installed), companions = useStore(state => state.companions), key = [run?.maker, still?.maker, ...companions.map(({ maker }) => maker)].join();
  const { maker: own, model: chosen } = run ?? {}, { maker: before, model: used } = still ?? {};
  const offered = useMemo(() => [...new Set([...key.split(",").filter(Boolean), ...readyMakers({ makers, accounts, installed }).map(({ agent }) => agent)])], [key, makers, accounts, installed]);
  return useMemo(() => {
    // One that no model has now can still be asked for, and is lower or higher than those there are.
    const efforts = new Map<string, EffortOption>(KNOWN_EFFORT_LEVELS.map(id => [id, { id, name: say.run.efforts[id] ?? id }]));
    const choices = (agent: string) => [...new Map([agent === own ? chosen : undefined, agent === before ? used : undefined].flatMap(model => choicesOf(agent, models[agent], model, say)).map(model => [model.id, model])).values()];
    for (const agent of offered) for (const model of models[agent] ?? []) for (const { id, label, description } of model.efforts ?? []) efforts.set(id, { id, name: say.run.efforts[id] ?? label, description, unranked: !KNOWN_EFFORT_LEVELS.includes(id.toLowerCase()) });
    const paces = new Map<string, TierOption>([[USUAL, { id: USUAL, name: say.run.paces.usual }], [FAST, { id: FAST, name: say.run.paces.fast, description: say.run.paces.fastNote, icon: "bolt" }]]);
    for (const agent of offered) for (const model of models[agent] ?? []) for (const { id, label, description } of model.paces ?? []) paces.set(`own/${id}`, { id: `own/${id}`, name: /^fast$|^priority$/i.test(id) ? say.run.paces.fast : label, description: /^fast$|^priority$/i.test(id) ? say.run.paces.fastNote : description, icon: "bolt" });
    return {
      offered, efforts: ordered([...efforts.values()]), paces: [...paces.values()],
      models: offered.flatMap(agent => choices(agent).map(({ id, label, description, efforts, defaultEffort, ...one }): ModelOption => ({ tiers: pacesOf(one), id: modelKey(agent, id), code: id, name: label, maker: makerName(makers, agent), description, efforts: efforts && ordered(efforts).map(({ id }) => id), defaultEffort, reading: looks?.[modelKey(agent, id)] }))),
      makers: offered.map((agent): ModelMaker => ({ name: makerName(makers, agent), ...readingOf(agent, { models, readings }, say) })),
      /** What a maker takes where nobody names one. */
      usual: (agent: string) => models[agent]?.find(({ isDefault }) => isDefault)?.id,
    };
  }, [offered, models, readings, looks, makers, own, chosen, before, used, say]);
}

/** As the newest turn that was told of it says, or as it was when the conversation was opened. */
export function fillingOf(rows: readonly Item[] | undefined, run: Run | undefined, say: Say): ContextUsage | undefined {
  const told = rows?.flatMap(({ body, agentId }) => body.kind === "turn" && !agentId && body.contextUsage ? body.contextUsage : []) ?? [];
  const used = told.findLast(({ used }) => used)?.used ?? run?.contextUsage?.current.used, window = told.findLast(({ window }) => window)?.window ?? run?.contextUsage?.current.window;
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
