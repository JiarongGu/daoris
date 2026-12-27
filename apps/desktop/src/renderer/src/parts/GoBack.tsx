// Going back to before some words of the person's: what was said and done since is gone from the conversation, and the words are in the box again. What was
// done to the files stays, unless the person has them put back too. Which ones that would change is told beforehand.
import { useEffect, useState } from "react";
import { Checkbox } from "@daoris/ui/forms";
import { Stack, Text } from "@daoris/ui/foundation";
import { ConfirmDialog } from "@daoris/ui/navigation";
import { call } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import type { Result } from "../../../bridge.ts";

const few = 12;
export function GoBack({ session, item, onClose, onBack }: { session: string; /** The words it goes back to before. */ item: string | undefined; onClose: () => void; onBack: () => void }) {
  const say = useSay().back, [found, find] = useState<{ item: string; preview?: Result<"talk.rewindCheckpoint">; why?: string }>(), [withFiles, choose] = useState(false), at = found?.item === item ? found : undefined;
  useEffect(() => {
    if (item === undefined) return;
    let gone = false;
    choose(false);
    call("talk.rewindCheckpoint", { sessionId: session, itemId: item }).then(preview => { if (!gone) find({ item, preview }); }, (why: Error) => { if (!gone) find({ item, why: why.message }); });
    return () => { gone = true; };
  }, [session, item]);
  const files = at?.preview?.canRestoreFiles ? at.preview.files : [], seen = at?.preview?.canRestoreFiles ? at.preview.seen : undefined;
  return <ConfirmDialog open={item !== undefined} onOpenChange={onClose} tone={withFiles ? "danger" : "accent"} title={say.ask} description={say.note} confirmLabel={say.action}
    onConfirm={async () => { await call("talk.rewind", { sessionId: session, itemId: item!, ...withFiles && seen !== undefined && { restoreFiles: true, seen } }); onBack(); onClose(); }}>
    {files.length > 0 ? <Stack gap={2}>
      <Checkbox checked={withFiles} onChange={choose} label={say.files} description={say.filesNote} />
      {files.slice(0, few).map(({ path, change }) => <Text key={path} size="sm" tone="subtle">{say.changes[change]} · {path}</Text>)}
      {files.length > few && <Text size="sm" tone="subtle">{say.more(files.length - few)}</Text>}
    </Stack> : <Text size="sm" tone="subtle">{!at ? say.looking : at.preview?.canRestoreFiles ? say.same : say.stay}</Text>}
  </ConfirmDialog>;
}
