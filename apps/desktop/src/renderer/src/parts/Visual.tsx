// A page that an agent drew, in the middle of its answer. Its scripts run as soon as it is come to, in a frame of its own that has nothing of this window, asks
// nobody for anything but the few places that scripts are had from, and goes nowhere. The document that keeps it so is Orca's, and so is what the main process
// does about its frame.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MessageProse } from "@daoris/ui/conversation";
import { IconButton, Loading, Text, useTheme } from "@daoris/ui/foundation";
import { buildNativeChatVisualDocument, createNativeChatVisualHeightGovernor, NATIVE_CHAT_VISUAL_FRAME_NAME_PREFIX, NATIVE_CHAT_VISUAL_MAX_PER_MESSAGE, NATIVE_CHAT_VISUAL_PONG_TIMEOUT_MS, nativeChatVisualPingMessage, nativeChatVisualThemeMessage, newNativeChatVisualChannel, readNativeChatVisualFrameMessage, readNativeChatVisualPong, type VisualPage, type VisualTheme } from "@daoris/refs/orca-tools";
import { bridge } from "../core/store.ts";
import { piecesOf, readPage, seenPage, type Visual } from "../core/visuals.ts";
import { useSay } from "../core/words.ts";

/** What a page is told of how things look here, by the names Orca gives that. */
const colours = {
  "--background": "bg", "--foreground": "ink", "--card": "surface", "--card-foreground": "ink", "--popover": "raised", "--popover-foreground": "ink", "--primary": "accent", "--primary-foreground": "on-accent", "--secondary": "raised", "--secondary-foreground": "ink",
  "--muted": "hover", "--muted-foreground": "subtle", "--accent": "accent-soft", "--accent-foreground": "accent-ink", "--destructive": "danger", "--destructive-foreground": "on-danger", "--border": "line", "--input": "line-strong", "--ring": "accent",
  "--chart-1": "accent", "--chart-2": "hue-4", "--chart-3": "hue-1", "--chart-4": "hue-6", "--chart-5": "hue-2",
};
/** A colour is worked out here: over there none of what it is made of is known. */
function themeAt(element: Element): VisualTheme {
  const probe = element.appendChild(document.createElement("span")), tokens: Record<string, string> = {}, style = getComputedStyle(element);
  for (const [name, own] of Object.entries(colours)) { probe.style.color = `var(--du-${own})`; tokens[name] = getComputedStyle(probe).color; }
  probe.remove();
  return { colorScheme: style.colorScheme.includes("dark") ? "dark" : "light", tokens: { ...tokens, "--radius": style.getPropertyValue("--du-radius").trim(), "--font-sans": style.fontFamily, "--font-mono": style.getPropertyValue("--du-font-mono").trim() } };
}

/** How high each was the last time, so that what stands below does not jump as it comes again. */
const heights = new Map<string, number>(), RESERVED = 160;
/** A press on the page lets one address be opened, and not several. */
const BETWEEN_LINKS = 5000;

function Frame({ page: { html, revision, hasLocalImages, staticLinks }, title, theme, onGone }: { page: VisualPage; title: string; theme: VisualTheme; onGone: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null), [height, grow] = useState(heights.get(revision) ?? RESERVED), loads = useRef(0), unanswered = useRef<{ id: number; timer: ReturnType<typeof setTimeout> }>(undefined), now = useRef(theme);
  // Pictures of this computer are in some. Those reach nobody at all, and none of their own scripts run.
  const isApart = hasLocalImages !== false, built = useMemo(() => { const channel = newNativeChatVisualChannel(); return { channel, document: buildNativeChatVisualDocument({ html, channel, theme: now.current, allowExternalOrigins: !isApart }) }; }, [html, isApart]);
  const post = (message: object) => frame.current?.contentWindow?.postMessage(message, "*");
  useLayoutEffect(() => {
    const governor = createNativeChatVisualHeightGovernor();
    let later: ReturnType<typeof setTimeout> | undefined, told = 0, last = -Infinity;
    loads.current = 0;
    const settle = () => {
      later = undefined;
      const how = governor.decide(told, performance.now());
      if (how.kind === "apply") { heights.set(revision, how.height); grow(how.height); } else if (how.kind === "defer") later = setTimeout(settle, how.retryInMs);
    };
    const hear = ({ source, data }: MessageEvent) => {
      if (!frame.current || source !== frame.current.contentWindow) return;
      const pong = readNativeChatVisualPong(data, built.channel);
      if (pong !== null) { if (pong === unanswered.current?.id) { clearTimeout(unanswered.current.timer); unanswered.current = undefined; } return; }
      const said = readNativeChatVisualFrameMessage(data, built.channel);
      if (said?.kind === "size") { told = said.height; if (!later) settle(); }
      if (said?.kind !== "open-link" || isApart && !staticLinks.has(said.url)) return;
      // Only right after a press on this very page, which cannot be told apart from its own doing any closer.
      if (document.activeElement !== frame.current || !navigator.userActivation.isActive || performance.now() - last < BETWEEN_LINKS) return;
      last = performance.now();
      window.open(said.url);
    };
    window.addEventListener("message", hear);
    return () => { window.removeEventListener("message", hear); clearTimeout(later); clearTimeout(unanswered.current?.timer); unanswered.current = undefined; };
  }, [built, revision, isApart, staticLinks]);
  useEffect(() => { now.current = theme; if (loads.current) post(nativeChatVisualThemeMessage(theme, built.channel)); }, [theme, built]);
  const loaded = () => {
    // It was loaded again, and may not be that page any more. One that does not answer is taken away.
    if (++loads.current > 1) { clearTimeout(unanswered.current?.timer); unanswered.current = { id: loads.current, timer: setTimeout(onGone, NATIVE_CHAT_VISUAL_PONG_TIMEOUT_MS) }; post(nativeChatVisualPingMessage(loads.current, built.channel)); }
    post(nativeChatVisualThemeMessage(now.current, built.channel));
  };
  // Never with allow-same-origin: that would make it a page of this window's.
  return <iframe key={built.channel} ref={frame} name={`${NATIVE_CHAT_VISUAL_FRAME_NAME_PREFIX}${built.channel}`} title={title} srcDoc={built.document} sandbox="allow-scripts" referrerPolicy="no-referrer" style={{ height, colorScheme: theme.colorScheme }} onLoad={loaded} />;
}

/** One is read once it is come to, and stays from then on, with whatever was done in it. */
function Drawn({ session, file, title, isOne }: Visual & { session: string; /** One of so many that they are not all drawn by themselves. */ isOne: boolean }) {
  const say = useSay(), words = say.talk.visual, { theme: look } = useTheme(), box = useRef<HTMLDivElement>(null), [page, show] = useState<VisualPage | null | undefined>(() => seenPage(session, file) ?? undefined), [near, come] = useState(!!page), [theme, dress] = useState<VisualTheme>();
  useEffect(() => { if (near || !isOne) return; const seen = new IntersectionObserver(all => { if (all.some(({ isIntersecting }) => isIntersecting)) come(true); }, { rootMargin: "600px" }); seen.observe(box.current!); return () => seen.disconnect(); }, [near, isOne]);
  useEffect(() => { if (!near) return; const over = new AbortController(); void readPage(session, file, say, over.signal).then(read => { if (!over.signal.aborted) show(was => read && was?.revision === read.revision ? was : read); }, () => { if (!over.signal.aborted) show(null); }); return () => over.abort(); }, [near, session, file, say]);
  useLayoutEffect(() => { if (box.current) dress(themeAt(box.current)); }, [look]);
  if (page === null) return <Text as="p" size="sm" tone="subtle">{words.gone}</Text>;
  return <div ref={box} className="visual">
    <header><Text size="sm" tone="subtle">{title ?? file}</Text>{!near && <IconButton size="xs" icon="play" label={words.draw} onClick={() => come(true)} />}{page && <IconButton size="xs" icon="folderOpen" label={say.folder.reveal} onClick={() => bridge.reveal(page.path)} />}</header>
    {page && theme ? <Frame page={page} title={title ?? file} theme={theme} onGone={() => show(null)} /> : near && <Loading label={words.reading} />}
  </div>;
}

/** An answer with the pages in it, or nothing where it has none, and is drawn as any other. */
export function answerWith(id: string, session: string, live: boolean) {
  const pieces = piecesOf(id);
  let count = 0;
  return pieces && <>{pieces.map((one, at) => typeof one === "string" ? <MessageProse key={at} text={one} live={live && at === pieces.length - 1} /> : <Drawn key={`${at}/${one.file}`} {...one} session={session} isOne={++count <= NATIVE_CHAT_VISUAL_MAX_PER_MESSAGE} />)}</>;
}
