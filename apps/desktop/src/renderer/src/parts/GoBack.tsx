// Going back to before some words of the person's: what was said and done since is gone from the conversation, and the words are in the box again. What was
// done to the files stays, unless the person has them put back too. Which ones that would change is told beforehand.
import { useCallback, useEffect, useState } from "react";
import { Checkbox } from "@daoris/ui/forms";
import { Stack, Text, TextButton } from "@daoris/ui/foundation";
import { ConfirmDialog } from "@daoris/ui/navigation";
import { call } from "../core/store.ts";
import { useSay, type Say } from "../core/words.ts";
import type { Result } from "../../../bridge.ts";

const few = 12;
type Files = Extract<Result<"talk.rewindCheckpoint">, { canRestoreFiles: true }>["files"];

/** Which files would change, going back to before those words, and what the host knows them by as they are now. Nothing is known until they were looked through,
 *  and where there is no going back with them `files` is not there. `isLater` says that others are at work there just now, and `isUnread` that how they were could not
 *  be read, which may be so for a moment or for good. */
function useWouldChange(session: string, item: string | undefined) {
  const [found, find] = useState<{ item: string; preview?: Result<"talk.rewindCheckpoint"> }>(), [times, count] = useState(0), at = found?.item === item ? found : undefined;
  useEffect(() => {
    if (item === undefined) return;
    let gone = false;
    call("talk.rewindCheckpoint", { sessionId: session, itemId: item }).then(preview => { if (!gone) find({ item, preview }); }, () => { if (!gone) find({ item }); });
    // Asked about once more, they are looked through once more.
    return () => { gone = true; find(undefined); };
  }, [session, item, times]);
  const { preview } = at ?? {}, why = preview?.canRestoreFiles ? undefined : preview?.reason ?? "unread";
  return { isKnown: !!at, isLater: !!at && why === "workspace-busy", isUnread: !!at && /^(unread|checkpoint-unavailable|folder-unverified)$/.test(why ?? ""), ...preview?.canRestoreFiles && { files: preview.files, seen: preview.seen }, again: useCallback(() => count(times => times + 1), []) };
}
/** They by name, and what becomes of each. Of many the first few, and all of them once the person wants to see. */
function Changing({ files }: { files: Files }) {
  const say = useSay().back, [all, showAll] = useState(false);
  return <Stack gap={2} className="changing" tabIndex={all ? 0 : undefined}>
    {(all ? files : files.slice(0, few)).map(({ path, change }) => <Text key={path} size="sm" tone="subtle">{say.changes[change]} · {path}</Text>)}
    {!all && files.length > few && <div><TextButton tone="neutral" end="chevronDown" onClick={() => showAll(true)}>{say.more(files.length - few)}</TextButton></div>}
  </Stack>;
}
/** Orca names what is in the way, and the host says it in a sentence of its own. */
const whyNot = ({ message }: Pick<Error, "message">, { back: { whyNot } }: Say) => new Error(whyNot[isUnknown({ message }) ? "outcome-unknown" : /agent_session_rewind:([\w-]+)/.exec(message)?.[1] ?? (/not as they were/.test(message) ? "changed" : "")] ?? whyNot.other);

/** The host went in the middle of it, or Orca cannot tell. In every other case it says so where nothing has gone. */
const isUnknown = ({ message }: Pick<Error, "message">) => /outcome-unknown|operation_unknown|^JSON-RPC/.test(message);

interface Props {
  session: string;
  /** Whom it is with, by name, where that is a companion. */
  companion: string | undefined;
  /** The words it goes back to before. */
  item: string | undefined;
  onClose: () => void;
  /** Puts them into the box again before anything is gone, so that they are not lost wherever this is cut off. Gives back how to undo that. */
  onBegin: () => () => void;
  onBack: (came: Result<"talk.rewind">) => void;
}
export function GoBack({ session, companion, item, onClose, onBegin, onBack }: Props) {
  const all = useSay(), say = all.back, { isKnown, isLater, isUnread, files, seen, again } = useWouldChange(session, item), [withFiles, choose] = useState(false);
  useEffect(() => choose(false), [session, item]);
  const goBack = async () => {
    const undo = onBegin();
    const came = await call("talk.rewind", { sessionId: session, itemId: item!, ...withFiles && seen !== undefined && { restoreFiles: true, seen } }).catch((why: Error) => { if (!isUnknown(why)) undo(); throw whyNot(why, all); });
    onBack(came);
    onClose();
  };
  // Nobody goes back before it is known what that would change.
  return <ConfirmDialog open={item !== undefined} onOpenChange={onClose} tone="danger" title={say.ask} description={say.note(companion)} confirmLabel={say.action} blocked={!isKnown} onConfirm={goBack}>
    {files?.length ? <Stack gap={2}><Checkbox checked={withFiles} onChange={choose} label={say.files} description={say.filesNote} /><Changing files={files} /></Stack> : <Stack gap={2}><Text size="sm" tone="subtle">{!isKnown ? say.looking : files ? say.same : isLater ? say.later : isUnread ? say.unread : say.stay}</Text>{(isLater || isUnread) && <div><TextButton icon="refresh" onClick={again}>{say.again}</TextButton></div>}</Stack>}
  </ConfirmDialog>;
}
