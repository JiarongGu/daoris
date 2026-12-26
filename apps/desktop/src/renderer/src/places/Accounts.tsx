// Every account the person has signed in to here, one card each, and signing in to more.
import { useEffect } from "react";
import { IconButton, Stack, Text, Timestamp } from "@daoris/ui/foundation";
import { AccountList } from "@daoris/ui/identity";
import { LimitMeter } from "@daoris/ui/operations";
import { unread, useAccounts, windowsOf } from "../core/accounts.ts";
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

export function Accounts({ account }: { account?: string }) {
  const say = useSay().accounts, { find, providers, listed, attempts, signIn, acts } = useAccounts();
  // Come here for one of them, the person has its card before them and the keys on it.
  useEffect(() => {
    const card = account && document.querySelector(`[data-account="${CSS.escape(account)}"]`);
    if (!card) return;
    card.scrollIntoView({ block: "center" });
    card.querySelector<HTMLElement>(".du-foundation-card-actions button")?.focus({ preventScroll: true });
  }, [account]);
  return <AccountList providers={providers} accounts={listed} attempts={attempts} signIn={signIn} {...acts} actions={listed.length > 0 && <IconButton size="sm" icon="refresh" label={say.refresh} action={() => call("accounts.refresh")} />}>
    {({ id }) => <Left account={find(id)} />}
  </AccountList>;
}
