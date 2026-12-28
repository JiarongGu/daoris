// What a plugin shows, drawn as everything else here is. The window does not know which one it is: the plugin says what stands there and what can be pressed, and
// it is told what was.
import { Fragment, useState, type ReactNode } from "react";
import type { Part, Press, Row as Shown, Sheet } from "@daoris/plugins";
import { Field, PasswordField, Segmented, Switch, TextField } from "@daoris/ui/forms";
import { Button, CopyButton, IconButton, iconNames, InlineMessage, Row, Spinner, Stack, Text, type IconName } from "@daoris/ui/foundation";
import { QrCode } from "@daoris/ui/identity";
import { Dialog, useConfirm } from "@daoris/ui/navigation";
import { useDesk } from "../core/desk.ts";
import { useKept } from "../core/kept.ts";
import { call, useStore, type Companion } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { ToolLine } from "./Habits.tsx";

type Written = Readonly<Record<string, string>>;
type OnPress = (press: Omit<Press, "label">, written?: Written) => Promise<void>;

/** One that the library does not have is left out. */
export const iconOf = (name: string | undefined) => iconNames.find((one): one is IconName => one === name);

/** What comes of pressing something of a plugin's, and what it may ask first. */
function usePress(plugin: string): [OnPress, ReactNode] {
  const say = useSay(), { go } = useDesk(), [ask, asking] = useConfirm();
  const press: OnPress = async ({ does, on, opens, goes, sure }, written = {}) => {
    if (sure && !await ask({ title: say.said(sure.title), description: say.said(sure.text), confirmLabel: say.said(sure.label), ...sure.grave && { tone: "danger" as const } })) return;
    if (opens) window.open(opens);
    if (goes) go(goes === "proxy" ? { to: "settings", section: "general", setting: say.settings.proxy } : { to: "settings", section: "companions", id: "new" });
    if (does) await call("plugin.press", { plugin, does, on, with: written });
  };
  return [press, asking];
}

function Pressed({ of: press, onPress, isLoud }: { of: Press; onPress: OnPress; isLoud?: boolean }) {
  const say = useSay(), icon = iconOf(press.icon), label = say.said(press.label), act = () => onPress(press);
  if (press.small && icon) return <IconButton size="sm" icon={icon} label={label} disabled={press.off} action={act} />;
  return <Button size={isLoud ? undefined : "sm"} variant={press.main ? "solid" : "outline"} icon={icon} disabled={press.off} action={act}>{label}</Button>;
}

/** What it does it only does while Daoris runs, and the switch for that is the window's. */
function Runs({ text }: { text: string }) {
  const { settings, plugins: say } = useSay(), [stays, stay] = useKept("stays");
  return <Stack gap={2}><Text as="p" size="sm" tone="subtle">{text}</Text><Switch side label={settings.stays} description={stays ? say.stays : say.leaves} checked={stays} onChange={stay} /></Stack>;
}

const fieldsIn = (parts: readonly Part[]): Extract<Part, { is: "field" }>[] => parts.flatMap(part => part.is === "field" ? part : part.is === "steps" ? part.steps.flatMap(fieldsIn) : []);
interface Writing { written: Written; write: (written: Written) => void }

function Piece({ of: part, onPress, written, write }: { of: Part; onPress: OnPress } & Writing) {
  const say = useSay();
  switch (part.is) {
    case "text": return part.tone === "warning" || part.tone === "danger" ? <InlineMessage tone={part.tone}>{say.said(part.text)}</InlineMessage> : <Text as="p" {...part.tone && { size: "sm", tone: "subtle" }}>{say.said(part.text)}</Text>;
    case "copy": return <Row gap={2} className="plugin-exactly"><Text mono>{say.said(part.shown ?? part.text)}</Text><CopyButton value={part.text} label={say.plugins.copy} /></Row>;
    case "field": {
      const Box = part.secret ? PasswordField : TextField;
      return <Box aria-label={say.said(part.label)} placeholder={part.hint} autoComplete="off" readOnly={part.fixed} value={written[part.id] ?? part.value ?? ""} onChange={(text: string) => write({ ...written, [part.id]: text })} />;
    }
    case "choice": return <Segmented size="sm" aria-label={say.said(part.label)} value={part.value} options={part.options.map(({ value, label }) => ({ value, label: say.said(label) }))} onChange={value => void onPress({ does: "chose" }, { [part.id]: value })} />;
    // One that has much in it is dense. At this size each square of the densest there is here is three pixels, and a phone reads it.
    case "code": return <Row justify="center"><QrCode value={part.url} label={say.said(part.label)} size={303} /></Row>;
    case "waits": return <Row gap={2} role="status"><Spinner size="sm" /><Text size="sm" tone="subtle">{say.said(part.text)}</Text></Row>;
    case "steps": return <ol className="plugin-steps">{part.steps.map((parts, at) => <li key={at}>{parts.map((one, at) => <Piece key={at} of={one} onPress={onPress} written={written} write={write} />)}</li>)}</ol>;
    case "press": return <Row><Pressed of={part.press} onPress={onPress} /></Row>;
    case "runs": return <Runs text={say.said(part.text)} />;
    // One that says more than this window knows is still of use for the rest.
    default: return null;
  }
}

/** One step. What was written goes along with what the person came for, once all of it is there. */
function Step({ of: { parts, presses }, onPress }: { of: Sheet; onPress: OnPress }) {
  const say = useSay(), [written, write] = useState<Written>({}), [busy, work] = useState(false), fields = fieldsIn(parts), all = Object.fromEntries(fields.map(({ id, value = "" }) => [id, written[id] ?? value])), main = presses.find(({ main }) => main);
  const goOn = async () => { if (!main || busy) return; work(true); try { await onPress(main, all); } finally { work(false); } };
  return <form onSubmit={event => { event.preventDefault(); void goOn(); }}><Stack gap={4}>
    {parts.map((part, at) => <Piece key={`${part.is}/${at}`} of={part} onPress={onPress} written={written} write={write} />)}
    {presses.length > 0 && <Row gap={2} justify="end">{presses.map((one, at) => one === main ? <Button key={at} type="submit" variant="solid" icon={iconOf(one.icon)} busy={busy} disabled={one.off || fields.some(({ id }) => !all[id]!.trim())}>{say.said(one.label)}</Button> : <Pressed key={at} of={one} onPress={onPress} isLoud />)}</Row>}
  </Stack></form>;
}
export function PluginSheet({ plugin, sheet }: { plugin: string; sheet: Sheet | undefined }) {
  const say = useSay(), [press, asking] = usePress(plugin);
  return <><Dialog open={!!sheet} title={sheet ? say.said(sheet.title) : ""} onOpenChange={() => void press({ does: "leave" })}>{sheet && <Step key={sheet.id} of={sheet} onPress={press} />}</Dialog>{asking}</>;
}

/** What it says below all it has set up. */
export function PluginParts({ plugin, parts }: { plugin: string; parts: readonly Part[] }) {
  const [press, asking] = usePress(plugin), [written, write] = useState<Written>({});
  return <>{parts.map((part, at) => <Piece key={`${part.is}/${at}`} of={part} onPress={press} written={written} write={write} />)}{asking}</>;
}

const Line = ({ of: row, name, onPress }: { of: Shown; name?: string | undefined; onPress: OnPress }) => {
  const say = useSay();
  return <Stack gap={3}>
    <ToolLine name={name ?? say.said(row.name)} detail={row.detail === undefined ? "" : say.said(row.detail)} actions={row.presses?.map((one, at) => <Pressed key={at} of={one} onPress={onPress} />)}>
      {row.help !== undefined && <Text as="p" size="sm" tone={row.isWrong ? "warning" : "subtle"}>{say.said(row.help)}</Text>}
    </ToolLine>
    {row.below && <div className="plugin-below"><Field label={say.said(row.below.title)} description={row.below.note === undefined ? undefined : say.said(row.below.note)} group><Stack gap={2}>
      {row.below.rows.map(one => <Line key={one.id} of={one} onPress={onPress} />)}
      {!!row.below.presses?.length && <Row gap={2}>{row.below.presses.map((one, at) => <Pressed key={at} of={one} onPress={onPress} />)}</Row>}
    </Stack></Field></div>}
  </Stack>;
};
/** What it has set up, or could. `name` stands for all of them where it is plain whose they are. */
export function PluginRows({ plugin, rows, name }: { plugin: string; rows: readonly Shown[]; name?: string }) {
  const [press, asking] = usePress(plugin);
  return <>{rows.map(row => <Line key={row.id} of={row} name={name} onPress={press} />)}{asking}</>;
}

/** The plugins that are open and have something of one companion. */
export const usePluginsOf = ({ id }: Companion) => useStore(state => state.plugins).map(one => ({ ...one, rows: one.rows.filter(({ companion }) => companion === id), sheet: one.sheet?.companion === id ? one.sheet : undefined })).filter(({ rows }) => rows.length);
/** What each of them has there, beside all else that is theirs. */
export function PluginsOf({ its }: { its: ReturnType<typeof usePluginsOf> }) {
  const say = useSay();
  return its.map(({ id: plugin, name, rows, sheet }) => <Fragment key={plugin}><PluginRows plugin={plugin} rows={rows} name={say.said(name)} /><PluginSheet plugin={plugin} sheet={sheet} /></Fragment>);
}
