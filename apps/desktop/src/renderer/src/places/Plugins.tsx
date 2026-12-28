// The plugins there are, whether each is open, and whether it is ready. One that is opened takes the person through what is left to be done. One that is closed is
// nowhere but here.
import { useState } from "react";
import { Switch } from "@daoris/ui/forms";
import { Button, Icon, InlineMessage, Row, Stack, Text } from "@daoris/ui/foundation";
import { useConfirm } from "@daoris/ui/navigation";
import { SettingsEntry, SettingsRows } from "@daoris/ui/preferences";
import { useDesk } from "../core/desk.ts";
import { call, useStore, type PluginHere } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { iconOf, PluginParts, PluginRows, PluginSheet } from "../parts/Plugin.tsx";

function One({ of: { id, name: named, does, wants, icon, isOpen, error, short, rows, below = [], broken = [], sheet, ends }, open, onOpen }: { of: PluginHere; open: boolean; onOpen: (open: boolean) => void }) {
  const all = useSay(), say = all.plugins, name = all.said(named), [ask, asking] = useConfirm(), [stuck, tell] = useState<string>();
  const start = async () => { tell(undefined); onOpen(true); await call("plugin.open", { plugin: id }); };
  const stop = async () => {
    if (ends !== undefined && !await ask({ tone: "danger", title: say.askClose(name), description: all.said(ends), confirmLabel: say.close })) return;
    tell(undefined);
    try { await call("plugin.close", { plugin: id }); } catch (why) { onOpen(true); tell((why as Error).message); }
  };
  return <><SettingsEntry title={name} mark={<Icon name={iconOf(icon) ?? "puzzle"} size="lg" />} open={open} onOpenChange={onOpen} actions={<Switch aria-label={say.turn(name)} checked={isOpen} onChange={on => on ? start() : stop()} />}
    summary={error !== undefined ? <Text tone="danger">{say.broken(error)}</Text> : broken[0] !== undefined ? <Text tone="warning">{all.said(broken[0])}</Text> : isOpen ? short === undefined ? undefined : all.said(short) : all.said(does)}>
    <Stack className="plugin" gap={5}>
      {stuck !== undefined && <InlineMessage tone="danger">{say.stuck(stuck)}</InlineMessage>}
      {error !== undefined && <Row gap={2}><InlineMessage tone="danger">{say.broken(error)}</InlineMessage><Button size="sm" variant="outline" icon="refresh" action={start}>{say.again}</Button></Row>}
      {isOpen ? <><PluginRows plugin={id} rows={rows} /><PluginParts plugin={id} parts={below} /></> : <Stack gap={2}><Text as="p">{all.said(does)}</Text><Text as="p" size="sm" tone="subtle">{all.said(wants)}</Text></Stack>}
    </Stack>
  </SettingsEntry><PluginSheet plugin={id} sheet={sheet} />{asking}</>;
}

export function Plugins({ open }: { open: string | undefined }) {
  const { plugins: say } = useSay(), plugins = useStore(state => state.plugins), { at, go } = useDesk();
  return <SettingsRows label={say.title}>{plugins.map(one => <One key={one.id} of={one} open={open === one.id} onOpen={on => { if (at.to === "settings") go({ ...at, id: on ? one.id : undefined }); }} />)}</SettingsRows>;
}
