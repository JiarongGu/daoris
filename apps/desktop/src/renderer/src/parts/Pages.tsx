// The pages of the web that somebody here has open, beside the conversation, for the person to look at and to go on in. The page itself is drawn by the main
// process, over the place that is kept for it here.
import { useEffect, useMemo, useRef, useState } from "react";
import { AddressBar, BrowserTabs, BrowserWorkbench, ControlBanner } from "@daoris/ui/artifacts";
import { Banner, Button, Empty, IconButton, Stack } from "@daoris/ui/foundation";
import { TextField } from "@daoris/ui/forms";
import type { Page } from "../../../bridge.ts";
import { usePeople } from "../core/people.ts";
import { pagesIn, workspaceOf } from "../core/plugins.ts";
import { bridge, useStore, type Room, type Seat } from "../core/store.ts";
import { useSay } from "../core/words.ts";

const hostOf = (url: string) => { try { return new URL(url).host || url; } catch { return url; } };
const securityOf = (url: string) => /^https:/.test(url) ? "secure" as const : /^(http:\/\/(localhost|127\.|\[::1\])|about:|file:)/.test(url) ? "local" as const : /^http:/.test(url) ? "insecure" as const : undefined;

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
function Asked({ page: { id, asks } }: { page: Page }) {
  const say = useSay().pages, [text, write] = useState(asks!.answer), tell = (yes: boolean) => bridge.pages.act(id, { is: "answer", yes, text });
  return <Banner tone="neutral" icon="chat" actions={<>{asks!.kind !== "alert" && <Button size="xs" onClick={() => tell(false)}>{say.no}</Button>}<Button size="xs" variant="solid" onClick={() => tell(true)}>{say.yes}</Button></>}>
    <Stack gap={1}>{say.asks(hostOf(asks!.from), asks!.text)}{asks!.kind === "prompt" && <TextField aria-label={asks!.text} value={text} onChange={write} />}</Stack>
  </Banner>;
}

export function Pages({ room, onStop, onBack, onClose }: { room: Room; onStop: (seat: Seat) => void; onBack: () => void; onClose: () => void }) {
  const all = useSay(), say = all.pages, people = usePeople(), known = useStore(state => state.pages), statuses = useStore(state => state.statuses), companions = useStore(state => state.companions), pages = useMemo(() => pagesIn(room, { pages: known, statuses, companions }), [room, known, statuses, companions]), [picked, pick] = useState<string>();
  // Whoever is at work is followed until the person looks at another one, and as long as that is there.
  const page = pages.find(({ id }) => id === picked) ?? pages.findLast(({ isAgentAt }) => isAgentAt) ?? pages.at(-1), at = workspaceOf(room.seats[0]!, { statuses, companions });
  const act = bridge.pages.act, open = (to: string) => { if (at) void bridge.pages.open(at, to).then(pick); }, atWork = (one: Page) => one.isAgentAt ? room.seats.find(seat => seat.since !== undefined && workspaceOf(seat, { statuses, companions }) === one.workspace) : undefined, seat = page && atWork(page);
  return <BrowserWorkbench className="pages" label={say.title}
    tabs={<BrowserTabs value={page?.id ?? ""} start={<IconButton size="sm" icon="chevronLeft" label={say.back} onClick={onBack} />} end={<IconButton size="sm" icon="close" label={all.talk.closeBeside} onClick={onClose} />} onChange={pick} onClose={id => act(id, { is: "close" })} onAdd={() => open("about:blank")} tabs={pages.map(one => ({ id: one.id, title: one.title || hostOf(one.url), address: one.url, loading: one.isLoading, controlled: !!atWork(one), waiting: !!one.asks }))} />}
    address={<AddressBar address={page?.url === "about:blank" ? "" : page?.url ?? ""} onNavigate={to => page ? act(page.id, { is: "go", to }) : open(to)} loading={page?.isLoading} security={page && securityOf(page.url)} tools={seat && <ControlBanner layout="inline" state="working" actor={{ name: people.seat(seat).name }} onStop={() => onStop(seat)} />}
      {...page && { canGoBack: page.canGoBack, canGoForward: page.canGoForward, onBack: () => act(page.id, { is: "back" }), onForward: () => act(page.id, { is: "forward" }), onReload: () => act(page.id, { is: "reload" }), onStop: () => act(page.id, { is: "stop" }), onOpenExternal: (url: string) => { window.open(url); } }} />}
    banner={page && <>
      {page.asks && <Asked key={`${page.id} ${page.asks.text}`} page={page} />}
      {page.failed && !page.isLoading && <Banner tone="warning" actions={<Button size="xs" onClick={() => act(page.id, { is: "reload" })}>{say.again}</Button>}>{say.failed(page.failed)}</Banner>}
      {page.popups.map(({ id, url }) => <Banner key={id} tone="neutral" icon="external" actions={<Button size="xs" onClick={() => act(page.id, { is: "popup", id })}>{say.see}</Button>}>{say.popup(hostOf(url))}</Banner>)}
    </>}>
    {page ? <View key={page.id} page={page.id} /> : <Empty fill icon="globe" title={say.none} description={say.noneNote} />}
  </BrowserWorkbench>;
}
