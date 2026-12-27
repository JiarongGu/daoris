/*
  模型目录。几个还是几百个都是这一张：上面搜，左边按厂商看，中间是名单，右边是眼下这一个能调的。
  点一行和上下键是同一件事，都是“看中它”；回车、双击或下面的按钮才算定下来。返回、取消都不改原来的选择。
  窄的时候厂商横着排，能调的另起一页，那一页有返回。
*/
import { Badge } from "../../foundation/Status.tsx";
import { Empty } from "../../foundation/Empty.tsx";
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { SearchField } from "../../forms/inputs/Text.tsx";
import { Avatar } from "../../foundation/Avatar.tsx";
import { Button, IconButton, TextButton } from "../../foundation/Button.tsx";
import { isTyping } from "../../foundation/focus.ts";
import { useLatest, usePointed, useRoving, type PointedRow } from "../../foundation/hooks.ts";
import { Icon, renderIcon } from "../../foundation/Icon.tsx";
import { Shortcut } from "../../foundation/Shortcut.tsx";
import { Spinner } from "../../foundation/Spinner.tsx";
import { isComposing } from "../../foundation/utils.ts";
import { Dialog, DialogClose } from "../../navigation/overlay/Dialog.tsx";
import { Marked } from "../core/Options.tsx";
import type { AccountOption, EffortOption, Handled, ModelMaker, ModelOption, RunChoice, TierOption } from "../types.ts";
import { usePromptWords } from "../words.tsx";
import { AccountOptions, accountSummary } from "./AccountPicker.tsx";
import { arrange, levelIn, makersOf, type CatalogueRow, type CatalogueSection } from "./catalogue.ts";
import { EffortControl, effortName } from "./EffortPicker.tsx";
import { accountsOf, effortsOf, fitRun, modelOn, settleEffort, varies } from "./run.ts";
import "../styles/back.css";
import "../styles/pickers.css";
import { Segments } from "../../foundation/Segments.tsx";
import "../styles/catalogue.css";

/** 下沿的一句。`warning` 是选了可能不成。 */
export interface CatalogueNote { text: ReactNode; tone?: "warning" | undefined }

export interface ModelCatalogueProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  models: readonly ModelOption[];
  /** 厂商的次序、标志，以及各家的单子读得怎样。不写就从模型里认。 */
  makers?: readonly ModelMaker[] | undefined;
  /** 最近用过的几个，近的在前。名单长的时候放在最上面。 */
  recent?: readonly string[] | undefined;
  /** 正在用的。名单里标着“正在用”的是它。 */
  value: RunChoice;
  /** 已经选定、还没换上的。给了就从它打开，这时再选回正在用的，也会叫 `onChange`。 */
  wanted?: RunChoice | undefined;
  /** 定下来才叫一次。换模型时力度与账号已经按新模型理顺。 */
  onChange: (choice: RunChoice) => void;
  /** 给了就能照着写名单里没有的名字。归哪一家由 `ModelMaker.named` 决定。choice 里是一起定下的强度和账号。 */
  onName?: ((name: string, maker: string | undefined, choice: RunChoice) => void) | undefined;
  /** 停在一个没有报告有哪几档的模型上。应用能去问的，问的时候给它 `reading`，问到了补上 `efforts`。 */
  onLook?: ((model: string) => void) | undefined;
  /**
   * 没有要过哪一档时，要替人说出来的是哪一档：已经在做的对话没人说就照上一次的接着做，不会自己回到默认。
   * 答的就是这个模型的默认，仍写“默认”；是别的一档，就从它开始，也不列“默认”；不答就什么都不说。`onChange` 里的总是要交出去的那一档。
   */
  standing?: ((model: ModelOption) => string | undefined) | undefined;
  /** 各档的名字和说明，从轻到重。给了才能调，空的也算：各档照模型报告的名字显示。 */
  efforts?: readonly EffortOption[] | undefined;
  tiers?: readonly TierOption[] | undefined;
  accounts?: readonly AccountOption[] | undefined;
  onSignIn?: ((account: string) => Handled) | undefined;
  onRefreshAccount?: ((account: string) => Handled) | undefined;
  onManageAccounts?: (() => void) | undefined;
  /** 能调的那一栏最下面再放点什么，例如预算。 */
  end?: ReactNode;
  /** 对话框的名字。不写是“选择模型”；几位都在时写明是谁的。 */
  title?: string | undefined;
  /** 下沿的一句：什么时候换上，或者还在读账号。给函数就按看中的这一个来说，例如换成它会怎样。 */
  note?: ReactNode | ((choice: RunChoice) => CatalogueNote | undefined);
  /** 打开时搜索框里已经有的字。 */
  start?: string | undefined;
  /** 关上以后焦点去哪。空着就回到打开它的地方。 */
  returnFocus?: RefObject<HTMLElement | null> | undefined;
}

export function ModelCatalogue(props: ModelCatalogueProps) {
  // 每次打开都从现在的选择重新开始；收起时留着，等它退完场。
  const [round, setRound] = useState(0), [was, setWas] = useState(props.open);
  if (was !== props.open) {
    setWas(props.open);
    if (props.open) setRound(round + 1);
  }
  return <Catalogue key={round} {...props} />;
}

const none: readonly never[] = [];
const rich = ({ description, context, maxContext, accepts, features, cost }: ModelOption) => !!(description || context || maxContext || accepts || features?.length || cost);
/** 厂家自己的写法。 */
const codeOf = ({ code, id }: ModelOption) => code ?? id;
const same = (a: RunChoice, b: RunChoice) => a.model === b.model && a.effort === b.effort && (a.account ?? null) === (b.account ?? null) && a.tier === b.tier;

const Mark = ({ maker, makers, size }: { maker: string; makers: readonly ModelMaker[]; size: "xs" | "sm" }) => {
  const icon = makers.find(({ name }) => name === maker)?.icon;
  return <span className="du-prompt-model-mark">{icon ? renderIcon(icon, size) : <Avatar name={maker} size={size} shape="square" decorative />}</span>;
};

function Catalogue({
  open, onOpenChange, models, makers: given, recent, value, wanted, onChange, onName, onLook, standing, efforts: levels, tiers: paces = none, accounts = none, onSignIn, onRefreshAccount, onManageAccounts, end, title, note, start = "", returnFocus,
}: ModelCatalogueProps) {
  const words = usePromptWords(), id = useId(), chosen = wanted ?? value;
  const search = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null), side = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(start), [maker, setMaker] = useState<string>();
  // 单子可能打开以后才读到，所以现在的选择每次都从单子里认。
  const now = models.find(item => item.id === chosen.model), [last, setPicked] = useState<CatalogueRow>(), picked = last ?? (now && { key: "", model: now });
  // 要的力度和账号一直记着：看过一个调不了的模型，再看别的，还是原来要的那一档。各家记各家的，看别家时从那一家的默认开始。
  const [wished, setWishes] = useState<Readonly<Record<string, Pick<RunChoice, "effort" | "account">>>>({}), wishes = { [now?.maker ?? ""]: chosen, ...wished };
  const [pace, setPace] = useState(chosen.tier), [stepped, setStepped] = useState(false);
  const [page, setPage] = useState<"models" | "setup" | "accounts">("models");

  const typed = query.trim(), makers = useMemo(() => makersOf(models, given), [models, given]), efforts = levels ?? none;
  // 正看着的那一家可能不在了，例如登录失效：回到全部。
  if (maker !== undefined && !makers.some(({ name }) => name === maker)) setMaker(undefined);
  // 名字后面跟着一档强度时，按名字找，强度照写的；自己动手调过，就听手的。
  const [byHand, setByHand] = useState<string>(), spelt = useMemo(() => levels && levelIn(models, levels, typed), [models, levels, typed]), written = byHand === typed ? undefined : spelt?.level;
  const { sections, counts, total } = useMemo(() => arrange({ models, makers, recent, query: spelt?.query ?? typed, maker, own: !!onName }), [models, makers, recent, spelt?.query ?? typed, maker, !!onName]);
  const rows = useMemo(() => sections.flatMap(section => section.rows), [sections]);
  const twice = useMemo(() => {
    const seen = new Set<string>(), again = new Set<string>();
    for (const { maker, name } of models) { const key = `${maker}\u0000${name}`; if (seen.has(key)) again.add(key); seen.add(key); }
    return again;
  }, [models]);

  // 搜索时最前面的一个就是眼下这个，直到自己挪开。没在搜，看中的一直是它，哪怕正翻着别家，所以起点每次照它找。
  const held = picked?.model && models.find(({ id }) => id === picked.model!.id), before = [rows.findIndex(({ key }) => key === picked?.key), rows.findIndex(({ model }) => held && model?.id === held.id)].find(at => at >= 0) ?? -1;
  const { lit, row: drawn, field, keys: walk, point, take } = usePointed(rows, {
    id, keyOf: ({ key }) => key, start: typed ? 0 : before, reset: typed || last, still: true, onMove: row => see(row),
    // 点一行只是看中它，回车、双击和下面的按钮才算定下来。
    onPick: () => undefined,
  });
  // 名单随时会更新：自己指过的那一行没了，就谁也不是眼下这个，等人重新指，回车不会定下别的。
  const current = lit ?? (typed ? undefined : picked?.own ? picked : held && { key: picked!.key, model: held });
  const model = current?.model, name = model?.name ?? current?.own?.name;
  const owner = (row: CatalogueRow | undefined) => row?.model?.maker ?? row?.own?.maker ?? "", wishOf = (row: CatalogueRow | undefined): Pick<RunChoice, "effort" | "account"> => ({ ...wishes[owner(row)], ...written !== undefined && { effort: written } }), wish = wishOf(current);
  /** 按这一行理顺以后的选择，力度是要交出去的那一档。照着写的名字没有报告过什么，要的原样带上。 */
  const fitted = (row: CatalogueRow): RunChoice => {
    const { account, effort } = wishOf(row), asked = { model: row.model?.id ?? row.own!.name, ...(effort === undefined ? {} : { effort }), ...(account === undefined ? {} : { account }), ...(pace === undefined ? {} : { tier: pace }) };
    return row.model ? fitRun(asked, models, efforts, accounts, standing) : asked;
  };
  /** 亮着的是哪一档，和 fitted 交出去的出自同一处。 */
  const levelAt = (row: CatalogueRow, account: string | null | undefined) => { const on = row.model && modelOn(row.model, account), stands = on && standing?.(on); return { stands, ...settleEffort(on, wishOf(row).effort, efforts, stands) }; };
  const draft = current && fitted(current), seen = model && modelOn(model, draft?.account), steps = effortsOf(seen, efforts), level = current && levelAt(current, draft?.account), asked = wish.effort ?? (level?.resets ? undefined : level?.stands);
  const refusal = (row: CatalogueRow | undefined) => !row ? words.model.choose : row.model && row.model.id !== value.model ? row.model.unavailable : undefined;

  const see = (row: CatalogueRow) => {
    setPicked(row);
    // 看中了它，写的那一档就算数，清掉搜索框也还在。
    if (written !== undefined) setWishes({ ...wished, [owner(row)]: wishOf(row) });
  };
  /** 替眼下这个调了什么，就是看中了它，和点它一样：名单再怎么变，要的都是它。 */
  const hold = () => { if (!take() && current) see(current); };
  const hope = (change: Pick<RunChoice, "effort" | "account">) => { hold(); setWishes({ ...wished, [owner(current)]: { ...wish, ...change } }); if ("effort" in change) setByHand(typed); };
  const turnTo = (to: "setup" | "accounts") => { hold(); setPage(to); };
  /** 换着看哪一家。眼下这个还在里面就还是它。 */
  const look = (to: string | undefined) => { setMaker(to); if (to !== undefined && owner(lit) !== to) point(-1); };
  // 停下来才问，方向键一路走过去的不算。
  const ask = useLatest(onLook), unsaid = open && model && !model.efforts ? model : undefined;
  useEffect(() => {
    const timer = unsaid && setTimeout(() => ask(unsaid.id), 300);
    return () => clearTimeout(timer);
  }, [unsaid, ask]);
  const settle = useLatest((row: CatalogueRow | undefined) => {
    if (!row || refusal(row)) return;
    const next = fitted(row);
    if (row.own) onName?.(row.own.name, row.own.maker, next);
    // 看着没有变的不算选过：默认还是默认，不因为要替人说出来就当成换了。
    else if (!same({ ...next, effort: levelAt(row, next.account).shown }, chosen)) onChange(next);
    onOpenChange(false);
  });

  /** 写了别的字，名单从头看。 */
  const write = (text: string) => { if (list.current && text.trim() !== typed) list.current.scrollTop = 0; setQuery(text); };

  // 能调的那一页说的是眼下这一个，它没了就回到名单。
  if (page !== "models" && !current) setPage("models");
  // 换页后焦点跟过去：往里走落在返回上，回来落在刚才离开的地方。
  const left = useRef(page);
  useLayoutEffect(() => {
    const from = left.current, find = (mark: string) => side.current?.querySelector<HTMLElement>(`[data-${mark}]`);
    left.current = page;
    if (from === page) return;
    (page === "accounts" || page === "setup" && from === "models" ? find("back") : from === "accounts" ? find("accounts") : search.current)?.focus({ preventScroll: true });
  }, [page]);
  /** 窄的时候名单和能调的各占一页。 */
  const paged = () => !list.current?.getClientRects().length;
  const leave = () => setPage(page === "accounts" && paged() ? "setup" : "models");

  const keys = (event: KeyboardEvent) => {
    if (isComposing(event) || event.altKey || event.shiftKey) return;
    const main = event.ctrlKey || event.metaKey;
    // 没在搜时，眼下这个可能不在正翻着的这一家里，所以回车要的不只是亮着的那一行。
    if (event.key === "Enter" && !main) {
      event.preventDefault();
      if (!event.repeat) settle(current);
    } else if (main && rows.length && (event.key === "Home" || event.key === "End")) {
      // Home、End 归搜索框里的光标，按住 Ctrl 才是名单的头尾。
      event.preventDefault();
      point(event.key === "Home" ? 0 : rows.length - 1);
    } else walk(event);
  };
  // 对话框画在别处，按键却会顺着组件传给它外面的输入栏和表单，所以到这里为止。
  const outer = (event: KeyboardEvent) => {
    // 按住 Ctrl 的上下键调强度，在搜索框里也行：向上更深入，最下面是默认。
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && (event.key === "ArrowUp" || event.key === "ArrowDown") && page !== "accounts" && steps?.length && !isComposing(event)) {
      event.preventDefault();
      const ladder = [...level!.resets ? [undefined] : [], ...steps.map(({ id }) => id)], to = ladder.indexOf(level!.shown) + (event.key === "ArrowUp" ? 1 : -1);
      if (to >= 0 && to < ladder.length) { hope({ effort: ladder[to] }); setStepped(true); }
    }
    if (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey && !isTyping(event.target) && !paged()) search.current?.focus();
    event.stopPropagation();
  };

  const roving = useRoving({ selector: "[role=radio]", orientation: "both", onMove: node => look(node.dataset.maker) });
  /** 正看着的几家里，单子还在读，或者没读到、没读到新的。 */
  const seenMakers = makers.filter(one => maker === undefined || one.name === maker), silent = seenMakers.filter(one => one.note), readable = seenMakers.filter(one => one.onRetry), reading = readable.length > 0 && readable.every(one => one.reading);
  const several = makers.length > 1, two = models.some(({ description, accepts, cost }) => description || accepts?.length || cost);
  // 单子上能选的是哪一个，就给它有的那几档。
  const able = models.find(({ id }) => id === draft?.model)?.tiers, tiers = able ? paces.filter(({ id }) => able.includes(id)) : paces;
  const adjustable = !!levels || tiers.length > 0 || accounts.length > 0 || !!end, beside = adjustable || models.some(rich);
  const effort = level?.shown === undefined ? undefined : effortName(words, efforts, level.shown), tier = tiers.find(item => item.id === (draft?.tier ?? tiers[0]?.id)), account = accounts.find(item => item.id === draft?.account);
  const count = maker === undefined ? total : counts.get(maker) ?? 0;
  const canName = !!onName && (makers.length ? makers.some(one => one.named && (maker === undefined || one.name === maker)) : true);
  // 高矮由整份名单定，边搜边变的只有里面的行。
  const tall = Math.min(540, Math.max(beside ? 380 : several ? 220 : 120, models.length * (two ? 48 : 36) + (several ? makers.length * 32 : 0) + 16));
  const told = typeof note === "function" ? draft && note(draft) : note ? { text: note } : undefined;
  const stop = refusal(current), rank = (id: string | undefined) => efforts.findIndex(item => item.id === id), theirs = current ? accountsOf({ maker: owner(current) || undefined, accounts: model?.accounts }, accounts) : none;
  // 要的那一档这里没有时，说清楚换成了什么。比它有的都深，才是到了顶。
  const moved = !levels || asked === undefined || asked === level?.shown ? undefined : steps?.length === 0 ? words.effort.fixed
    : level?.shown !== undefined && steps?.every(({ id, unranked }) => !unranked && rank(id) < rank(asked)) ? words.effort.lowered(effort!) : words.effort.swapped(effortName(words, efforts, asked), effortName(words, efforts, level?.shown));

  const heading = (section: CatalogueSection) => {
    if (section.kind === "recent") return words.model.recent;
    if (section.kind === "own") return words.model.own;
    if (section.kind === "found") return words.model.found(section.rows.length) + (written === undefined ? "" : ` · ${words.effort.current(effortName(words, efforts, written))}`);
    if (section.kind === "minor") return several && section.maker ? `${section.maker} · ${words.model.more}` : words.model.more;
    return several ? section.maker : undefined;
  };
  const tab = (key: string | undefined, label: string, count: number, mark?: ReactNode, busy?: boolean) => (
    <button key={key ?? ""} type="button" role="radio" aria-checked={maker === key} aria-busy={busy || undefined} tabIndex={maker === key ? 0 : -1} data-maker={key} data-empty={count === 0 || undefined}
      className="du-prompt-model-maker" onMouseDown={event => event.preventDefault()} onClick={() => look(key)}>
      {mark}<span>{label}</span><small>{busy ? <Spinner size="xs" /> : count || "–"}</small>
    </button>
  );

  let place = 0;
  const names = (
    <div className="du-prompt-model-names">
      {silent.length > 0 && <div className="du-prompt-model-silence">{silent.map(({ name, note, reading, onRetry }) => <Empty key={name} layout="line" role="status" busy={reading} icon="warning" title={<><b>{name}</b> {note}</>}
        actions={!reading && onRetry && <Button size="xs" onClick={() => { onRetry(); search.current?.focus(); }}>{words.retry}</Button>} />)}</div>}
      <div key={maker} ref={list} id={id} role="listbox" aria-label={words.model.title} className="du-prompt-model-list" data-two={two || undefined}>
        {sections.map((section, i) => {
          const title = heading(section), mixed = several && (section.kind === "recent" || section.kind === "found" && maker === undefined || section.kind === "own");
          return (
            <div key={section.key} role="group" aria-labelledby={title ? `${id}-s${i}` : undefined}>
              {title && <div id={`${id}-s${i}`} className="du-prompt-model-head">{section.kind === "maker" && section.maker && <Mark maker={section.maker} makers={makers} size="xs" />}{title}{section.kind === "maker" && <small>{section.rows.length}</small>}</div>}
              {section.rows.map(row => <ModelRow key={row.key} row={row} own={drawn(place++)} inUse={!!row.model && row.model.id === value.model} mixed={mixed} two={two} makers={makers}
                twin={!!row.model && twice.has(`${row.model.maker}\u0000${row.model.name}`)} onSettle={settle} />)}
            </div>
          );
        })}
        {rows.length === 0 && (typed || !silent.length || canName) && <div className="du-prompt-model-none">
          {(typed || !silent.length) && <p>{typed ? words.model.nowhere(typed) : maker === undefined ? words.model.none : words.model.unlisted}</p>}
          {!typed && canName && <p>{words.model.nameIt}</p>}
        </div>}
      </div>
      {typed && maker !== undefined && total > count && <TextButton className="du-prompt-model-wider" onMouseDown={event => event.preventDefault()} onClick={() => look(undefined)}>{words.model.elsewhere(total)}</TextButton>}
    </div>
  );

  const about = !current ? <p className="du-prompt-model-blank">{words.model.choose}</p> : <>
    <button type="button" data-back="" className="du-prompt-back du-prompt-panel-back du-prompt-model-back" onClick={leave}><Icon name="chevronLeft" size="md" /><span>{words.model.title}</span></button>
    <div className="du-prompt-model-about">
      <h3>{(model?.maker ?? current.own?.maker) && <Mark maker={(model?.maker ?? current.own!.maker)!} makers={makers} size="sm" />}<span>{name}</span></h3>
      {model ? codeOf(model) !== model.name && <code title={words.model.id}>{codeOf(model)}</code> : <p>{words.model.ownDetail}</p>}
      {model?.unavailable && <p data-tone="warning">{model.unavailable}</p>}
      {seen?.description && <p>{seen.description}</p>}
      {seen && (seen.context || seen.maxContext || seen.accepts || seen.features?.length ? <ul>
        {seen.context ? <li>{varies(seen, "context") ? words.model.contextFrom(seen.context) : words.model.context(seen.context)}</li> : <li data-unknown="">{words.model.contextUnknown}</li>}
        {seen.maxContext && seen.maxContext !== seen.context ? <li>{words.model.ceiling(seen.maxContext)}</li> : null}
        {seen.accepts?.length === 0 && <li>{words.model.textOnly}</li>}{seen.accepts?.map(kind => <li key={kind}>{words.model.accepts[kind]}</li>)}{seen.features?.map(name => <li key={name}>{name}</li>)}
      </ul> : <p className="du-prompt-model-silent">{words.model.silent}</p>)}
      {(["context", "maxContext", "accepts", "features"] as const).some(fact => varies(seen, fact)) && <p className="du-prompt-model-silent">{words.model.perAccount}</p>}
      {model?.cost && <p>{model.cost}</p>}
    </div>
    {draft && levels && <div className="du-prompt-panel-section" onKeyDown={event => { if (event.key === "Enter" && isTyping(event.target)) keys(event); }}>
      <h3 className="du-prompt-panel-title">{words.effort.title}{!!steps?.length && <span className="du-prompt-model-keys"><Shortcut plain keys="mod+up" /><Shortcut plain keys="down" /></span>}</h3>
      <EffortControl efforts={efforts} value={steps || !("effort" in wish) ? level!.shown : wish.effort} model={seen} busy={model?.reading} standing={level!.stands} onChange={effort => { hope({ effort }); setStepped(false); }} />
    </div>}
    {draft && tiers.length > 0 && <div className="du-prompt-panel-section">
      <h3 className="du-prompt-panel-title">{words.tier.title}</h3>
      <Segments block label={words.tier.title} value={tier?.id} options={tiers.map(item => ({ value: item.id, label: item.name, icon: item.icon, disabledReason: item.unavailable, hint: item.description }))} onChange={tier => { hold(); setPace(tier); }} />
      {tier?.description && <p className="du-prompt-panel-note">{tier.description}</p>}
    </div>}
    {draft && theirs.length > 0 && <button type="button" data-accounts="" className="du-prompt-panel-row" onClick={() => turnTo("accounts")}>
      <Icon name="person" size="md" /><span>{words.account.title}</span><small data-tone={account && account.state !== "ready" ? "warning" : undefined}>{account ? accountSummary(account, words) : words.account.auto}</small><Icon name="chevronRight" size="sm" />
    </button>}
    {end && <div className="du-prompt-panel-section">{end}</div>}
  </>;

  return (
    <div className="du-prompt-catalogue-host" onKeyDown={outer}>
      <Dialog open={open} onOpenChange={(next, why) => { if (why === "escape" && (page === "accounts" || page === "setup" && paged())) leave(); else onOpenChange(next); }} title={title ?? words.model.choose} width={beside ? "xl" : several ? "lg" : "md"} flush className="du-prompt-catalogue" initialFocus={search} {...returnFocus && { returnFocus }}
        footerStart={<div className="du-prompt-model-said">
          <span>{name ? <><b>{name}</b>{[several && (model?.maker ?? current?.own?.maker), effort, tier !== tiers[0] && tier?.name, account?.name].filter(Boolean).map(word => ` · ${word}`)}</> : (models.length || !silent.length) && words.model.count(models.length)}</span>
          {current && (stop ?? moved ?? model?.caution) && <small role="status" data-tone={stop ? "warning" : undefined}>{stop ?? moved ?? model?.caution}</small>}
          {!stop && told && <small role="status" data-tone={told.tone}>{told.text}</small>}
        </div>}
        footer={<>
          {beside && current && page === "models" && <Button className="du-prompt-model-adjust" icon="sliders" onClick={() => turnTo("setup")}>{words.model.settings}</Button>}
          <DialogClose><Button>{words.cancel}</Button></DialogClose>
          <Button variant="solid" tone="accent" disabledReason={stop} aria-label={name ? words.model.useOne(name) : undefined} onClick={() => settle(current)}>{words.model.use}</Button>
        </>}>
        <div className="du-prompt-model-page" data-page={page} data-beside={beside || undefined}>
          <div className="du-prompt-model-search">
            <SearchField ref={search} value={query} onChange={write} label={words.model.search} {...field} aria-autocomplete="list" spellCheck={false} autoComplete="off" onKeyDown={keys} />
            {readable.length > 0 && <IconButton icon="refresh" label={reading ? words.model.reading : words.model.again} busy={reading} onMouseDown={event => event.preventDefault()} onClick={() => { for (const one of readable) if (!one.reading) one.onRetry!(); }} />}
            <span role="status" className="du-foundation-hidden">{typed ? words.model.found(count) : ""}</span>
            <span role="status" className="du-foundation-hidden">{stepped ? words.effort.current(effortName(words, efforts, level?.shown)) : ""}</span>
          </div>
          <div className="du-prompt-model-columns" style={{ flexBasis: tall }}>
            {several && <div role="radiogroup" aria-label={words.model.makers} className="du-prompt-model-makers" onKeyDown={roving}>
              {tab(undefined, words.model.all, total)}
              {makers.map(one => tab(one.name, one.name, counts.get(one.name) ?? 0, <Mark maker={one.name} makers={makers} size="xs" />, one.reading))}
            </div>}
            {names}
            {beside && <div ref={side} className="du-prompt-model-side">
              {page === "accounts" && draft ? <>
                <button type="button" data-back="" className="du-prompt-back du-prompt-panel-back" onClick={leave}><Icon name="chevronLeft" size="md" /><span>{words.account.title}</span></button>
                <AccountOptions accounts={accounts} value={draft.account ?? null} onSignIn={onSignIn} onRefresh={onRefreshAccount} onManage={onManageAccounts} maker={owner(current) || undefined} only={model?.accounts}
                  onChange={account => { hope({ account }); leave(); }} />
              </> : about}
            </div>}
          </div>
        </div>
      </Dialog>
    </div>
  );
}

interface ModelRowProps {
  row: CatalogueRow;
  /** 指着它、点它的整套，从 usePointed 的 `row` 来。 */
  own: PointedRow;
  inUse: boolean;
  /** 几家混在一起，行里要写明是谁的。 */
  mixed: boolean;
  two: boolean;
  /** 同一家里还有一个同名的，要把编号写出来。 */
  twin: boolean;
  makers: readonly ModelMaker[];
  onSettle: (row: CatalogueRow) => void;
}

// 上下走一步只有两行变样，几百行里其余的不必重画。
const ModelRow = memo(function ModelRow({ row, own, inUse, mixed, two, twin, makers, onSettle }: ModelRowProps) {
  const words = usePromptWords(), { model, ranges } = row, maker = model?.maker ?? row.own?.maker, by = mixed ? maker : undefined, name = (model?.name ?? row.own?.name)!;
  const detail = [by, model?.description, model?.accepts?.length ? words.list(model.accepts.map(kind => words.model.accepts[kind])) : "", model?.cost].filter(Boolean).join(" · ");
  const trail = [!two && by, model?.unavailable ?? (model?.context ? words.amount(model.context) : "")].filter(Boolean).join(" · ");
  return (
    <div {...own} role="option" aria-disabled={model?.unavailable ? true : undefined} className="du-prompt-model" onDoubleClick={() => onSettle(row)}>
      {mixed && maker && <Mark maker={maker} makers={makers} size={two ? "sm" : "xs"} />}
      <span className="du-prompt-model-body">
        <span className="du-prompt-model-line">
          <span className="du-prompt-model-name" title={name}><Marked text={name} ranges={ranges} /></span>
          {twin && <code>{codeOf(model!)}</code>}
          {inUse && <span className="du-prompt-model-now">{words.model.inUse}</span>}
          {model?.tags?.map(tag => <Badge key={tag} size="sm" tone="accent" title={tag}>{tag}</Badge>)}
        </span>
        {two && detail && <span className="du-prompt-model-detail">{detail}</span>}
      </span>
      {trail && <span className="du-prompt-model-trail" title={trail}>{trail}</span>}
      <Icon name="check" size="md" className="du-prompt-model-check" />
    </div>
  );
});
