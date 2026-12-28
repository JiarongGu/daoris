// The pages of the web that somebody here has open, beside the conversation, for the person to look at and to go on in. The page itself is drawn by the main
// process, over the place that is kept for it here.
import { useEffect, useMemo, useRef, useState } from "react";
import { AddressBar, BrowserTabs, BrowserWorkbench, ControlBanner } from "@daoris/ui/artifacts";
import { Button, Callout, Empty, Row, Stack } from "@daoris/ui/foundation";
import { TextField } from "@daoris/ui/forms";
import type { Page } from "../../../bridge.ts";
import { usePeople } from "../core/people.ts";
import { pagesIn, workspaceOf } from "../core/plugins.ts";
import { bridge, useStore, type Room, type Seat } from "../core/store.ts";
import { useSay } from "../core/words.ts";

const hostOf = (url: string) => { try { return new URL(url).host || url; } catch { return url; } };
const securityOf = (url: string) => /^https:/.test(url) ? "secure" as const : /^(http:\/\/(localhost|127\.|\[::1\])|about:|file:)/.test(url) ? "local" as const : /^http:/.test(url) ? "insecure" as const : undefined;

const APART = 40;
/** Where the page is drawn. That lies over all that the window draws, so it goes as soon as something of the window's is to be there, and a picture of it stands in. */
function View({ page }: { page: string }) {
  const box = useRef<HTMLDivElement>(null), [picture, take] = useState<string>();
  useEffect(() => {
    const own = box.current!;
    let frame = 0, looked = 0, was = "", stands: "clear" | "asked" | "covered" = "clear", isGone = false;
    /** Nothing lies over it at any of these points, which are closer together than anything that opens there is small. */
    const isClear = ({ x, y, width, height }: DOMRect) => {
      const across = Math.ceil(width / APART), down = Math.ceil(height / APART);
      for (let at = 0; at < across * down; at++) if (document.elementFromPoint(x + width * (at % across + 0.5) / across, y + height * (Math.floor(at / across) + 0.5) / down) !== own) return false;
      return true;
    };
    const lay = (now: number) => {
      const place = own.getBoundingClientRect(), { x, y, width, height } = place, isLaid = width > 1 && height > 1;
      if (isLaid && now - looked > 80) {
        looked = now;
        if (isClear(place)) stands = "clear";
        else if (stands === "clear") { stands = "asked"; void bridge.pages.picture(page).catch(() => undefined).then(now => { if (isGone || stands !== "asked") return; take(now); stands = "covered"; }); }
      }
      const there = isLaid && stands !== "covered" ? { x, y, width, height } : undefined, said = JSON.stringify(there) ?? "";
      if (said !== was) { was = said; bridge.pages.show(there && page, there); }
      frame = requestAnimationFrame(lay);
    };
    frame = requestAnimationFrame(lay);
    return () => { isGone = true; cancelAnimationFrame(frame); bridge.pages.show(); };
  }, [page]);
  return <div ref={box} className="pages-view" style={picture ? { backgroundImage: `url(${picture})` } : undefined} />;
}

/** The page asks something and does nothing before it is told. */
function Asked({ page: { id, asks } }: { page: Page }) {
  const say = useSay().pages, [text, write] = useState(asks!.answer), tell = (yes: boolean) => bridge.pages.act(id, { is: "answer", yes, text });
  return <Callout size="sm" icon="chat" title={say.asks(hostOf(asks!.from))} actions={<Row gap={2}>{asks!.kind !== "alert" && <Button size="sm" variant="outline" onClick={() => tell(false)}>{say.no}</Button>}<Button size="sm" variant="solid" onClick={() => tell(true)}>{say.yes}</Button></Row>}>
    <Stack gap={2}>{asks!.text}{asks!.kind === "prompt" && <TextField aria-label={asks!.text} value={text} onChange={write} />}</Stack>
  </Callout>;
}

export function Pages({ room, onStop }: { room: Room; onStop: (seat: Seat) => void }) {
  const all = useSay(), say = all.pages, people = usePeople(), known = useStore(state => state.pages), statuses = useStore(state => state.statuses), companions = useStore(state => state.companions), pages = useMemo(() => pagesIn(room, { pages: known, statuses, companions }), [room, known, statuses, companions]), [picked, pick] = useState<string>();
  // Whoever is at work is followed until the person looks at another one, and as long as that is there.
  const page = pages.find(({ id }) => id === picked) ?? pages.findLast(({ isAgentAt }) => isAgentAt) ?? pages.at(-1), at = workspaceOf(room.seats[0]!, { statuses, companions });
  const act = bridge.pages.act, open = (to: string) => { if (at) void bridge.pages.open(at, to).then(pick); }, seat = page?.isAgentAt ? room.seats.find(one => one.since !== undefined && workspaceOf(one, { statuses, companions }) === page.workspace) : undefined;
  return <BrowserWorkbench className="pages" label={say.title}
    tabs={pages.length > 0 && <BrowserTabs value={page!.id} onChange={pick} onClose={id => act(id, { is: "close" })} onAdd={() => open("about:blank")} tabs={pages.map(({ id, title, url, isLoading, isAgentAt, asks }) => ({ id, title: title || hostOf(url), address: url, loading: isLoading, controlled: isAgentAt, waiting: !!asks }))} />}
    address={<AddressBar address={page?.url === "about:blank" ? "" : page?.url ?? ""} onNavigate={to => page ? act(page.id, { is: "go", to }) : open(to)} loading={page?.isLoading} security={page && securityOf(page.url)}
      {...page && { canGoBack: page.canGoBack, canGoForward: page.canGoForward, onBack: () => act(page.id, { is: "back" }), onForward: () => act(page.id, { is: "forward" }), onReload: () => act(page.id, { is: "reload" }), onStop: () => act(page.id, { is: "stop" }), onOpenExternal: (url: string) => { window.open(url); } }} />}
    banner={page && <>
      {seat && <ControlBanner state="working" actor={{ name: people.seat(seat).name }} onStop={() => onStop(seat)} />}
      {page.asks && <Asked key={`${page.id} ${page.asks.text}`} page={page} />}
      {page.failed && !page.isLoading && <Callout size="sm" tone="warning" title={say.failed} onRetry={() => act(page.id, { is: "reload" })}>{page.failed}</Callout>}
      {page.popups.map(({ id, url }) => <Callout key={id} size="sm" icon="external" title={say.popup(hostOf(url))} actions={<Button size="sm" variant="outline" onClick={() => act(page.id, { is: "popup", id })}>{say.see}</Button>} />)}
    </>}>
    {page ? <View key={page.id} page={page.id} /> : <Empty fill icon="globe" title={say.none} description={say.noneNote} />}
  </BrowserWorkbench>;
}
