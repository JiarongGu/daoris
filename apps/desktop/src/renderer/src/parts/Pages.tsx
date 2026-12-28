// The pages of the web that somebody here has open, beside the conversation, for the person to look at and to go on in. The page itself is drawn by the main
// process, over the place that is kept for it here.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AddressBar, BrowserTabs, BrowserWorkbench, ControlBanner } from "@daoris/ui/artifacts";
import { Banner, Button, Empty, IconButton, Stack } from "@daoris/ui/foundation";
import { Checkbox, TextField } from "@daoris/ui/forms";
import { formatBytes } from "@daoris/ui/files";
import { useWorkspace } from "@daoris/ui/navigation";
import { useOutputs } from "@daoris/ui/outputs";
import { canOpen, type Download, type Question } from "../../../bridge.ts";
import { useDesk } from "../core/desk.ts";
import { usePeople } from "../core/people.ts";
import { pagesIn, workspaceOf } from "../core/plugins.ts";
import { bridge, lookAtPages, useStore, type Room, type Seat } from "../core/store.ts";
import { useSay, type Say } from "../core/words.ts";

const hostOf = (url: string) => { try { return new URL(url).host || url; } catch { return url; } };

/** Brings the person to the pages of a conversation, wherever they are. */
export function useToPages(): (room: string) => void {
  const { go } = useDesk(), { inspector } = useWorkspace()!, { place } = useOutputs();
  return useCallback(room => { place("closed"); lookAtPages(room); inspector.setOpen(true); go({ to: "room", room }); }, [go, inspector, place]);
}

/** What a page asks, in a sentence. */
export function askedBy({ kind, details }: Question, { site: words, pages: say }: Say): string {
  switch (kind) {
    case "javascript-dialog": return say.asks(details.origin ?? words.unknown, details.message);
    case "site-permission": return words.allowSite(details.origin, details.permissions.map(name => words.permissions[name] ?? name).join(", "));
    case "http-auth": return words.signIn(details.origin, details.retry);
    case "external-app": return words.external(details.origin ?? words.unknown, details.appName || details.scheme);
    case "cookie-import": return words.cookies(details.sourceLabel, details.sites.join(", "), details.moreSiteCount ?? 0);
  }
}

const APART = 40;
/** Where the page is drawn. That lies over all that the window draws, so it goes as soon as something of the window's is to be there, or its edge is pulled, and a
 *  picture of it stands in. */
function View({ page }: { page: string }) {
  const box = useRef<HTMLDivElement>(null), [picture, take] = useState<{ image: string; size: string }>();
  useEffect(() => {
    const own = box.current!;
    let frame = 0, looked = 0, was = "", before = "", isSettled = false, stands: "clear" | "asked" | "covered" = "clear", isGone = false;
    /** Nothing lies over it at any of these points, which are closer together than anything that opens there is small. */
    const isClear = ({ x, y, width, height }: DOMRect) => {
      if (document.documentElement.dataset.duDrag) return false;
      const across = Math.ceil(width / APART), down = Math.ceil(height / APART);
      for (let at = 0; at < across * down; at++) if (document.elementFromPoint(x + width * (at % across + 0.5) / across, y + height * (Math.floor(at / across) + 0.5) / down) !== own) return false;
      return true;
    };
    const lay = (now: number) => {
      const place = own.getBoundingClientRect(), { x, y, width, height } = place, isLaid = width > 1 && height > 1;
      if (isLaid && now - looked > 80) {
        looked = now;
        // The side may still be on its way in. A page is not to be laid out anew for every step of that.
        const here = `${x} ${width} ${height}`;
        isSettled ||= here === before;
        before = here;
        if (isClear(place)) stands = "clear";
        else if (stands === "clear") { stands = "asked"; void bridge.pages.picture(page).catch(() => undefined).then(now => { if (isGone || stands !== "asked") return; take(now ? { image: `url(${now})`, size: `${width}px ${height}px` } : undefined); stands = "covered"; }); }
      }
      const there = isLaid && isSettled && stands !== "covered" ? { x, y, width, height } : undefined, said = JSON.stringify(there) ?? "";
      if (said !== was) { was = said; bridge.pages.show(there && page, there); }
      frame = requestAnimationFrame(lay);
    };
    frame = requestAnimationFrame(lay);
    return () => { isGone = true; cancelAnimationFrame(frame); bridge.pages.show(); };
  }, [page]);
  return <div ref={box} className="pages-view" style={picture && { backgroundImage: picture.image, backgroundSize: picture.size }} />;
}

/** The page asks something and does nothing before it is told. */
function Asked({ question }: { question: Question }) {
  const all = useSay(), { pages: say, site: words } = all, asks = askedBy(question, all);
  const [text, write] = useState(question.kind === "javascript-dialog" ? question.details.defaultPromptText : ""), [password, enter] = useState(""), [always, remember] = useState(false);
  const tell = (answer: unknown) => bridge.pages.act(question.browserPageId, { is: "answer", requestId: question.requestId, answer });
  const { kind, details } = question;
  let body, yes: unknown, no: unknown = null;
  switch (kind) {
    case "javascript-dialog":
      body = <Stack gap={1}>{asks}{details.type === "prompt" && <TextField aria-label={details.message} value={text} onChange={write} />}</Stack>;
      yes = { accept: true, promptText: text };
      no = { accept: false, promptText: "" };
      break;
    case "site-permission":
      body = asks;
      yes = "allow";
      no = "block";
      break;
    case "http-auth":
      body = <Stack gap={1}>{asks}
        <TextField aria-label={words.user} placeholder={words.user} value={text} onChange={write} />
        <TextField type="password" aria-label={words.password} placeholder={words.password} value={password} onChange={enter} />
      </Stack>;
      yes = { username: text, password };
      break;
    case "external-app":
      body = <Stack gap={1}>{asks}
        {details.rememberSite && <Checkbox label={words.always(details.rememberSite)} checked={always} onChange={remember} />}</Stack>;
      yes = always ? "always" : true;
      break;
    case "cookie-import":
      body = asks;
      yes = "allow";
      no = "deny";
      break;
  }
  return <Banner tone="neutral" icon="chat" actions={<>
    {kind === "site-permission" && <Button size="xs" onClick={() => tell(null)}>{say.no}</Button>}
    {(kind !== "javascript-dialog" || details.type !== "alert") && <Button size="xs" onClick={() => tell(no)}>{kind === "site-permission" ? words.block : say.no}</Button>}
    <Button size="xs" variant="solid" onClick={() => tell(yes)}>{kind === "site-permission" ? words.allow : say.yes}</Button>
  </>}>{body}</Banner>;
}

/** What a page has saved on this computer. Once that is over it says where it is, or that nothing came of it, until the person puts it away. */
function Saved({ page, of: { downloadId: id, filename, receivedBytes, totalBytes, status, savePath, error } }: { page: string; of: Download }) {
  const say = useSay().site, act = (is: "cancelDownload" | "dismissDownload") => bridge.pages.act(page, { is, id }), dismiss = () => act("dismissDownload");
  if (status === "completed") return <Banner tone="success" onDismiss={dismiss} title={savePath ?? undefined} actions={savePath && <>
    {canOpen(savePath) && <Button size="xs" onClick={() => void bridge.open(savePath)}>{say.open}</Button>}<Button size="xs" onClick={() => bridge.reveal(savePath)}>{say.reveal}</Button>
  </>}>{say.saved(filename, savePath?.slice(0, -filename.length - 1) ?? "")}</Banner>;
  if (status !== "downloading") return <Banner tone={status === "failed" ? "warning" : "neutral"} onDismiss={dismiss} title={error ?? undefined}>{status === "failed" ? say.unsaved(filename) : say.canceled(filename)}</Banner>;
  return <Banner tone="neutral" icon="download" actions={<Button size="xs" onClick={() => act("cancelDownload")}>{say.cancelDownload}</Button>}>{filename} · {formatBytes(receivedBytes ?? 0)}{totalBytes ? ` / ${formatBytes(totalBytes)}` : ""}</Banner>;
}

export function Pages({ room, onStop, onBack, onClose }: { room: Room; onStop: (room: Room, seat: Seat) => void; onBack: () => void; onClose: () => void }) {
  const all = useSay(), say = all.pages, people = usePeople(), known = useStore(state => state.pages), statuses = useStore(state => state.statuses), companions = useStore(state => state.companions), pages = useMemo(() => pagesIn(room, { pages: known, statuses, companions }), [room, known, statuses, companions]), [picked, pick] = useState<string>();
  // One that asks something comes first. Whoever is at work is followed until the person looks at another one, and as long as that is there.
  const page = pages.find(({ id }) => id === picked) ?? pages.find(({ questions }) => questions?.length) ?? pages.findLast(({ isAgentAt }) => isAgentAt) ?? pages.at(-1), at = workspaceOf(room.seats[0]!, { statuses, companions });
  const act = bridge.pages.act, open = (to: string) => { if (at) void bridge.pages.open(at, to).then(pick, () => {}); };
  const owner = useStore(state => page?.session ? state.rooms.find(one => one.seats.some(seat => seat.session === page.session)) : undefined);
  const seat = owner?.seats.find(one => one.session === page?.session && one.since !== undefined);
  return <BrowserWorkbench className="pages" label={say.title}
    tabs={<BrowserTabs value={page?.id ?? ""} start={<IconButton size="sm" icon="chevronLeft" label={say.back} onClick={onBack} />} end={<IconButton size="sm" icon="close" label={all.talk.closeBeside} onClick={onClose} />} onChange={pick} onClose={id => act(id, { is: "close" })} onAdd={() => open("about:blank")} tabs={pages.map(one => ({ id: one.id, title: one.title || hostOf(one.url), address: one.url, loading: one.isLoading, controlled: one.isAgentAt, waiting: !!one.questions?.length }))} />}
    address={<AddressBar address={page?.url === "about:blank" ? "" : page?.url ?? ""} onNavigate={to => page ? act(page.id, { is: "go", to }) : open(to)} loading={page?.isLoading} security={page?.security} tools={owner && seat && <ControlBanner layout="inline" state="working" actor={{ name: people.seat(seat).name }} onStop={() => onStop(owner, seat)} />}
      {...page && { canGoBack: page.canGoBack, canGoForward: page.canGoForward, onBack: () => act(page.id, { is: "back" }), onForward: () => act(page.id, { is: "forward" }), onReload: () => act(page.id, { is: "reload" }), onStop: () => act(page.id, { is: "stop" }), onOpenExternal: (url: string) => { window.open(url); } }} />}
    banner={page && <>
      {page.questions?.map(one => <Asked key={one.requestId} question={one} />)}
      {page.downloads?.map(one => <Saved key={one.downloadId} page={page.id} of={one} />)}
      {page.failed && !page.isLoading && <Banner tone="warning" actions={<Button size="xs" onClick={() => act(page.id, { is: "reload" })}>{say.again}</Button>}>{say.failed(page.failed)}</Banner>}
      {page.popups.map(({ id, url }) => <Banner key={id} tone="neutral" icon="external" actions={<Button size="xs" onClick={() => act(page.id, { is: "popup", id })}>{say.see}</Button>}>{say.popup(hostOf(url))}</Banner>)}
    </>}>
    {page ? <View key={page.id} page={page.id} /> : <Empty fill icon="globe" title={say.none} description={say.noneNote} />}
  </BrowserWorkbench>;
}
