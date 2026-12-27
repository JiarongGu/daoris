import { CheckMark } from "../../foundation/Check.tsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Spinner } from "../../foundation/Spinner.tsx";
import { Icon } from "../../foundation/Icon.tsx";
import { TextButton } from "../../foundation/Button.tsx";
import { usePointed, type Pointed, type PointedOptions } from "../../foundation/hooks.ts";
import { cx, useEvent } from "../core/base.ts";
import { useWords } from "../core/words.tsx";
import { canPick } from "./options.ts";
import type { OptionValue, Row, Source } from "./options.ts";
import "../styles/base.css";
import "../styles/choice.css";
import "../styles/select.css";

/** 加重命中的字 */
export function Marked({ text, ranges }: { text: string; ranges: readonly [number, number][] }) {
  if (!ranges.length) return text;
  const parts: ReactNode[] = [];
  let at = 0;
  for (const [from, to] of ranges) {
    if (from > at) parts.push(text.slice(at, from));
    parts.push(<mark key={from} className="du-forms-hit">{text.slice(from, to)}</mark>);
    at = to;
  }
  parts.push(text.slice(at));
  return parts;
}

export interface Walk<V extends OptionValue> extends Pointed<Row<V>> {
  rows: readonly Row<V>[];
  /** 记一次由键盘引起的移动，列表据此滚动 */
  jump: number;
}

/** 列表里“当前是哪一项”。焦点留在输入框，移动的只是这个标记。规矩都在 usePointed。 */
export function useWalk<V extends OptionValue>(rows: readonly Row<V>[], { start, free, reset, onPick }: Pick<PointedOptions<Row<V>>, "reset"> & {
  onPick: (row: Row<V>) => void;
  /** 打开时停在哪一项：已选的那个 */
  start?: (row: Row<V>) => boolean;
  /** 写什么都可以，选项只是建议：用方向键指过才亮，没指过回车归自己写的，鼠标经过也不抢 */
  free?: boolean;
}): Walk<V> {
  const [jump, setJump] = useState(0);
  const chosen = start ? rows.findIndex((row) => canPick(row) && start(row)) : -1;
  const pointed = usePointed(rows, {
    keyOf: (row) => row.key, start: free ? -1 : chosen >= 0 ? chosen : rows.findIndex(canPick), reset, still: free, can: canPick, onPick: (row) => onPick(row),
    onMove: () => setJump((last) => last + 1),
  });
  useLayoutEffect(() => setJump((last) => last + 1), [reset]);
  return { ...pointed, rows, jump };
}

export interface OptionListProps<V extends OptionValue> {
  walk: Walk<V>;
  source: Source<V>;
  query: string;
  picked: (value: V) => boolean;
  multiple?: boolean;
  label?: string;
  minQuery?: number;
  /** 一个选项都没有时说什么 */
  empty?: ReactNode;
}

const many = 100;

export function OptionList<V extends OptionValue>({ walk, source, query, picked, multiple, label, minQuery = 0, empty }: OptionListProps<V>) {
  const { id, rows } = walk;
  const words = useWords();
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 360 });
  const [scale, setScale] = useState(1);
  const sparse = rows.length > many;

  /** 每行顶边的位置，长列表据此只画看得见的 */
  const tops = useMemo(() => {
    if (!sparse) return null;
    const out = new Float64Array(rows.length + 1);
    rows.forEach((row, at) => {
      const height = row.kind === "group" ? 28 : row.kind === "option" && (row.option.description || typeof row.option.disabled === "string") ? 50 : 34;
      out[at + 1] = out[at]! + Math.round(height * scale);
    });
    return out;
  }, [rows, sparse, scale]);

  const seen = useRef(-1);
  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    setScale(parseFloat(getComputedStyle(node).getPropertyValue("--du-scale")) || 1);
    setView({ top: node.scrollTop, height: node.clientHeight || 360 });
  }, []);
  useLayoutEffect(() => {
    const node = box.current;
    if (!node || walk.at < 0 || seen.current === walk.jump) return;
    seen.current = walk.jump;
    if (tops) {
      const top = tops[walk.at]!;
      const bottom = tops[walk.at + 1]!;
      if (top < node.scrollTop) node.scrollTop = Math.max(0, top - 8);
      else if (bottom > node.scrollTop + node.clientHeight) node.scrollTop = bottom - node.clientHeight + 8;
      setView({ top: node.scrollTop, height: node.clientHeight || 360 });
    } else {
      const row = node.querySelector<HTMLElement>("[data-pointed]");
      if (!row) return;
      // 第一项前面还有组名，一并露出来
      const lead = walk.at > 0 && rows[walk.at - 1]?.kind === "group" ? 28 : 4;
      if (row.offsetTop - lead < node.scrollTop) node.scrollTop = row.offsetTop - lead;
      else if (row.offsetTop + row.offsetHeight + 4 > node.scrollTop + node.clientHeight) {
        node.scrollTop = row.offsetTop + row.offsetHeight + 4 - node.clientHeight;
      }
    }
  });

  const tail = useEvent(() => {
    const node = box.current;
    if (node && node.scrollHeight - node.scrollTop - node.clientHeight < 120) source.more();
  });
  // 第一页就没有填满，也接着取
  useEffect(tail, [rows, tail]);

  let from = 0;
  let to = rows.length;
  if (tops) {
    while (from < rows.length && tops[from + 1]! < view.top - 200) from += 1;
    to = from;
    while (to < rows.length && tops[to]! < view.top + view.height + 200) to += 1;
  }
  const total = rows.reduce((sum, row) => sum + (row.kind === "group" ? 0 : 1), 0);

  const status = source.state === "failed" ? (
    <div className="du-forms-list-state is-failed" role="alert">
      <Icon name="alert" />
      <span>{words.loadFailed}</span>
      <TextButton onMouseDown={(event) => event.preventDefault()} onClick={source.retry}>{words.retry}</TextButton>
    </div>
  ) : source.state === "short" ? (
    <div className="du-forms-list-state">{words.typeMore(Math.max(1, minQuery - query.trim().length))}</div>
  ) : source.state === "loading" && !rows.length ? (
    <div className="du-forms-list-state"><Spinner size="sm" />{words.loading}</div>
  ) : !rows.length ? (
    <div className="du-forms-list-state">{query.trim() ? words.noMatch(query.trim()) : empty ?? words.noOptions}</div>
  ) : null;

  const draw = (row: Row<V>, at: number) => {
    const style = tops ? { position: "absolute" as const, insetInline: 0, top: tops[at], height: tops[at + 1]! - tops[at]! } : undefined;
    if (row.kind === "group") return <div key={row.key} role="presentation" className="du-forms-list-group" style={style}>{row.label}</div>;
    const shared = { ...walk.row(at), role: "option", style } as const;
    if (row.kind === "create") {
      return (
        <div key={row.key} {...shared} aria-selected={false} className="du-forms-item is-create">
          <span className="du-forms-slot"><Icon name="plus" /></span>
          <span className="du-forms-item-label">{words.create(row.text)}</span>
        </div>
      );
    }
    const { option, ranges } = row;
    const on = picked(option.value);
    const second = typeof option.disabled === "string" ? option.disabled : option.description;
    return (
      <div
        key={row.key}
        {...shared}
        aria-selected={on}
        aria-disabled={option.disabled ? true : undefined}
        aria-setsize={tops ? total : undefined}
        aria-posinset={tops ? at + 1 : undefined}
        className={cx("du-forms-item", on && "is-picked", option.disabled && "is-disabled")}
      >
        {multiple ? <CheckMark checked={on} /> : null}
        {option.icon ? <span className="du-forms-slot">{option.icon}</span> : null}
        <span className="du-forms-item-words">
          <span className="du-forms-item-label" title={option.label}><Marked text={option.label} ranges={ranges} /></span>
          {second ? <span className="du-forms-item-about" title={second}>{second}</span> : null}
        </span>
        {option.end ? <span className="du-forms-item-end">{option.end}</span> : null}
        {multiple ? null : <span className="du-forms-item-check">{on ? <Icon name="check" /> : null}</span>}
      </div>
    );
  };

  return (
    <>
      <div
        ref={box}
        id={id}
        role="listbox"
        // 能滚动的块会被浏览器放进 Tab 次序；这里的键盘由输入框管
        tabIndex={-1}
        aria-label={label ?? words.choose}
        aria-multiselectable={multiple || undefined}
        aria-busy={source.state === "loading" || undefined}
        className={cx("du-forms-list du-forms-scroll", source.state === "loading" && rows.length > 0 && "is-stale")}
        onScroll={(event) => {
          if (tops) setView({ top: event.currentTarget.scrollTop, height: event.currentTarget.clientHeight });
          tail();
        }}
      >
        {tops ? <div style={{ position: "relative", height: tops[rows.length] }}>{rows.slice(from, to).map((row, at) => draw(row, from + at))}</div> : rows.map(draw)}
        {source.state === "more" ? <div className="du-forms-list-state"><Spinner size="sm" />{words.loading}</div> : null}
      </div>
      {status}
      <span className="du-foundation-hidden" role="status">{query.trim() && source.state === "ready" ? words.results(total) : ""}</span>
    </>
  );
}
