/* 模型、力度、速度、账号之间的搭配。只算，不决定。 */
import type { AccountOption, EffortOption, ModelFacts, ModelOption, RunChoice, RunReport } from "../types.ts";

/** 在这个账号上它是什么样。没有指定账号时，是各账号都算数的那一份。 */
export function modelOn(model: ModelOption, account: string | null | undefined): ModelOption {
  const own = account == null ? undefined : model.byAccount?.[account];
  if (!own) return model;
  const { description = model.description, context, maxContext, accepts, features, efforts, defaultEffort } = own;
  return { ...model, description, context, maxContext, accepts, features, efforts, defaultEffort, byAccount: undefined };
}

/** 各账号对这一项说得不一样。没有报告的不算不同。 */
export const varies = (model: ModelOption | undefined, fact: keyof ModelFacts) =>
  Object.values(model?.byAccount ?? {}).some(own => own[fact] !== undefined && JSON.stringify(own[fact]) !== JSON.stringify(model![fact]));

/** 能调的几档，照模型自己的次序。undefined 是没有报告，空的是不能调。 */
export const effortsOf = (model: ModelOption | undefined, efforts: readonly EffortOption[]): readonly EffortOption[] | undefined =>
  model?.efforts?.map(id => efforts.find(effort => effort.id === id) ?? { id, name: id });

/** 能用来跑它的账号。模型自己写明了哪些，就只看它写的。 */
export const accountsOf = (model: Pick<ModelOption, "maker" | "accounts">, accounts: readonly AccountOption[]) =>
  accounts.filter(({ id, maker }) => model.accounts ? model.accounts.includes(id) : !maker || !model.maker || maker === model.maker);

export interface SettledEffort {
  /** 亮着的那一档。不写是“默认”。 */
  shown: string | undefined;
  /** 交出去的那一档。不写是什么也不说。 */
  given: string | undefined;
  /** 回不回得到“默认”。 */
  resets: boolean;
}

/**
 * 定下来是哪一档。显示的和交出去的只在这里算，不会各说各的。
 * 要的那一档它没有，往下找最近的，下面没有再往上；轻重照 efforts 的先后，排不进次序的比不出来，算没有要过。没有报告有哪几档的照原样。
 * standing 是没有要过时要替人说出来的那一档：在做的对话没人说就照上一次的接着做，不会自己回到默认。它就是这个模型的默认时，仍写“默认”。
 */
export function settleEffort(model: ModelOption | undefined, asked: string | undefined, efforts: readonly EffortOption[], standing?: string): SettledEffort {
  const allowed = effortsOf(model, efforts), has = ({ id }: EffortOption) => !!allowed?.some(item => item.id === id), resets = standing === undefined || standing === model?.defaultEffort;
  const fit = (wanted: string | undefined) => {
    if (wanted === undefined || !allowed || has({ id: wanted, name: "" })) return wanted;
    // 说不出深浅的不拿来比：程序列出的“default”，厂家自己起的名字。模型自己报的先后不算，它可能从重到轻。
    const ranked = efforts.filter(({ id, unranked }) => id !== "default" && !unranked), at = ranked.findIndex(({ id }) => id === wanted);
    return at < 0 ? undefined : (ranked.slice(0, at).findLast(has) ?? ranked.find(has))?.id;
  };
  // 照上一次的那一档也排不进次序时，用最低的：写着哪一档，交出去就是哪一档。
  const kept = fit(asked), given = kept ?? (standing === undefined ? undefined : fit(standing) ?? (efforts.find(has) ?? allowed?.[0])?.id);
  return { shown: kept ?? (resets ? undefined : given), given, resets };
}

/**
 * 换了模型以后理顺：力度照 settleEffort，答的是交出去的那一档；账号对不上时回到自动，给了 accounts，别家的账号也算对不上。
 * efforts 要按从轻到重排。明确不能调时去掉力度这一项。
 */
export function fitRun(choice: RunChoice, models: readonly ModelOption[], efforts: readonly EffortOption[], accounts: readonly AccountOption[] = [], standing?: (model: ModelOption) => string | undefined): RunChoice {
  const model = models.find(item => item.id === choice.model);
  if (!model) return choice;
  const { effort, account, ...rest } = choice;
  const owner = accounts.find(item => item.id === account)?.maker, fits = model.accounts ? model.accounts.includes(account ?? "") : !owner || !model.maker || owner === model.maker;
  const kept = account != null && !fits ? null : account;
  const on = modelOn(model, kept), { given } = settleEffort(on, effort, efforts, standing?.(on));
  return { ...rest, ...(given === undefined ? {} : { effort: given }), ...(kept === undefined ? {} : { account: kept }) };
}

export type RunField = "model" | "effort" | "account" | "tier";
export interface RunDifference { field: RunField; wanted?: string; ran?: string; differs: boolean }

/** 想要的与实际的逐项对照。没有报告的不算不同，也不算相同。 */
export function compareRun(wanted: RunChoice, ran: RunReport): RunDifference[] {
  const row = (field: RunField, asked: string | null | undefined, got: string | undefined): RunDifference => ({
    field, ...(asked == null ? {} : { wanted: asked }), ...(got === undefined ? {} : { ran: got }), differs: asked != null && got !== undefined && asked !== got,
  });
  return [row("model", wanted.model, ran.model), row("effort", wanted.effort, ran.effort), row("account", wanted.account, ran.account), row("tier", wanted.tier, ran.tier)];
}
