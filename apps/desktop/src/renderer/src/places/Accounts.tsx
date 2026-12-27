// Every account the person has signed in to here, one card each, and signing in to more.
import { useEffect, useState } from "react";
import { Button, IconButton, Row, Stack, Text, TextButton, Timestamp, useToast } from "@daoris/ui/foundation";
import { AccountList } from "@daoris/ui/identity";
import { ConfirmDialog } from "@daoris/ui/navigation";
import { LimitMeter } from "@daoris/ui/operations";
import { unread, useAccounts, when, windowsOf } from "../core/accounts.ts";
import { useDesk } from "../core/desk.ts";
import { call, type Account } from "../core/store.ts";
import { useSay } from "../core/words.ts";

/** What is left goes without saying when it was read, up to this long after. */
const FRESH = 10 * 60_000;
/** What is left of one. Where that is not known, it says why, and what was read before still stands. */
export function Left({ account }: { account: Account }) {
  const say = useSay().accounts, windows = windowsOf(account, say), { limits } = account, isOld = !!limits?.updatedAt && Date.now() - limits.updatedAt > FRESH;
  if (account.needsSignIn) return null;
  if (!windows.length) return <LimitMeter window={{ id: "none", label: say.left, value: unread(account, say) }} />;
  return <Stack gap={2}>
    {windows.map(window => <LimitMeter key={window.id} window={window} />)}
    {(isOld || limits?.status === "error") && <Text size="xs" tone="subtle" title={limits?.error ?? undefined}>{[limits?.status === "error" && unread(account, say), say.readAt].filter(Boolean).join(" · ")} <Timestamp at={limits!.updatedAt!} /></Text>}
  </Stack>;
}

/** What its maker gives to have back at once what is used up. It can be had only so often, so the person is asked first. */
function Resets({ agent, account: { accountId, resets } }: { agent: string; account: Account }) {
  const say = useSay().accounts, toast = useToast(), [asked, ask] = useState<Account["resets"][number]>();
  if (!resets.length) return null;
  const use = async () => { const { outcome } = await call("accounts.reset", { agent, accountId, id: asked!.id }), isBack = outcome === "reset"; toast.show({ title: isBack ? say.isReset : say.notReset[outcome] ?? say.notReset.other!, tone: isBack ? "success" : "warning" }); await call("accounts.refresh"); };
  return <>
    {resets.map(one => <Row key={one.id} justify="between" gap={2}><Text size="sm">{say.resets(one.left, say.resetKinds[one.kind])}{one.until !== null && <Text size="xs" tone="subtle"> · {say.until(when(one.until))}</Text>}</Text><Button size="xs" icon="refresh" onClick={() => ask(one)}>{say.resetNow}</Button></Row>)}
    <ConfirmDialog open={!!asked} onOpenChange={() => ask(undefined)} title={say.askReset} description={say.resetNote} confirmLabel={say.resetNow} onConfirm={use} />
  </>;
}

export function Accounts({ account }: { account?: string }) {
  const say = useSay().accounts, { go } = useDesk(), { find, providers, listed, attempts, signIn, acts } = useAccounts();
  // Come here for one of them, the person has its card before them and the keys on it.
  useEffect(() => {
    const card = account && document.querySelector(`[data-account="${CSS.escape(account)}"]`);
    if (!card) return;
    card.scrollIntoView({ block: "center" });
    card.querySelector<HTMLElement>(".du-foundation-card-actions button")?.focus({ preventScroll: true });
  }, [account]);
  return <Stack gap={6}>
    <AccountList providers={providers} accounts={listed} attempts={attempts} signIn={signIn} {...acts} actions={listed.length > 0 && <IconButton size="sm" icon="refresh" label={say.refresh} action={() => call("accounts.refresh")} />}>
      {({ id }) => <Stack gap={2}><Left account={find(id)} /><Resets agent={find(id).agent} account={find(id)} /></Stack>}
    </AccountList>
    <Row justify="center"><TextButton onClick={() => go({ to: "settings", section: "programs" })}>{say.others}</TextButton></Row>
  </Stack>;
}
