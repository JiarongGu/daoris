// A companion on the person's phone: how they stand in Telegram and Feishu, how one of the two is connected step by step by somebody who has never done it, who
// else may speak to them there, and what has to be on here for them to be heard at all.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Field, PasswordField, Segmented, Switch, TextField } from "@daoris/ui/forms";
import { Button, CopyButton, IconButton, InlineMessage, Loading, Row, Spinner, Stack, Text } from "@daoris/ui/foundation";
import { QrCode } from "@daoris/ui/identity";
import { Dialog, useConfirm } from "@daoris/ui/navigation";
import type { LarkRegion, LarkStands, PhoneApp, PhoneGuest, TelegramStands } from "@daoris/refs/orca";
import { isValidTelegramBotToken, LARK_CALLBACKS, LARK_TENANT_EVENTS, larkEndpoints, larkPermissionsImportJson } from "@daoris/refs/orca-tools";
import { useDesk } from "../core/desk.ts";
import { useKept } from "../core/kept.ts";
import { appName, ask, isReached, letIn, linksOf, strangersAt, takeOff, type PhoneLink } from "../core/phones.ts";
import { letRest, readCompanions, useStore, type Companion } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { ToolLine } from "./Habits.tsx";

const open = (url: string) => void window.open(url);
/** Looks again every so often until it is told to stop, one look after the other. */
function useLooking(look: (() => Promise<number | void>) | undefined, every = 1500) {
  const now = useRef(look), isOn = !!look;
  now.current = look;
  useEffect(() => {
    if (!isOn) return;
    let gone = false, later: ReturnType<typeof setTimeout>;
    const again = (wait: number) => { later = setTimeout(async () => { const next = await now.current?.().catch(() => {}); if (!gone) again(next ?? every); }, wait); };
    again(every);
    return () => { gone = true; clearTimeout(later); };
  }, [isOn, every]);
}

/** Something to be sent there or put in somewhere, letter by letter as it is. */
const Exactly = ({ text, shown = text, label }: { text: string; shown?: string; label: string }) => <Row gap={2} className="phone-exactly"><Text mono>{shown}</Text><CopyButton value={text} label={label} /></Row>;
const Waits = ({ children }: { children: ReactNode }) => <Row gap={2} role="status"><Spinner size="sm" /><Text size="sm" tone="subtle">{children}</Text></Row>;

/** It is there. What the person has to know from now on is said once here. */
function There({ of, app, region, name, onDone }: { of: Companion; app: PhoneApp; region?: LarkRegion | undefined; name: string; onDone: () => void }) {
  const say = useSay().phone, there = say.apps[appName(app, region)];
  return <Stack gap={4}>
    <Text as="p">{say.there(of.name, there, name)}</Text>
    <Hears />
    <Row gap={2} justify="end"><Button variant="outline" icon="external" onClick={() => open(app === "telegram" ? `https://t.me/${name.replace("@", "")}` : region === "lark" ? "https://www.larksuite.com/messenger/" : "https://www.feishu.cn/messenger/")}>{say.goThere(there)}</Button><Button variant="solid" onClick={onDone}>{say.done}</Button></Row>
  </Stack>;
}
/** Closed or asleep, nobody here hears anything. */
function Hears() {
  const all = useSay(), say = all.phone, [stays, stay] = useKept("stays");
  return <Stack gap={2}><Text as="p" size="sm" tone="subtle">{say.hears}</Text><Switch side label={all.settings.stays} description={stays ? say.stays : say.leaves} checked={stays} onChange={stay} /></Stack>;
}

type Claim = { status: "pending" | "claimed"; bot: TelegramStands; code?: string };
/** BotFather gives a key for each bot. Whoever sends the words that stand here to that bot first is the person. */
function JoinTelegram({ of, link, onDone }: { of: Companion; link?: PhoneLink | undefined; onDone: () => void }) {
  const say = useSay().phone, words = say.telegram, { go } = useDesk(), [key, write] = useState(""), [claim, tell] = useState<Claim>(), [busy, work] = useState(false), [error, fail] = useState<string>();
  // One that was connected and does not know the person yet goes on where that was left.
  const left = link?.stands === "unclaimed" ? link.id : undefined;
  useEffect(() => { if (left) void ask<Claim>("telegram", "claimState", { telegramBotId: left }).then(tell, () => {}); }, [left]);
  useLooking(claim?.status === "pending" ? async () => { const now = await ask<Claim>("telegram", "claimState", { telegramBotId: claim.bot.telegramBotId }); tell(now); if (now.status === "claimed") await readCompanions(); } : undefined);
  const join = async () => {
    if (!isValidTelegramBotToken(key)) return fail("shape");
    work(true);
    fail(undefined);
    try { tell(await ask<Claim>("telegram", "connectToken", { botId: of.id, token: key.trim(), ...link && !left && { replaceTelegramBotId: link.id } })); await readCompanions(); } catch (why) { fail((why as Error).message); } finally { work(false); }
  };
  if (left && !claim) return <Loading />;
  const name = claim && `@${claim.bot.botUsername}`;
  if (claim?.status === "claimed") return <There of={of} app="telegram" name={name!} onDone={onDone} />;
  if (claim) return <Stack gap={4}>
    <Text as="p">{words.claim(name!)}</Text>
    <Exactly text={claim.code!} label={say.copy} />
    <Text as="p" size="sm" tone="subtle">{words.claimNote}</Text>
    <Row gap={2} justify="between"><Waits>{say.waits}</Waits><Button variant="outline" icon="external" onClick={() => open(`https://t.me/${claim.bot.botUsername}`)}>{say.goThere(name!)}</Button></Row>
  </Stack>;
  return <form onSubmit={event => { event.preventDefault(); void join(); }}><Stack gap={4}>
    <ol className="phone-steps">
      <li><Text as="p">{words.father}</Text><Button size="sm" variant="outline" icon="external" onClick={() => open("https://t.me/BotFather")}>{words.openFather}</Button></li>
      {link ? <li><Text as="p">{words.newKey(link.name)}</Text><Exactly text="/revoke" label={say.copy} /></li> : <>
        <li><Text as="p">{words.newBot}</Text><Exactly text="/newbot" label={say.copy} /></li>
        <li><Text as="p">{words.names(of.name)}</Text><Exactly text={handleFor(of)} label={say.copy} /></li>
      </>}
      <li><Text as="p">{words.key}</Text><PasswordField aria-label={words.keyLabel} placeholder="123456789:AAF…" autoComplete="off" value={key} onChange={key => { write(key); fail(undefined); }} /></li>
    </ol>
    {error !== undefined && <InlineMessage tone="danger">{words.troubles[error] ?? words.troubles.connect_failed}{!words.troubles[error] || error === "connect_failed" ? <> <Button size="xs" variant="ghost" onClick={() => go({ to: "settings", section: "general" })}>{say.toProxy}</Button></> : null}</InlineMessage>}
    <Text as="p" size="sm" tone="subtle">{words.keyNote}</Text>
    <Row justify="end"><Button type="submit" variant="solid" busy={busy} disabled={!key.trim()}>{say.join}</Button></Row>
  </Stack></form>;
}
/** Telegram takes only plain letters, wants `bot` at the end, and has most of the short names taken. */
const handleFor = ({ id, name }: Companion) => `${name.toLowerCase().replace(/[^a-z0-9]/g, "") || "my"}_${id.replace(/[^a-z0-9]/gi, "").slice(0, 6).toLowerCase()}_bot`;

type Scan = { sessionId: string; verificationUriComplete: string; intervalSec: number };
type Scanned = { status: "pending" | "domain_switched"; nextIntervalSec: number } | { status: "connected" | "pending_admin" | "pending_enable"; app: LarkStands } | { status: "expired" | "denied" } | { status: "error"; error: string };
/** Feishu makes the application itself once the code is scanned. */
function ScanFeishu({ of, onApp, onOwn }: { of: Companion; onApp: (app: LarkStands) => void; onOwn: () => void }) {
  const say = useSay().phone, words = say.feishu, [scan, begin] = useState<Scan>(), [over, end] = useState<string>(), [turn, again] = useState(0);
  useEffect(() => {
    let mine: Scan | undefined, gone = false;
    const leave = (one: Scan) => void ask("lark", "cancelQr", { sessionId: one.sessionId }).catch(() => {});
    begin(undefined);
    end(undefined);
    ask<Scan>("lark", "startQr", { botId: of.id, region: "feishu" }).then(one => { if (gone) return leave(one); begin(mine = one); }, () => { if (!gone) end("network_error"); });
    return () => { gone = true; if (mine) leave(mine); };
  }, [of.id, turn]);
  useLooking(scan && !over ? async () => {
    const now = await ask<Scanned>("lark", "pollQr", { sessionId: scan.sessionId });
    if ("app" in now) { await readCompanions(); return onApp(now.app); }
    if ("nextIntervalSec" in now) return now.nextIntervalSec * 1000;
    end(now.status === "error" ? now.error : now.status);
  } : undefined);
  // All that it may do there is in the code, which makes it a dense one. At this size each of its squares is three pixels, and a phone reads it.
  return <Stack gap={4}>
    <Text as="p">{words.scan(of.name)}</Text>
    <Row justify="center">{over ? <InlineMessage tone={over === "expired" ? "warning" : "danger"}>{words.troubles[over] ?? words.troubles.other}</InlineMessage> : scan ? <QrCode value={scan.verificationUriComplete} label={words.code} size={303} /> : <Loading />}</Row>
    <Row gap={2} justify="between">
      {over ? <Button variant="solid" icon="refresh" onClick={() => again(turn + 1)}>{words.anew}</Button> : <Waits>{words.waits}</Waits>}
      <Row gap={1}><Button variant="ghost" onClick={onOwn}>{words.own}</Button>{scan && !over && <Button variant="outline" icon="external" onClick={() => open(scan.verificationUriComplete)}>{words.browser}</Button>}</Row>
    </Row>
  </Stack>;
}
/** An application that the person makes themselves, which Lark outside of China needs. What is left to be set there comes after the key was taken. */
function MakeFeishu({ of, region, link, onApp }: { of: Companion; region: LarkRegion; link?: PhoneLink | undefined; onApp: (app: LarkStands) => void }) {
  const say = useSay().phone, words = say.feishu, { consoleUrl } = larkEndpoints(region), [id, name] = useState(link?.id ?? ""), [secret, write] = useState(""), [made, make] = useState<{ app: LarkStands; since: number }>(), [busy, work] = useState(false), [error, fail] = useState<string>();
  useLooking(made ? async () => {
    const { app: { appId, ownerOpenId }, since } = made, { paired } = ownerOpenId ? { paired: false } : await ask<{ paired: boolean }>("lark", "completePairing", { appId });
    const now = (await ask<{ apps: LarkStands[] }>("lark", "state")).apps.find(one => one.appId === appId);
    if (!now) return;
    // Until it has heard something nobody can say that all of it was set.
    if (paired || ownerOpenId && (now.lastInboundMessageAt ?? 0) >= since) { await readCompanions(); return onApp(now); }
    make({ since, app: { ...now, ownerOpenId } });
  } : undefined);
  const join = async () => {
    work(true);
    fail(undefined);
    try {
      const told = await ask<{ status: string; app: LarkStands; error?: string }>("lark", "connectManual", { botId: of.id, region, appId: id.trim(), appSecret: secret.trim(), ...link && { replaceAppId: link.id } });
      if (told.status === "auth_error") return fail(told.error);
      await readCompanions();
      // Its secret was only another one, and all else is set there already.
      if (link) onApp(told.app); else make({ app: told.app, since: Date.now() });
    } catch (why) { fail((why as Error).message); } finally { work(false); }
  };
  if (made) return <Stack gap={4}>
    <Text as="p">{words.rest}</Text>
    <ol className="phone-steps">
      <li><Text as="p">{words.events}</Text></li>
      <li><Text as="p">{words.addEvent}</Text><Exactly text={LARK_TENANT_EVENTS[0]!} label={say.copy} /></li>
      <li><Text as="p">{words.callbacks}</Text><Exactly text={LARK_CALLBACKS[0]!} label={say.copy} /></li>
      <li><Text as="p">{words.release}</Text></li>
      <li><Text as="p">{made.app.ownerOpenId ? words.tryIt(made.app.botName ?? of.name) : words.claim(made.app.botName ?? of.name)}</Text>{!made.app.ownerOpenId && made.app.pairingCode && <Exactly text={`pair ${made.app.pairingCode}`} label={say.copy} />}</li>
    </ol>
    <Row gap={2} justify="between"><Waits>{say.waits}</Waits><Button variant="outline" icon="external" onClick={() => open(`${consoleUrl}/${made.app.appId}`)}>{words.console}</Button></Row>
  </Stack>;
  return <form onSubmit={event => { event.preventDefault(); void join(); }}><Stack gap={4}>
    <ol className="phone-steps">
      <li><Text as="p">{link ? words.newSecret : words.make(of.name)}</Text><Button size="sm" variant="outline" icon="external" onClick={() => open(link ? `${consoleUrl}/${link.id}` : consoleUrl)}>{words.console}</Button></li>
      {!link && <li><Text as="p">{words.allow}</Text><Exactly text={larkPermissionsImportJson()} shown={words.permissions} label={say.copy} /></li>}
      <li><Text as="p">{words.keys}</Text><Stack gap={2}><TextField aria-label="App ID" placeholder="cli_…" autoComplete="off" readOnly={!!link} value={id} onChange={id => { name(id); fail(undefined); }} /><PasswordField aria-label="App Secret" placeholder="App Secret" autoComplete="off" value={secret} onChange={secret => { write(secret); fail(undefined); }} /></Stack></li>
    </ol>
    {error !== undefined && <InlineMessage tone="danger">{words.troubles[error] ?? words.troubles.other}</InlineMessage>}
    <Row justify="end"><Button type="submit" variant="solid" busy={busy} disabled={!id.trim() || !secret.trim()}>{say.join}</Button></Row>
  </Stack></form>;
}
const adminPage = (region: LarkRegion | undefined, id: string) => `${region === "lark" ? "https://www.larksuite.com" : "https://feishu.cn"}/admin/app/${encodeURIComponent(id)}`;
function JoinFeishu({ of, link, onDone }: { of: Companion; link?: PhoneLink | undefined; onDone: () => void }) {
  const say = useSay().phone, words = say.feishu, [region, choose] = useState<LarkRegion>(link?.region ?? "feishu"), [own, make] = useState(!!link), [app, tell] = useState<LarkStands>();
  if (app && (app.appEnabled === false || app.groupMsgStatus === "pending_admin")) return <Stack gap={4}><Text as="p">{words.admin}</Text><Exactly text={adminPage(app.region, app.appId)} label={say.copy} /><There of={of} app="lark" region={app.region} name={app.botName ?? of.name} onDone={onDone} /></Stack>;
  if (app) return <There of={of} app="lark" region={app.region} name={app.botName ?? of.name} onDone={onDone} />;
  return <Stack gap={4}>
    {!link && <Segmented size="sm" aria-label={words.which} value={region} onChange={region => { choose(region); make(region === "lark"); }} options={[{ value: "feishu", label: say.apps.feishu }, { value: "lark", label: words.abroad }]} />}
    {!link && region === "lark" && <Text as="p" size="sm" tone="subtle">{words.abroadNote}</Text>}
    {own || region === "lark" ? <MakeFeishu key={region} of={of} region={region} link={link} onApp={tell} /> : <ScanFeishu of={of} onApp={tell} onOwn={() => make(true)} />}
  </Stack>;
}

/** Whoever is let in has the companion do things on this computer as the person has. */
function Guests({ of, links }: { of: Companion; links: readonly PhoneLink[] }) {
  const say = useSay().phone, [sure, asking] = useConfirm(), [found, tell] = useState<PhoneGuest[]>(), [error, fail] = useState<string>();
  const look = async () => { try { tell((await Promise.all(links.map(strangersAt))).flat()); } catch (why) { fail((why as Error).message); } };
  const change = async (guests: readonly PhoneGuest[]) => { await letIn(of, guests); await readCompanions(); };
  const take = async (guest: PhoneGuest) => { if (!await sure({ title: say.askIn(guest.name, of.name), description: say.askInNote(guest.name), confirmLabel: say.letIn })) return; await change([...of.guests, guest]); tell(found => found?.filter(one => one !== guest)); };
  return <Field label={say.guests} description={say.guestsNote(of.name)} group><Stack gap={2}>
    {of.guests.map(guest => <ToolLine key={`${guest.workspaceId}/${guest.id}`} name={guest.name} detail={say.apps[appName(guest.source ?? "", links.find(({ id }) => id === guest.workspaceId)?.region)]} actions={<IconButton size="sm" icon="trash" label={say.drop(guest.name, of.name)} action={() => change(of.guests.filter(one => one !== guest))} />} />)}
    {found?.map(guest => <ToolLine key={`${guest.workspaceId}/${guest.id}`} name={guest.name} detail={say.apps[appName(guest.source!)]} actions={<Button size="sm" variant="outline" action={() => take(guest)}>{say.letIn}</Button>} />)}
    {found?.length === 0 && <Text as="p" size="sm" tone="subtle">{say.nobody}</Text>}
    {error && <InlineMessage tone="danger">{error}</InlineMessage>}
    {asking}
    <Row><Button size="sm" variant="ghost" icon={found ? "refresh" : "plus"} action={look}>{found ? say.lookAgain : say.askSomebody}</Button></Row>
  </Stack></Field>;
}

export function Phone({ of }: { of: Companion }) {
  const all = useSay(), say = all.phone, phones = useStore(state => state.phones), links = linksOf(of, phones), [joining, join] = useState<{ app: PhoneApp; link?: PhoneLink }>(), [sure, asking] = useConfirm(), socks = useStore(state => /^socks/.test(state.settings?.proxy ?? "")), done = () => { join(undefined); void readCompanions(); };
  const act = (link: PhoneLink): ReactNode => {
    const { app, id, stands } = link, newKey = <Button size="sm" variant="outline" icon="key" onClick={() => join({ app, link })}>{say.newKey}</Button>;
    // Feishu's comes back by itself. Telegram's stays away once somebody else has its key, and a new one leaves that one out.
    if (app === "telegram" && (stands === "lost" || stands === "elsewhere")) return <>{stands === "elsewhere" && newKey}<Button size="sm" variant="outline" icon="refresh" action={async () => { await ask(app, "retry", { telegramBotId: id }); await readCompanions(); }}>{say.retry}</Button></>;
    if (stands === "refused" || stands === "unread") return newKey;
    if (stands === "unclaimed") return <Button size="sm" variant="outline" onClick={() => join({ app, link })}>{say.finish}</Button>;
    if (stands === "admin" || stands === "mute") return <><CopyButton value={adminPage(link.region, id)} variant="ghost">{say.forAdmin}</CopyButton><Button size="sm" variant="outline" icon="refresh" action={async () => { await ask(app, "checkApproval", { appId: id }); await readCompanions(); }}>{say.check}</Button></>;
    if (app === "telegram" && link.isShut) return <Button size="sm" variant="outline" icon="refresh" action={async () => { await ask(app, "checkPrivacy", { telegramBotId: id }); await readCompanions(); }}>{say.check}</Button>;
    return null;
  };
  return <><Field label={say.title} description={say.note(of.name)} group><Stack gap={3}>
    {links.map(link => <ToolLine key={link.id} name={`${say.apps[appName(link.app, link.region)]} · ${link.name}`} detail={[say.stands[link.stands], link.owner && link.stands === "on" && say.knows(link.owner)].filter(Boolean).join(" · ")}
      actions={<>{act(link)}<IconButton size="sm" icon="trash" label={say.off(link.name)} action={async () => { if (await sure({ tone: "danger", title: say.askOff(link.name), description: say.offNote, confirmLabel: say.take })) { await takeOff(link); await readCompanions(); } }} /></>}>
      {(say.help[link.stands] || link.isShut) && <Text as="p" size="sm" tone={link.stands === "on" ? "subtle" : "warning"}>{say.help[link.stands] ?? say.shut(link.name)}</Text>}</ToolLine>)}
    <Row gap={2}>{(["telegram", "lark"] as const).filter(app => !links.some(link => link.app === app)).map(app => <Button key={app} size="sm" variant="outline" icon="phone" disabled={of.rests} onClick={() => join({ app })}>{say.connect(say.apps[appName(app)])}</Button>)}</Row>
    {of.rests && <InlineMessage tone="warning">{say.rests(of.name)} <Button size="xs" variant="ghost" action={() => letRest(of.id, false)}>{all.members.wake}</Button></InlineMessage>}
    {links.length > 0 && <Hears />}
    {links.length > 0 && socks && <InlineMessage tone="warning">{say.socks}</InlineMessage>}
    {asking}
    <Dialog open={!!joining} title={joining ? say.connect(say.apps[appName(joining.app, joining.link?.region)]) : ""} onOpenChange={done}>{joining && (joining.app === "telegram" ? <JoinTelegram of={of} link={joining.link} onDone={done} /> : <JoinFeishu of={of} link={joining.link} onDone={done} />)}</Dialog>
  </Stack></Field>{isReached(of) && <Guests of={of} links={links} />}</>;
}
