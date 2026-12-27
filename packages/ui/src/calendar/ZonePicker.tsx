/* 选时区。可以搜城市、国家、缩写、偏移，中文英文都行。 */
import { FieldNote } from "../forms/field/Field.tsx";
import { cx } from "../foundation/utils.ts";
import type { RootProps } from "../foundation/utils.ts";
import { useCalendarWords } from "./words.ts";
import { usePointed } from "../foundation/hooks.ts";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { Icon } from "../foundation/Icon.tsx";
import { dateOf, formatTime, relativeDay, timeOf, type Clock, type DateTimeText } from "./core/dates.ts";
import { canonicalZone, listZones, offsetAt, offsetLabel, searchZones, toInstant, toWall, zoneCity, zoneTitle, type ZoneEntry } from "./core/zones.ts";
import { useControlled } from "./parts/hooks.ts";
import { Popover } from "./parts/Popover.tsx";
import { useCalendarSettings, useNow } from "./parts/Settings.tsx";
import { useShellIds, type FieldProps } from "./parts/Shell.tsx";
import "../foundation/input.css";
import "./styles/base.css";

export type ZonePickerProps = Pick<FieldProps, "label" | "hideLabel" | "help" | "error" | "size" | "disabled" | "name" | "className"> & {
  value?: string;
  defaultValue?: string;
  onChange?: (zone: string) => void;
  /** 排在最前面的几个，默认是系统所在的时区和 UTC */
  favorites?: readonly string[];
  /** 看哪一刻的偏移（所选时区的墙上时间），默认是现在。夏令时前后不一样 */
  at?: DateTimeText;
  clock?: Clock;
  /** 没有边框，放在别的输入框下面 */
  quiet?: boolean;
} & Pick<RootProps, "style" | "ref">;

export function ZonePicker(props: ZonePickerProps) {
  const w = useCalendarWords();
  const settings = useCalendarSettings();
  const { label = w.zone, hideLabel, help, error, size = "md", disabled, name, favorites = [settings.timeZone, "UTC"], at, clock = settings.clock, quiet, className } = props;
  const [value, setValue] = useControlled(props.value, props.defaultValue ?? settings.timeZone, props.onChange);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const ids = useShellIds();
  const now = useNow();
  const instant = at ? toInstant(at, value) : now;
  return (
    <div style={props.style} ref={props.ref} className={cx("du-calendar-field", className)} data-size={size} data-invalid={error ? "" : undefined}>
      <span id={ids.label} className={hideLabel ? "du-foundation-hidden" : "du-forms-label"}>{label}</span>
      <button ref={button} type="button" className="du-foundation-field du-calendar-zone-button" data-size={size} data-bare={quiet || undefined} data-quiet={quiet ? "" : undefined} disabled={disabled} aria-haspopup="dialog" aria-expanded={open}
        aria-label={`${label}：${zoneCity(w, value)}，${offsetLabel(offsetAt(instant, value))}`} aria-describedby={ids.note} onClick={() => setOpen(!open)}>
        <Icon name="globe" size={quiet ? "sm" : "md"} />
        <span className="du-calendar-zone-name">{zoneCity(w, value)}</span>
        <span className="du-calendar-zone-detail">{quiet ? offsetLabel(offsetAt(instant, value)) : `${zoneTitle(w, value, instant)}，${offsetLabel(offsetAt(instant, value))}`}</span>
        <Icon name="chevronDown" size="sm" />
      </button>
      <Popover open={open} anchor={button} onClose={() => setOpen(false)} label={label} className="du-calendar-zone-pop">
        <ZoneList value={value} favorites={favorites} instant={instant} clock={clock} onSelect={(zone) => { setOpen(false); if (zone !== value) setValue(zone); }} />
      </Popover>
      <FieldNote id={ids.note} tone={error ? "danger" : undefined} lines={error ?? help ? [error ?? help] : []} />
      {name && <input type="hidden" name={name} value={value} />}
    </div>
  );
}

type ZoneListProps = { value: string; favorites: readonly string[]; instant: number; clock: Clock; onSelect: (zone: string) => void };

function ZoneList({ value, favorites, instant, clock, onSelect }: ZoneListProps) {
  const w = useCalendarWords();
  const settings = useCalendarSettings();
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const { items, front } = useMemo(() => {
    const all = listZones(w, instant);
    if (search.trim()) return { items: searchZones(w, search, all), front: 0 };
    const first = [...new Set([value, ...favorites].map(canonicalZone))].map((zone) => all.find((entry) => entry.zone === zone)).filter((entry) => entry !== undefined);
    const rest = all.filter((entry) => !first.includes(entry));
    return { items: [...first, ...rest.filter((entry) => entry.known), ...rest.filter((entry) => !entry.known)], front: first.length };
  }, [search, instant, favorites, value]);
  const today = dateOf(toWall(instant, settings.timeZone));
  const { id, row: drawn, field, keys } = usePointed(items, {
    keyOf: (entry) => entry.zone, start: 0, reset: search, loop: false, onPick: (entry) => onSelect(entry.zone),
    onMove: (_, at) => list.current?.children[at]?.scrollIntoView({ block: "nearest" }),
  });
  const row = (entry: ZoneEntry, index: number) => {
    const wall = new Date(instant + entry.offset * 60_000).toISOString().slice(0, 16);
    const day = dateOf(wall) === today ? "" : `${relativeDay(w, dateOf(wall), today) ?? ""} `;
    return (
      <div key={entry.zone} {...drawn(index)} role="option" aria-selected={entry.zone === canonicalZone(value)} data-last-front={index === front - 1 ? "" : undefined} className="du-calendar-option du-calendar-zone-option">
        <span className="du-calendar-zone-text"><strong>{entry.city}</strong><span>{entry.title}</span></span>
        <span className="du-calendar-zone-time">{day}{formatTime(w, timeOf(wall), clock)}<span>{offsetLabel(entry.offset)}</span></span>
      </div>
    );
  };
  return (
    <>
      <div className="du-calendar-search">
        <Icon name="search" size="md" />
        <input data-autofocus="" className="du-calendar-input" role="combobox" aria-expanded="true" {...field} aria-label={w.searchZone} autoComplete="off"
          placeholder={w.searchZoneHint} value={query}
          onChange={(event) => { setQuery(event.target.value); list.current?.scrollTo({ top: 0 }); }}
          onKeyDown={keys} />
      </div>
      <div ref={list} role="listbox" id={id} aria-label={w.zone} className="du-calendar-options du-calendar-zone-list">{items.map(row)}</div>
      {!items.length && <p className="du-calendar-empty">{w.noZone(search.trim())}</p>}
    </>
  );
}
