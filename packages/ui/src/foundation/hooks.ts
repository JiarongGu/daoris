import { createContext, useCallback, useContext, useEffect, useId, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type Ref, type RefCallback, type RefObject } from "react";
import { isTyping, stride } from "./focus.ts";
import { revealWithin } from "./reveal.ts";
import "./pointed.css";
import { isComposing, mergeRefs, writeClipboard } from "./utils.ts";

/** 同 mergeRefs，引用没换时函数也不换，元素不会每次渲染都卸下再装上。refs 的个数要固定。 */
export function useMergedRef<T>(...refs: (Ref<T> | undefined)[]): RefCallback<T> {
  return useCallback(mergeRefs(...refs), refs);
}

/** 总能读到最近一次渲染里的值，给只挂一次的监听、定时器用。读 .current，不必写进依赖。 */
export function useLatestRef<T>(value: T): RefObject<T> {
  const latest = useRef(value);
  // 比所有布局副作用都早，里层组件挂上时调用外层的函数，也不会拿到上一次的。
  useInsertionEffect(() => { latest.current = value; });
  return latest;
}

/** 总是调用最新的函数，引用却不变，放进副作用里不会让它重跑。 */
export function useLatest<A extends unknown[], R>(callback: (...args: A) => R): (...args: A) => R;
export function useLatest<A extends unknown[], R>(callback: ((...args: A) => R) | undefined): (...args: A) => R | undefined;
export function useLatest<A extends unknown[], R>(callback: ((...args: A) => R) | undefined): (...args: A) => R | undefined {
  const latest = useLatestRef(callback);
  return useCallback((...args: A) => latest.current?.(...args), [latest]);
}

/** 一组动作合在一个对象里，引用不变，做事的总是最新的那一份。有哪几个动作变了才换对象。 */
export function useStable<T extends object>(handlers: T): T {
  const latest = useLatestRef(handlers);
  const names = Object.entries(handlers).filter(([, value]) => typeof value === "function").map(([name]) => name).sort().join(" ");
  return useMemo(() => {
    const out: Record<string, unknown> = {};
    for (const name of names ? names.split(" ") : []) {
      out[name] = (...args: unknown[]) => (latest.current as Record<string, ((...args: unknown[]) => unknown) | undefined>)[name]?.(...args);
    }
    return out as T;
  }, [names, latest]);
}

/**
 * 既能交给外面管，也能自己管的值。给了 value 就听外面的，null 和空字符串也算给了。
 * 值没变时不通知；同一个事件里连着设两次，第二次看得见第一次的结果，也可以传函数从现在的值算出新的。
 * 改动是怎么来的这类说明，跟在新值后面一起交给 onChange。
 */
export function useControlled<T, M extends unknown[] = []>(
  value: T | undefined, initial: T | (() => T), onChange?: (next: T, ...meta: M) => void,
): [T, (next: T | ((now: T) => T), ...meta: M) => void] {
  const [own, setOwn] = useState(initial);
  const now = value === undefined ? own : value;
  const known = useLatestRef(now);
  const ahead = useRef<{ value: T } | null>(null);
  const set = useLatest((next: T | ((now: T) => T), ...meta: M) => {
    const from = ahead.current ? ahead.current.value : known.current;
    const result = typeof next === "function" ? (next as (now: T) => T)(from) : next;
    if (Object.is(result, from)) return;
    if (value === undefined) {
      known.current = result;
      setOwn(() => result);
    } else {
      // 外面可能不答应。只在这一个事件里当它已经改了，过后仍以外面给的为准，再按一次照样会问。
      if (!ahead.current) queueMicrotask(() => { ahead.current = null; });
      ahead.current = { value: result };
    }
    onChange?.(result, ...meta);
  });
  return [now, set];
}

export function useMedia(query: string): boolean {
  const subscribe = useCallback((notify: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", notify);
    return () => list.removeEventListener("change", notify);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

export const useReducedMotion = (): boolean => useMedia("(prefers-reduced-motion: reduce)");

/**
 * 等一等再出现，出现了就至少留一会儿。
 * 很快就完成的事不闪一下加载；刚出现的加载也不会立刻消失。
 */
export function useDelayed(active: boolean, delay = 180, hold = 400): boolean {
  const [shown, setShown] = useState(active && delay <= 0);
  const since = useRef(0);
  useEffect(() => {
    if (active === shown) return;
    const wait = active ? delay : Math.max(0, hold - (performance.now() - since.current));
    const timer = setTimeout(() => {
      if (active) since.current = performance.now();
      setShown(active);
    }, wait);
    return () => clearTimeout(timer);
  }, [active, shown, delay, hold]);
  return shown;
}

export type CopyState = "idle" | "copied" | "failed";

/** 独立组件用浏览器的剪贴板。桌面窗口可以给所有复制按钮和快捷键提供同一个写入入口。 */
export const ClipboardWriter = createContext(writeClipboard);

/** 写进剪贴板，结果保留片刻再回到平常。 */
export function useCopy(resetAfter = 1600): { state: CopyState; copy: (text: string | (() => string | Promise<string>)) => Promise<boolean> } {
  const [state, setState] = useState<CopyState>("idle");
  const write = useContext(ClipboardWriter);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; clearTimeout(timer.current); };
  }, []);
  const copy = useCallback(async (text: string | (() => string | Promise<string>)) => {
    let done = false;
    try { done = await write(typeof text === "string" ? text : await text()); } catch { /* 要复制的内容没拿到 */ }
    if (mounted.current) {
      clearTimeout(timer.current);
      setState(done ? "copied" : "failed");
      timer.current = setTimeout(() => setState("idle"), resetAfter);
    }
    return done;
  }, [resetAfter, write]);
  return { state, copy };
}

export interface ElementSize {
  width: number;
  height: number;
}

/** 元素内容区的实际大小，不含内边距，变化时更新。还没量到时是 undefined。 */
export function useElementSize(ref: RefObject<HTMLElement | null>): ElementSize | undefined {
  const [size, setSize] = useState<ElementSize>();
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize((old) => (old && old.width === width && old.height === height ? old : { width, height }));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** 元素连内边距的大小，跟着它变。ref 直接交给元素；node 在事件里取用。只在某些时候才出现的元素用它。 */
export function useClientSize<T extends HTMLElement>(): { ref: (element: T | null) => (() => void) | undefined; node: RefObject<T | null>; size: ElementSize } {
  const node = useRef<T | null>(null);
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });
  const ref = useCallback((element: T | null) => {
    if (!element) return undefined;
    node.current = element;
    const read = () => {
      const { clientWidth: width, clientHeight: height } = element;
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => {
      observer.disconnect();
      node.current = null;
    };
  }, []);
  return { ref, node, size };
}

/** 元素连内边距的宽，只在宽变了时重画。第一次量到之前是 0。 */
export function useWidth(target: RefObject<HTMLElement | null> | HTMLElement | null): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = target instanceof Element ? target : target?.current;
    if (!node) return;
    const read = () => setWidth(node.clientWidth);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, [target]);
  return width;
}

/*
  全页共用的钟：同一间隔只有一个定时器，对齐到整秒、整分，所有时间一起跳。
  页面看不见时停下，回来时立刻补一次。
*/
interface Clock { subscribe: (notify: () => void) => () => void; now: () => number }
const clocks = new Map<number, Clock>();
const STALE = 1000;

function clockOf(interval: number): Clock {
  const known = clocks.get(interval);
  if (known) return known;
  const listeners = new Set<() => void>();
  let time = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tick = () => { time = Date.now(); listeners.forEach((notify) => notify()); };
  const wait = () => {
    timer = setTimeout(() => { wait(); tick(); }, interval - (Date.now() % interval));
  };
  const stop = () => { clearTimeout(timer); timer = undefined; };
  const follow = () => { stop(); if (!document.hidden) { wait(); tick(); } };
  const clock: Clock = {
    subscribe(notify) {
      const first = listeners.size === 0;
      listeners.add(notify);
      if (first) {
        document.addEventListener("visibilitychange", follow);
        if (!document.hidden) wait();
      }
      // 走得慢的钟，后来的人不必等到下一次才看到准的时间。
      if (Date.now() - time >= STALE) tick();
      return () => {
        listeners.delete(notify);
        if (listeners.size === 0) { stop(); document.removeEventListener("visibilitychange", follow); }
      };
    },
    now() {
      if (listeners.size === 0 && Date.now() - time >= STALE) time = Date.now();
      return time;
    },
  };
  clocks.set(interval, clock);
  return clock;
}

const never = () => () => undefined;

/** 会走的当前时间。interval 为 0 时停住：停在上一次走到的那一刻，从没走过就是第一次渲染的时候。 */
export function useNow(interval = 1000): number {
  const [first] = useState(() => Date.now());
  const held = useRef(first);
  const clock = interval > 0 ? clockOf(interval) : undefined;
  const read = clock ? clock.now : () => held.current;
  const now = useSyncExternalStore(clock ? clock.subscribe : never, read, read);
  useInsertionEffect(() => { held.current = now; });
  return now;
}

export interface PointedOptions<T extends object> {
  /** 真正认得出这一行的那个值，例如编号，不是显示的名字：名字会重。 */
  keyOf: (row: T) => string;
  /** 人没动过时停在第几行，跟着名单走。-1 是谁也不指，回车归自己写的，方向键也绕得回来。 */
  start: number;
  /** 变了就从头来：查询词、开合。 */
  reset: unknown;
  /** 定下来：回车，或者点一下。 */
  onPick: (row: T, event: KeyboardEvent | MouseEvent) => void;
  /** 走到、点到、替它调别的以后还要做的。鼠标只是经过的不叫。滚到看得见不用写在这里。 */
  onMove?: ((row: T, to: number) => void) | undefined;
  /** 指不到、也要不了的：组名、停用的。不写就都行。 */
  can?: ((row: T) => boolean) | undefined;
  /** 点了才换的名单，例如旁边写着亮着的这一行的说明：鼠标经过别的行不动，动到亮着的这一行仍算指着它。 */
  still?: boolean | undefined;
  /** 方向键到头回到另一端，默认是。 */
  loop?: boolean | undefined;
  /** 名单的编号，也是各行编号的开头。 */
  id?: string | undefined;
}

/** 铺在一行上的一整套，不拆开用。亮着的样子只认 `data-pointed`，它只从这里来，鼠标、点和滚到看得见也在里面：少铺了，这一行就不亮。样子在 pointed.css。 */
export interface PointedRow {
  id: string;
  "data-pointed": "" | undefined;
  /** 鼠标经过不算指着它的名单才有：经过的那一行和亮着的分得开，不会像是两行都要。 */
  "data-passed": "" | undefined;
  /** 只有亮着的那一行有。 */
  ref: RefCallback<HTMLElement> | undefined;
  /** 选中另有意思的名单，铺完再写自己的。 */
  "aria-selected": boolean;
  onPointerMove: () => void;
  onMouseDown: (event: MouseEvent) => void;
  onClick: (event: MouseEvent) => void;
}

export interface Pointed<T extends object> {
  /** 名单的编号，写在装着各行的那一格上：指着的一变，就在它里面滚到看得见。 */
  id: string;
  /** 亮着的那一行，写旁边的话用。要对它动手，从 `take` 拿。 */
  lit: T | undefined;
  /** 它是第几行，-1 是谁也没指。 */
  at: number;
  /** 人指过的那一行没了，等着重新指。 */
  gone: boolean;
  /** 第几行铺什么。名单和亮着的没变时，给的是同一份。 */
  row: (to: number) => PointedRow;
  /** 铺在握着键盘的那一格上。 */
  field: { "aria-controls": string; "aria-activedescendant": string | undefined };
  /** 按键先给它：上下、翻页、回车，不在写字的地方还有 Home、End。用掉了返回真。 */
  keys: (event: KeyboardEvent) => boolean;
  /** 走到第几行。给 -1 是放开，回到起点。 */
  point: (to: number) => void;
  /** 要亮着的这一行：勾上它、替它调别的，都从这里拿，拿了就算指过它。没有可拿的答 undefined。 */
  take: () => T | undefined;
}

/** 把一行滚到看得见，名单从里到外都算，上面多露一截，组名和钉住的标题不会盖着它。 */
function reveal(row: HTMLElement, list: Element) {
  for (let box = row.parentElement; box; box = box === list ? null : box.parentElement) revealWithin(box, row, 32, 6);
}

/**
 * 一列里眼下指着哪一行，回车要的就是它，所以指到哪一行就把它滚到看得见。名单随时会自己变：
 * 人没动过，停在 start 给的那一行，跟着名单走；人自己指过，认的是那一行，不是第几行，它挪了就跟过去，没了就谁也不指，不换成别的。
 */
export function usePointed<T extends object>(rows: readonly T[], { keyOf, start, reset, onPick, onMove, can = () => true, still, loop = true, id }: PointedOptions<T>): Pointed<T> {
  const [own, setOwn] = useState<{ key: string; /** 走到、点到的，不是鼠标经过的。 */ hand: boolean }>(), [seen, setSeen] = useState(reset), made = useId(), base = id ?? made;
  const fresh = !Object.is(seen, reset);
  if (fresh) { setSeen(reset); setOwn(undefined); }
  const held = fresh ? undefined : own, found = held === undefined ? -1 : rows.findIndex((row) => keyOf(row) === held.key);
  const at = held === undefined ? Math.min(start, rows.length - 1) : found, gone = held !== undefined && found < 0;

  const point = (to: number) => {
    const row = rows[to];
    setOwn(row === undefined ? undefined : { key: keyOf(row), hand: true });
    if (row !== undefined) onMove?.(row, to);
  };
  const take = () => {
    const row = rows[at];
    if (row === undefined || !can(row)) return undefined;
    point(at);
    return row;
  };
  const hover = useLatest((to: number) => {
    const row = rows[to];
    if (row === undefined || !can(row) || still && to !== at) return;
    const key = keyOf(row);
    setOwn((last) => last?.key === key ? last : { key, hand: false });
  });
  const click = useLatest((to: number, event: MouseEvent) => {
    const row = rows[to];
    if (row === undefined || !can(row)) return;
    point(to);
    onPick(row, event);
  });
  // 亮着的那一行一画出来、一换人、一挪位置就叫到这里。鼠标经过的本来就看得见，不动它；人走到的，名单外面的页面也跟着滚；
  // 起点和名单自己变了的，只在名单里滚。弹出来的名单这时还没摆好，摆好和以后变矮了再看一次。
  const told = useRef<typeof own>(undefined);
  const show = useCallback((row: HTMLElement | null) => {
    if (!row) return;
    const news = held !== undefined && held !== told.current, list = row.closest(`#${CSS.escape(base)}`) ?? row.parentElement!;
    told.current = held;
    // 鼠标经过时名单有多高。没有变过就不动它。
    const passed = news && !held.hand ? list.clientHeight : undefined;
    if (passed === undefined) reveal(row, list);
    if (news && held.hand) row.scrollIntoView({ block: "nearest", inline: "nearest" });
    const sizes = new ResizeObserver(() => { if (list.clientHeight !== passed) reveal(row, list); });
    sizes.observe(list);
    return () => sizes.disconnect();
  }, [base, at, reset, held]);
  const plain = (to: number): PointedRow => ({
    id: `${base}-${to}`, "data-pointed": undefined, "data-passed": still && can(rows[to]!) ? "" : undefined, "aria-selected": false, ref: undefined,
    onPointerMove: () => hover(to), onMouseDown: (event) => event.preventDefault(), onClick: (event) => click(to, event),
  });
  // 上下走一步只有两行换了样子，其余的拿到的还是原来那一份，不必重画。
  const drawn = useMemo(() => new Map<number, PointedRow>(), [rows, base, still]);
  const bright = useMemo((): PointedRow | undefined => at < 0 ? undefined : { ...plain(at), "data-pointed": "", "aria-selected": true, ref: show }, [drawn, at, show]);
  const step = (key: string) => {
    const free = rows.flatMap((row, to) => can(row) ? [to] : []), down = key === "ArrowDown";
    if (start < 0 && (down ? at === free.at(-1) : key === "ArrowUp" && at === free[0])) return -1;
    let from = at < 0 ? -1 : free.findIndex((to) => to >= at);
    if (at >= 0 && from < 0) from = free.length;
    // 亮着的这一行后来停用了：往下是它后面的那一个。
    if (at >= 0 && down && free[from] !== at) from -= 1;
    const to = stride(key, from, free.length, { loop, page: 8 });
    return to === null ? null : free[to]!;
  };
  return {
    id: base, lit: rows[at], at, gone, point, take,
    row: (to) => {
      if (to === at && bright) return bright;
      const one = drawn.get(to) ?? plain(to);
      drawn.set(to, one);
      return one;
    },
    field: { "aria-controls": base, "aria-activedescendant": at < 0 ? undefined : `${base}-${at}` },
    keys: (event) => {
      if (isComposing(event) || event.altKey || event.ctrlKey || event.metaKey) return false;
      const enter = event.key === "Enter";
      if (enter ? at < 0 && !gone : (event.key === "Home" || event.key === "End") && isTyping(event.target)) return false;
      const to = enter ? at : step(event.key);
      if (to === null) return false;
      event.preventDefault();
      if (!enter) point(to);
      // 指过的那一行没了，回车到这里为止，不选别的，也不漏给外面。本来谁也不指的就此放开，再按一下才归自己写的。
      else if (gone) { if (start < 0) point(-1); }
      else if (!event.repeat) { const row = take(); if (row !== undefined) onPick(row, event); }
      return true;
    },
  };
}

export interface Typeahead {
  /** 记下一个字，返回到现在为止连着打的那一串。 */
  (char: string): string;
  /** 还在接着打，这时的空格是要找的字，不是选中。 */
  typing: () => boolean;
}

/** 键入定位：七百毫秒内连着敲的算同一个词。配 findByPrefix 用。 */
export function useTypeahead(): Typeahead {
  const [typeahead] = useState(() => {
    let text = "";
    let last = 0;
    const typing = () => text !== "" && Date.now() - last < 700;
    return Object.assign((char: string) => {
      text = typing() ? text + char : char;
      last = Date.now();
      return text;
    }, { typing });
  });
  return typeahead;
}

export interface RovingOptions {
  /** 参与方向键移动的元素。 */
  selector: string;
  orientation?: "horizontal" | "vertical" | "both";
  /** 到头之后回到另一端。 */
  loop?: boolean;
  /** 焦点移过去之后做什么，比如直接选中。 */
  onMove?: (element: HTMLElement) => void;
}

/**
 * 一组控件只占一个 Tab 位，方向键、Home、End 在里面走。
 * 返回容器的 onKeyDown；哪一个的 tabIndex 是 0 由使用者决定。
 */
export function useRoving({ selector, orientation = "horizontal", loop = true, onMove }: RovingOptions) {
  const moved = useLatest(onMove);
  return useCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || isComposing(event) || event.altKey || event.ctrlKey || event.metaKey) return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>(selector)].filter((item) => !item.matches(":disabled, [aria-disabled='true']"));
    const at = items.indexOf((event.target as HTMLElement).closest<HTMLElement>(selector) as HTMLElement);
    if (items.length === 0 || at < 0) return;
    const to = stride(event.key, at, items.length, { orientation, loop });
    if (to === null) return;
    event.preventDefault();
    const target = items[to];
    if (!target || target === items[at]) return;
    target.focus();
    moved(target);
  }, [selector, orientation, loop, moved]);
}
