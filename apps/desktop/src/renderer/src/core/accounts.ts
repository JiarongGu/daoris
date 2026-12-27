// The person's accounts as the window shows them: how each stands, what is left of it and what can be done about it. The host has all of
// it, a sign-in under way included, so that nothing is lost when the page is drawn anew.
import { useMemo } from "react";
import type { Account as Listed, Provider, SignInAttempt, SignInHandlers } from "@daoris/ui/identity";
import { tightest, type LimitWindow } from "@daoris/ui/operations";
import { makerName } from "./people.ts";
import { call, useStore, type Account, type MakerAccounts } from "./store.ts";
import { useSay, type Say } from "./words.ts";

/** When something comes about or did, as short as it can be said: today by the hour, this week by the day. */
export function when(at: number, now = Date.now()): string {
  const told = (how: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(document.documentElement.lang, how).format(at), day = new Date(at).toDateString() !== new Date(now).toDateString() && told(Math.abs(at - now) < 6 * 86_400_000 ? { weekday: "short" } : { month: "short", day: "numeric" });
  return [day, told({ hour: "2-digit", minute: "2-digit" })].filter(Boolean).join(" ");
}

/** A window is nearly used up from here on, or where it would not last at the pace it went so far. */
const CLOSE = 0.85;
/** How full each window is, against how much of its time has passed. */
export function windowsOf({ limits }: Pick<Account, "limits">, say: Say["accounts"], now = Date.now()): LimitWindow[] {
  return (["session", "weekly", "monthly", "fableWeekly"] as const).flatMap(id => {
    const window = limits?.[id];
    if (!window) return [];
    const used = window.usedPercent / 100, length = window.windowMinutes * 60_000, begun = window.resetsAt ? window.resetsAt - length : undefined;
    const elapsed = begun === undefined ? undefined : Math.min(1, Math.max(0, (now - begun) / length));
    // What the first few minutes would come to says nothing.
    const runsOutAt = begun !== undefined && elapsed! > 0.05 && used < 1 && used > elapsed! ? begun + (now - begun) / used : undefined;
    return [{ id, label: say.windows[id], used, resetsAt: window.resetsAt ?? undefined, elapsed, runsOutAt, level: used >= 1 ? "spent" as const : used >= CLOSE ? "close" as const : "clear" as const }];
  });
}
/** The window that stops an account first. */
const firstOf = (account: Account, say: Say["accounts"], now = Date.now()) => tightest({ windows: windowsOf(account, say, now) }, now);

/** The one of a maker's accounts that says how its maker stands: the one in use, and once that is used up the first to have room again. */
export function speaksFor(accounts: readonly Account[]): Account | undefined {
  const using = accounts.find(({ selected }) => selected);
  return using?.usedUp ? accounts.filter(canWork).toSorted((one, other) => (one.usedUp?.until ?? 0) - (other.usedUp?.until ?? 0))[0] : using;
}
/** How near one is to having nothing left. One that has none left is nearest, and one that nothing is known of least. */
export const tightnessOf = (account: Account | undefined, say: Say["accounts"]) => !account ? -1 : account.usedUp ? 2 : firstOf(account, say)?.used ?? -1;
/** The same in a few words, by the window that stops it first. `short` stands beside the maker's name, with when there is room again once that matters. */
export function standOf(account: Account, say: Say["accounts"]): { text: string; short?: string | undefined; tone?: "warning" | "danger" | undefined } {
  if (account.needsSignIn) return { text: say.needsSignIn, tone: "warning" };
  const { usedUp } = account, window = firstOf(account, say), back = window?.resetsAt && say.back(when(Number(window.resetsAt)));
  if (usedUp) { const until = usedUp.until ? say.back(when(usedUp.until)) : undefined; return { text: [say.usedUp, until].filter(Boolean).join(" · "), short: until ?? say.usedUp, tone: "danger" }; }
  if (!window) return { text: unread(account, say) };
  const share = Math.round(window.used! * 100), tone = window.level === "spent" ? "danger" : window.level === "close" ? "warning" : undefined;
  return { text: [window.label, say.taken(share), back].filter(Boolean).join(" · "), short: [`${share}%`, tone && back].filter(Boolean).join(" · "), tone };
}

/** What will soon stop whoever works with this maker, where none of its other accounts could take over. `id` is of this limit until it begins anew. */
export function nearOf({ agent, accounts }: MakerAccounts, makers: Parameters<typeof makerName>[0], say: Say["accounts"]): { id: string; text: string } | undefined {
  const using = accounts.find(({ selected }) => selected);
  if (!using || using.usedUp || accounts.some(one => one !== using && canWork(one) && !one.usedUp)) return undefined;
  const window = firstOf(using, say);
  return window?.level === "close" ? { id: [using.accountId, window.id, window.resetsAt].join("/"), text: say.near(makerName(makers, agent), String(window.label), Math.round(window.used! * 100), window.resetsAt ? when(Number(window.resetsAt)) : "") } : undefined;
}

/** Why nothing is known of what is left, as far as that is. */
export function unread({ limits }: Pick<Account, "limits">, say: Say["accounts"]): string {
  if (!limits || limits.status === "idle") return say.notYet;
  return limits.status === "fetching" ? say.reading : say.why[limits.why ?? ""] ?? say.why.unknown!;
}

export const canWork = ({ needsSignIn, off }: Account) => !needsSignIn && !off;
export const nameOf = ({ name, email }: Pick<Account, "name" | "email">) => name ?? email;

/** Those that only the person can bring back, by signing in again. */
export const lapsedIn = (accounts: readonly MakerAccounts[]) => accounts.flatMap(({ agent, accounts, signIn }) => accounts.filter(one => one.needsSignIn && !one.off && signIn?.accountId !== one.accountId).map(one => ({ ...one, agent })));

const words = (text: string) => text.replaceAll("_", " ").replace(/\b[a-z]/g, letter => letter.toUpperCase());
/** For whom it is, where that is not just the person themselves. Codex puts the plan in it as well. */
function onBehalf({ workspace, email }: Account): string | undefined {
  const name = workspace?.replace(/\s*\([^)]*\)$/, "");
  return !name || name === "Personal" || name.includes(email) ? undefined : name;
}

export function useAccounts() {
  const all = useSay(), say = all.accounts, makers = useStore(state => state.makers), accounts = useStore(state => state.accounts);
  return useMemo(() => {
    const find = (id: string) => accounts.flatMap(({ agent, accounts }) => accounts.map(one => ({ ...one, agent }))).find(({ accountId }) => accountId === id)!;
    const of = (id: string) => ({ agent: find(id).agent, accountId: id }), under = (id: string) => accounts.find(({ signIn }) => signIn?.id === id);
    const providers = accounts.map(({ agent }): Provider => ({ id: agent, name: makerName(makers, agent), methods: [{ id: "page", kind: "browser", title: say.byPage }, { id: "code", kind: agent === "codex" ? "device" : "browser", title: agent === "codex" ? say.byCode : say.byPaste }] }));
    const listed = accounts.flatMap(({ agent, accounts }) => {
      const others = accounts.filter(one => canWork(one) && !one.selected).length;
      return accounts.map((one): Listed => ({
        id: one.accountId, provider: agent, name: nameOf(one), handle: one.name ? one.email : undefined, plan: one.limits?.planType ? words(one.limits.planType) : undefined, owner: onBehalf(one),
        state: one.needsSignIn ? "expired" : one.usedUp ? "limited" : "ready", freeAt: one.usedUp?.until ?? undefined, enabled: !one.off, current: one.selected, next: one.next,
        // The only one there is to work with cannot be kept out.
        can: ["use", "sign-in", "rename", "move", "remove", ...one.selected && !others ? [] : ["enable" as const]],
        error: one.needsSignIn ? { title: say.lapsed } : undefined,
        notes: [...one.sameAs ? [say.sameAs(nameOf(find(one.sameAs)))] : [], ...one.was ? [say.was(one.was, one.email)] : []],
      }));
    });
    const attempts = accounts.flatMap(({ agent, signIn }): SignInAttempt[] => signIn ? [{
      id: signIn.id, provider: agent, target: signIn.accountId, method: signIn.pastes || signIn.code ? "code" : signIn.way, phase: signIn.phase, url: signIn.url, code: signIn.code, paste: signIn.pastes, expiresAt: signIn.until,
      error: signIn.problem && { title: say.problems[signIn.problem.kind](signIn.problem.who ?? ""), raw: signIn.problem.kind === "failed" ? signIn.problem.detail : undefined },
    }] : []);
    const signIn: SignInHandlers = {
      onStart: ({ provider, method }) => call("accounts.signInBy", { agent: provider, way: method as "page" | "code" }), onOpenLink: url => { window.open(url); },
      onCode: async (id, code) => { if (!(await call("accounts.pasteCode", { agent: under(id)!.agent, code })).taken) throw new Error(say.notWhole); },
      onRenew: id => { const { agent, signIn } = under(id)!; return signIn!.accountId ? call("accounts.signIn", { agent, accountId: signIn!.accountId }) : call("accounts.add", { agent }); },
      onCancel: id => { const maker = under(id); return maker && call("accounts.cancelSignIn", { agent: maker.agent }); }, onChoose: () => {}, onFinish: () => {},
    };
    return {
      find, providers, listed, attempts, signIn,
      acts: {
        // One that is under way goes on where it stands.
        onAdd: (agent?: string) => { const { signIn } = accounts.find(one => one.agent === agent)!; return signIn && !signIn.accountId && signIn.phase !== "failed" ? undefined : call("accounts.add", { agent: agent! }); },
        onUse: (id: string) => call("accounts.select", of(id)), onSignIn: (id: string) => call("accounts.signIn", of(id)), onEnable: (id: string, on: boolean) => call("accounts.enable", { ...of(id), on }),
        onRename: (id: string, name: string) => call("accounts.rename", { ...of(id), name: name === find(id).email ? null : name }), onRemove: (id: string) => call("accounts.remove", of(id)),
        onMove: (id: string, to: number) => { const { agent } = of(id), ids = accounts.find(one => one.agent === agent)!.accounts.map(({ accountId }) => accountId).filter(other => other !== id); return call("accounts.order", { agent, accountIds: ids.toSpliced(to, 0, id) }); },
      },
    };
  }, [accounts, makers, say]);
}
