// What is otherwise than it was before Orca kept all of this: what is not here any more and where it still is, and words of the person's that had not been
// sent or heard. It is told on the first page until the person has seen it, and has a page in the settings.
import { Button, Callout, IconButton, Section, Stack, Text } from "@daoris/ui/foundation";
import { SettingsPart, SettingsRow, SettingsRows } from "@daoris/ui/preferences";
import { letGo, takeAlong, useUnsent, wordsOf, type Unsent } from "../core/before.ts";
import { useDesk } from "../core/desk.ts";
import { useKept } from "../core/kept.ts";
import { bridge, useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";

export function BeforeNotice() {
  const say = useSay().before, { go } = useDesk(), left = useStore(state => state.settings?.left), unsent = useUnsent(), [before, note] = useKept("before");
  if (before.seen || !left && !unsent.length) return null;
  const seen = () => note({ ...before, seen: true });
  return <Callout icon="info" title={say.notice} onDismiss={seen} actions={<Button size="xs" variant="outline" onClick={() => { seen(); go({ to: "settings", section: "before" }); }}>{say.look}</Button>}>{unsent.length ? say.waits(unsent.length) : undefined}</Callout>;
}

function Words({ one }: { one: Unsent }) {
  const say = useSay().before, { go } = useDesk();
  return <SettingsRow title={wordsOf(one).trim().split("\n")[0]!.slice(0, 80) || say.onlyFiles(one.files.length)} description={[one.room, one.files.length ? say.files(one.files.length) : ""].filter(Boolean).join(" · ")}
    control={<><Button size="sm" variant="outline" onClick={() => { takeAlong(one); go({ to: "start" }); }}>{say.take}</Button><IconButton size="sm" icon="trash" label={say.drop} onClick={() => letGo(one)} /></>} />;
}

export function Before() {
  const all = useSay(), say = all.before, left = useStore(state => state.settings?.left), unsent = useUnsent(), may = (mode: string) => all.cast.permissions[mode]?.[0] ?? mode;
  const lines = left ? [
    say.rooms(left.rooms.length), ...left.kept.companions.map(({ name, permissions }) => say.kept(name, may(permissions))), ...left.kept.everybody ? [say.everybody(left.kept.everybody.roles.join("、"), may(left.kept.everybody.permissions))] : [],
    ...left.renamed.map(({ was, name }) => say.renamed(was, name)), ...left.folders.map(({ name, folder }) => say.folder(name, folder)),
  ] : [];
  return <Stack gap={8}>
    {unsent.length > 0 && <SettingsPart title={say.unsent}><SettingsRows label={say.unsent}>{unsent.map(one => <Words key={one.id} one={one} />)}</SettingsRows></SettingsPart>}
    {left && <Section title={say.changed}><Stack gap={2}>{lines.map(line => <Text key={line} as="p">{line}</Text>)}</Stack></Section>}
    {left && left.roles.length > 0 && <Section title={say.roles}><Stack gap={3}><Text as="p" tone="subtle">{say.rolesNote}</Text>{left.roles.map(({ name, work }) => <Text key={name} as="p"><strong>{name}</strong>{work && `：${work}`}</Text>)}</Stack></Section>}
    {left && <Section title={say.records}><Stack gap={2}><Text as="p" tone="subtle">{say.file}</Text>{left.files.map(file => <Text key={file} size="sm" mono>{file}</Text>)}<span><Button size="sm" variant="outline" icon="folderOpen" onClick={() => bridge.reveal(left.files[0]!)}>{all.talk.folder}</Button></span></Stack></Section>}
  </Stack>;
}
