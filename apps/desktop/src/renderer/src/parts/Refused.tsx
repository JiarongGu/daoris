// What an agent that judges for itself was refused by its own maker's program. The person can let it have that once.
import { useState } from "react";
import { Button, Callout } from "@daoris/ui/foundation";
import { orca } from "../core/store.ts";
import { useSay } from "../core/words.ts";

export function Refused({ session, item, summary, rationale, event }: { session: string; item: string; summary: string; rationale: string | null; event: object | null }) {
  const say = useSay().box, [isLet, allow] = useState(false);
  return <Callout tone="warning" icon="shield" title={say.refused(summary)} actions={event && !isLet ? <Button size="xs" variant="outline" action={async () => { await orca("agentSession.approveAutoReviewDenial", { sessionId: session, itemId: item }); allow(true); }}>{say.once}</Button> : undefined}>{isLet ? say.allowed : rationale ?? undefined}</Callout>;
}
