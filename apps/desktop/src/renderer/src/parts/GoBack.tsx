// Going back to before some words of the person's: what was said and done since is gone from the conversation, and the words are in the box again. What was
// done to the files stays, unless the person has them put back too. Which ones that would change is told beforehand.
import { useCallback, useEffect, useState } from "react";
import { Checkbox } from "@daoris/ui/forms";
import { Stack, Text } from "@daoris/ui/foundation";
import { ConfirmDialog } from "@daoris/ui/navigation";
import { call, readHalves } from "../core/store.ts";
import { useSay, type Say } from "../core/words.ts";
import type { Result } from "../../../bridge.ts";

const few = 12;
type Files = Extract<Result<"talk.rewindCheckpoint">, { canRestoreFiles: true }>["files"];

/** Which files would change, going back to before those words, and what the host knows them by as they are now. Nothing is known until they were looked through,
 *  and where there is no going back with them `files` is not there. `isLater` says that there may be in a while. */
export function useWouldChange(session: string, item: string | undefined) {
  const [found, find] = useState<{ item: string; preview?: Result<"talk.rewindCheckpoint"> }>(), [times, count] = useState(0), at = found?.item === item ? found : undefined;
  useEffect(() => {
    if (item === undefined) return;
    let gone = false;
    call("talk.rewindCheckpoint", { sessionId: session, itemId: item }).then(preview => { if (!gone) find({ item, preview }); }, () => { if (!gone) find({ item }); });
    return () => { gone = true; };
  }, [session, item, times]);
  const { preview } = at ?? {}, isLater = !!at && (!preview || !preview.canRestoreFiles && /^(workspace-busy|folder-unverified)$/.test(preview.reason));
  return { isKnown: !!at, isLater, ...preview?.canRestoreFiles && { files: preview.files, seen: preview.seen }, again: useCallback(() => { find(undefined); count(times => times + 1); }, []) };
}
/** The first few of them by name, and what becomes of each. */
export function Changing({ files }: { files: Files }) {
  const say = useSay().back;
  return <Stack gap={2}>
    {files.slice(0, few).map(({ path, change }) => <Text key={path} size="sm" tone="subtle">{say.changes[change]} · {path}</Text>)}
    {files.length > few && <Text size="sm" tone="subtle">{say.more(files.length - few)}</Text>}
  </Stack>;
}
/** Orca names what is in the way, and the host says it in a sentence of its own. */
export const whyNot = ({ message }: Error, { back: { whyNot } }: Say) => new Error(whyNot[/agent_session_rewind:([\w-]+)/.exec(message)?.[1] ?? (/not as they were/.test(message) ? "changed" : "")] ?? whyNot.other);

interface Props {
  session: string;
  /** Whom it is with, by name, where that is a companion. */
  companion: string | undefined;
  /** The words it goes back to before. */
  item: string | undefined;
  onClose: () => void;
  /** Puts them into the box again, before anything is gone: they are there then, wherever this is cut off. Gives back how to undo that. */
  onBegin: () => () => void;
  onBack: () => void;
}
export function GoBack({ session, companion, item, onClose, onBegin, onBack }: Props) {
  const all = useSay(), say = all.back, { isKnown, files, seen } = useWouldChange(session, item), [withFiles, choose] = useState(false);
  useEffect(() => choose(false), [session, item]);
  const goBack = async () => {
    const undo = onBegin();
    await call("talk.rewind", { sessionId: session, itemId: item!, ...withFiles && seen !== undefined && { restoreFiles: true, seen } }).catch((why: Error) => {
      const told = whyNot(why, all);
      // Where it is not known that all is still there the words stay in the box: the host can have ended in the middle of it.
      if (told.message !== say.whyNot.other) undo();
      throw told;
    });
    // The conversation can have gone back without them. Then that is asked about over the box.
    if (withFiles) await readHalves();
    onBack();
    onClose();
  };
  // Nobody goes back before it is known what that would change.
  return <ConfirmDialog open={item !== undefined} onOpenChange={onClose} tone="danger" title={say.ask} description={say.note(companion)} confirmLabel={say.action} blocked={!isKnown} onConfirm={goBack}>
    {files?.length ? <Stack gap={2}><Checkbox checked={withFiles} onChange={choose} label={say.files} description={say.filesNote} /><Changing files={files} /></Stack> : <Text size="sm" tone="subtle">{!isKnown ? say.looking : files ? say.same : say.stay}</Text>}
  </ConfirmDialog>;
}
