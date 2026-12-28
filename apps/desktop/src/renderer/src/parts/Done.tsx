// Something that the person has done and that takes a moment, with why it came to nothing.
import { useState } from "react";
import { InlineMessage } from "@daoris/ui/foundation";
import { useSay } from "../core/words.ts";

export function useDone() {
  const say = useSay().habits, [error, fail] = useState<string>();
  return { error: error !== undefined && <InlineMessage tone="danger">{error}</InlineMessage>, done: (act: () => Promise<unknown>) => async () => { fail(undefined); try { await act(); } catch (why) { const said = (why as Error).message; fail(say.notNow[/_now_(\w+)/.exec(said)?.[1] ?? ""] ?? said); } } };
}
