// 各家的账号，一个一张卡。谁在用、谁要人处理、还剩多少、先用哪个，都在一屏里看清。登录也在卡里走完，新的那张就在它以后待着的地方。
import type { RootProps } from "../../foundation/utils.ts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { nextStep, needsPerson, usable } from "../core/state.ts";
import type { Account, AccountAct, AccountHandlers, Provider, SignInAttempt, SignInHandlers } from "../core/types.ts";
import { useAccessWords } from "../Settings.tsx";
import { handlerOf, useReport, type HandlerArgs, type Reporting } from "../parts/act.ts";
import { Emblem, Handle, LinkStatus, ManagedMark, ProblemText, Trouble, problemTone } from "../parts/Bits.tsx";
import { Grip } from "../../foundation/Grip.tsx";
import { useReorder } from "../../foundation/reorder.ts";
import { Badge, Button, Card, Empty, Icon, IconButton, InlineEdit, InlineMessage, Menu, MenuItem, Segmented, Switch, Timestamp, announce, cx, useConfirm, type MenuEntry } from "../parts/shared.ts";
import { SignIn } from "../signin/SignIn.tsx";
import "../styles/base.css";
import "../styles/accounts.css";

/** 归组织管的账号改不了，但登录和检查仍要人自己来。 */
const may = (report: Reporting<AccountHandlers>, account: Account, act: AccountAct) => report.takes(handlerOf(act)) && (account.can?.includes(act) ?? (!account.managed || act === "sign-in" || act === "check"));

/** 停用的账号只画成停用，不拿它背后的处境来催人。 */
const shownState = (account: Account) => (account.enabled === false ? "off" : account.state);

export interface AccountListProps extends AccountHandlers, RootProps<HTMLElement> {
  providers: readonly Provider[];
  /** 同一家里的次序就是先后：排在前面的先用。 */
  accounts: readonly Account[];
  /** 走到一半的登录。写了 target 的画在那个账号的卡里，没写的是新账号，先占住它以后的位置。 */
  attempts?: readonly SignInAttempt[];
  /** 登录里人做的事。换一种方式也从 onStart 出来，带着另一种方法。 */
  signIn?: SignInHandlers;
  /** 每张卡里放什么，例如用量。 */
  children?: (account: Account) => ReactNode;
  /** 放在“添加账号”旁边。 */
  actions?: ReactNode;
}

export function AccountList({ providers, accounts, attempts = [], signIn, children, actions, className, style, ref, ...acts }: AccountListProps) {
  const words = useAccessWords(), w = words.accounts, report = useReport<AccountHandlers>(acts), [picked, pick] = useState("");
  // 厂家的扩展被移走了，它的账号还在，仍要看得见、删得掉。
  const used: Provider[] = [...new Set([...providers.map((one) => one.id), ...accounts.map((one) => one.provider)])].filter((id) => accounts.some(({ provider }) => provider === id) || attempts.some(({ provider }) => provider === id))
    .map((id) => providers.find((one) => one.id === id) ?? { id, name: id, methods: [] });
  const count = (id?: string) => accounts.filter(({ provider }) => !id || provider === id).length, at = used.some(({ id }) => id === picked) ? picked : "";
  const add = (provider?: string) => { pick(""); report.send("onAdd", [provider], "add"); };
  const offered = providers.filter(({ unavailable }) => !unavailable);
  const button = (label: string) => <Button size="sm" variant="solid" icon="plus" busy={report.busy("add")} onClick={offered.length === 1 ? () => add(offered[0]!.id) : undefined}>{label}</Button>;
  const adding = (label: string) => report.takes("onAdd") && (offered.length === 1 ? button(label) : <Menu label={w.add} align="end" trigger={button(label)}>
    {providers.map(({ id, name, icon, hue, unavailable }) => <MenuItem key={id} icon={<Emblem name={name} icon={icon} hue={hue} size="xs" />} disabledReason={unavailable} onSelect={() => add(id)}>{name}</MenuItem>)}
  </Menu>);
  return (
    <section aria-label={w.title} style={style} ref={ref} className={cx("du-identity du-identity-panel", className)}>
      {used.length > 0 && <div className="du-identity-cards-bar">
        {used.length > 1 && <Segmented size="sm" aria-label={w.byProvider} value={at} onChange={pick} options={[{ value: "", label: w.counted(w.all, count()) }, ...used.map(({ id, name }) => ({ value: id, label: w.counted(name, count(id)) }))]} />}
        <div className="du-identity-acts">{actions}{adding(w.add)}</div>
      </div>}
      <Trouble of={report} at="add" />
      {!used.length && <Empty art="plug" title={w.empty} description={w.emptyDetail} actions={adding(w.addFirst)} />}
      <div className="du-identity-cards">
        {used.filter(({ id }) => !at || id === at).map((provider) => <ProviderAccounts key={provider.id} provider={provider} accounts={accounts.filter((account) => account.provider === provider.id)} attempts={attempts.filter((one) => one.provider === provider.id)} signIn={signIn} report={report}>{children}</ProviderAccounts>)}
      </div>
    </section>
  );
}

interface CardsProps { provider: Provider; report: Reporting<AccountHandlers>; signIn: SignInHandlers | undefined; children?: ((account: Account) => ReactNode) | undefined }

function ProviderAccounts({ provider, accounts, attempts, ...rest }: CardsProps & { accounts: readonly Account[]; attempts: readonly SignInAttempt[] }) {
  const w = useAccessWords().accounts, { report } = rest, fresh = attempts.find(({ target }) => !target), ids = accounts.map(({ id }) => id).join("\n");
  // 登录好的那张卡接着站在登录时的地方，亮一下，免得人找不到它去了哪里。
  const [arrived, arrive] = useState<string>(), before = useRef({ ids, fresh: !!fresh });
  useEffect(() => {
    const was = before.current, added = accounts.find(({ id }) => !was.ids.split("\n").includes(id));
    before.current = { ids, fresh: !!fresh };
    if (!added || !was.fresh) return;
    arrive(added.id);
    announce(w.added(added.name));
  }, [ids, !!fresh]);
  const order = useReorder<HTMLUListElement>({ keys: accounts.map(({ id }) => id), grid: true, name: (at) => accounts[at]!.name, onMove: (from, to) => { const { id } = accounts[from]!; report.send("onMove", [id, to], id); } });
  return (
    <ul aria-label={provider.name} {...order.box}>
      {accounts.map((account, at) => (
        <li key={account.id} {...order.item(at)} data-account={account.id} data-arrived={arrived === account.id || undefined}>
          {accounts.length > 1 && may(report, account, "move") && <Grip quiet {...order.handle(at)} />}
          <AccountCard {...rest} provider={provider} account={account} attempt={attempts.find(({ target }) => target === account.id)} at={at} count={accounts.length} />
        </li>
      ))}
      {fresh && <NewCard key={fresh.id} provider={provider} attempt={fresh} signIn={rest.signIn} />}
    </ul>
  );
}

/** 新账号的卡，从按下添加起就在。它可能在屏幕外面，所以先让人看见它，再把焦点交过去。 */
function NewCard({ provider, attempt, signIn }: { provider: Provider; attempt: SignInAttempt; signIn: SignInHandlers | undefined }) {
  const w = useAccessWords().accounts, box = useRef<HTMLLIElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: "nearest" }); box.current?.querySelector<HTMLElement>(".du-identity-sign-in")?.focus({ preventScroll: true }); }, []);
  return (
    <li ref={box} data-new="">
      <Card icon={<Emblem name={provider.name} icon={provider.icon} hue={provider.hue} size="sm" />} title={w.fresh(provider.name)} description={w.freshNote} actions={signIn && <Leave attempt={attempt} signIn={signIn} />}>
        {signIn && <SignIn compact provider={provider} attempt={attempt} {...signIn} />}
      </Card>
    </li>
  );
}

const Leave = ({ attempt, signIn }: { attempt: SignInAttempt; signIn: SignInHandlers }) => <IconButton icon="close" size="sm" label={useAccessWords().accounts.leave} onClick={() => void signIn.onCancel(attempt.id)} />;

function AccountCard({ provider, account, attempt, signIn, at, count, report, children }: CardsProps & { account: Account; attempt: SignInAttempt | undefined; at: number; count: number }) {
  const words = useAccessWords(), w = words.accounts, { id, name } = account, state = shownState(account), step = nextStep(state), [ask, question] = useConfirm();
  const send = <K extends keyof AccountHandlers>(name: K, args: HandlerArgs<AccountHandlers[K]>) => () => report.send(name, args, id);
  const leave = (kind: "remove" | "sign-out") => () => void ask({
    title: (kind === "remove" ? w.removeAsk : w.signOutAsk)(name), description: [kind === "remove" ? w.removeDetail : w.signOutDetail, account.using ? w.usingNow(account.using) : ""].join(""),
    confirmLabel: kind === "remove" ? w.remove : w.signOut, tone: kind === "remove" ? "danger" : "accent", onConfirm: send(kind === "remove" ? "onRemove" : "onSignOut", [id]),
  });
  const list: (MenuEntry | false)[] = [
    may(report, account, "check") && { id: "check", label: w.check, icon: <Icon name="refresh" />, onSelect: send("onCheck", [id]) },
    usable(account.state) && may(report, account, "sign-in") && { id: "sign-in", label: words.next.reconnect, icon: <Icon name="key" />, onSelect: send("onSignIn", [id]) },
    { type: "separator" },
    count > 1 && at > 0 && may(report, account, "move") && { id: "first", label: w.useFirst, icon: <Icon name="arrowUp" />, onSelect: send("onMove", [id, 0]) },
    { type: "separator" },
    account.state !== "signed-out" && may(report, account, "sign-out") && { id: "sign-out", label: w.signOut, icon: <Icon name="logout" />, onSelect: leave("sign-out") },
    may(report, account, "remove") && { id: "remove", label: w.remove, icon: <Icon name="trash" />, danger: true, onSelect: leave("remove") },
  ];
  const entries = list.filter((entry): entry is MenuEntry => !!entry), extra = state !== "off" && children?.(account);
  // 好好的不说“可用”：在用的那张说在用，别的什么都不用说。
  const standing = account.current && usable(state) ? <Badge size="sm" tone="success" icon="check">{w.current}</Badge> : state === "ready" ? account.next && <Badge size="sm">{w.next}</Badge> : <LinkStatus state={state} size="sm" />;
  const act = step === "check" ? "check" as const : "sign-in" as const;
  return (
    <Card data-off={state === "off" || undefined} icon={<Emblem name={provider.name} icon={provider.icon} hue={provider.hue} size="sm" />}
      title={may(report, account, "rename") ? <InlineEdit value={name} label={w.name} onCommit={(next: string) => (next ? report.send("onRename", [id, next], id) : false)} /> : name}
      description={<span className="du-identity-card-line">
        {standing}
        {state === "limited" && account.freeAt !== undefined && <span>{w.freeAt} <Timestamp at={account.freeAt} /></span>}
        <span>{[provider.name, account.plan, account.method, account.owner].filter(Boolean).join(" · ")}</span>
        {account.handle && <Handle>{account.handle}</Handle>}
        {account.managed && <ManagedMark managed={account.managed} />}
      </span>}
      actions={attempt && signIn ? <Leave attempt={attempt} signIn={signIn} /> : <>
        {step && step !== "enable" && may(report, account, act) ? <Button size="xs" variant={needsPerson(state) ? "solid" : "outline"} busy={report.busy(id)} onClick={send(act === "check" ? "onCheck" : "onSignIn", [id])}>{words.next[step]}</Button>
          : usable(state) && !account.current && may(report, account, "use") && <Button size="xs" variant="ghost" busy={report.busy(id)} onClick={send("onUse", [id])}>{w.use}</Button>}
        {may(report, account, "enable") && <Switch aria-label={w.enable(name)} size="sm" checked={account.enabled !== false} onChange={(on: boolean) => report.send("onEnable", [id, on], id)} />}
        {entries.some((entry) => entry.type !== "separator") && <Menu label={w.more(name)} align="end" entries={entries} trigger={<IconButton icon="more" size="sm" label={w.more(name)} />} />}
      </>}>
      {attempt && signIn ? <SignIn compact provider={provider} account={account} attempt={attempt} {...signIn} /> : <div className="du-identity-card-body">
        {state !== "off" && account.error && <ProblemText error={account.error} tone={problemTone(state)} />}
        {account.notes?.map((note) => <InlineMessage key={note} tone="warning" live={false}>{note}</InlineMessage>)}
        {state === "expiring" && account.expiresAt !== undefined && <span className="du-identity-note">{w.expiresAt} <Timestamp at={account.expiresAt} /></span>}
        {state !== "off" && !!account.waiting && !usable(state) && <span className="du-identity-note" data-tone="warning">{words.reconnect.waiting(account.waiting)}</span>}
        {extra}
        <Trouble of={report} at={id} />
      </div>}
      {question}
    </Card>
  );
}
