// The face somebody has everywhere, and the way to give them one.
import { useEffect, useState } from "react";
import { base64 } from "@daoris/documents";
import { ParticipantMark, type Participant } from "@daoris/ui/conversation";
import { FileButton } from "@daoris/ui/forms";
import { Avatar, Row, type AvatarSize } from "@daoris/ui/foundation";
import { Cropper } from "@daoris/ui/media";
import { Dialog } from "@daoris/ui/navigation";
import { usePicture } from "../core/files.ts";
import { call } from "../core/store.ts";
import { useSay } from "../core/words.ts";

export function Face({ who, size }: { who: Participant; size: AvatarSize }) {
  return <Avatar name={who.name} src={usePicture(who.face!)} size={size} kind="agent" decorative />;
}

/** Large enough for the largest it is drawn, and no more. */
const drawn = { type: "image/png", longest: 256 } as const, square = [{ id: "1:1", label: "1:1", value: 1 }];

export function FacePicker({ who, face, onChange }: { who: Participant; face: string | undefined; onChange: (face: string) => void }) {
  const say = useSay().cast, [picked, pick] = useState<string>();
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked); }, [picked]);
  const { face: _, ...plain } = who;
  return <Row role="group" aria-label={say.face}>
    <ParticipantMark who={face ? { ...plain, face } : plain} size="lg" />
    <FileButton size="sm" icon="image" accept="image/png,image/jpeg,image/webp" multiple={false} onFiles={([file]) => { if (file) pick(URL.createObjectURL(file)); }}>{say.facePick}</FileButton>
    <Dialog open={!!picked} title={say.face} onOpenChange={() => pick(undefined)}>
      {picked && <Cropper src={picked} alt={who.name} ratios={square} adjust={false} output={drawn} onCancel={() => pick(undefined)} onApply={async image => {
        onChange((await call("file.keep", { name: "face.png", base64: base64(new Uint8Array(await image.arrayBuffer())) })).path);
        pick(undefined);
      }} />}
    </Dialog>
  </Row>;
}
