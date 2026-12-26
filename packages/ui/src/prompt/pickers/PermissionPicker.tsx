/* 能做到什么程度。带 confirm 的模式要再确认一次。醒目的颜色只在选单里，选定以后框边上照常。 */
import type { RootProps } from "../../foundation/utils.ts";
import { useState } from "react";
import { announce } from "../../foundation/announce.ts";
import { Button, TextButton } from "../../foundation/Button.tsx";
import { Icon } from "../../foundation/Icon.tsx";
import { useComposerKey } from "../composer/context.ts";
import { OptionList } from "../core/Options.tsx";
import { PickerChip } from "../parts/Chip.tsx";
import type { PermissionMode, SwitchOption } from "../types.ts";
import { usePromptWords } from "../words.tsx";
import "../styles/options.css";
import { Switch } from "../../forms/choice/Choice.tsx";
import "../styles/pickers.css";

export interface PermissionPickerProps extends RootProps<HTMLButtonElement> {
  modes: readonly PermissionMode[];
  value: string;
  onChange: (id: string) => void;
  /** 模式之外单独放开的几项：联网、写到工作区以外。 */
  switches?: readonly SwitchOption[];
  onSwitch?: (id: string, on: boolean) => void;
  onManage?: () => void;
  /** Shift+Tab 在各个模式之间轮换，默认可以。要确认的和标了醒目颜色的不靠一个键就换过去。 */
  cycles?: boolean;
  disabled?: boolean;
  folds?: boolean;
}

/** 轮换到的下一个：跳过不能用的、要确认的和标了醒目颜色的。没有别的可换时返回空。 */
export function nextPermission(modes: readonly PermissionMode[], value: string): PermissionMode | undefined {
  const at = modes.findIndex(mode => mode.id === value);
  return [...modes.slice(at + 1), ...modes.slice(0, Math.max(0, at))].find(mode => !mode.unavailable && !mode.confirm && mode.tone !== "warning" && mode.tone !== "danger");
}

export function PermissionPicker({ modes, value, onChange, switches = [], onSwitch, onManage, cycles = true, disabled, folds = true, className, style, ref }: PermissionPickerProps) {
  const words = usePromptWords();
  const [asking, setAsking] = useState<PermissionMode>();
  const current = modes.find(mode => mode.id === value);
  const next = nextPermission(modes, value);
  useComposerKey("shift+tab", cycles && next && !disabled ? () => { onChange(next.id); announce(words.permission.current(next.name)); } : undefined);
  return (
    <PickerChip className={className} style={style} ref={ref} icon={current?.icon ?? "shieldCheck"} folds={folds} tone={current?.tone === "accent" ? "accent" : "neutral"} title={words.permission.title} width={340} disabled={disabled}
      hint={current ? `${words.permission.title}：${current.name}` : words.permission.title} shortcut={cycles && next ? "shift+tab" : undefined} aria-label={words.permission.current(current?.name ?? value)} onOpenChange={() => setAsking(undefined)}
      panel={close => asking ? (
        <div className="du-prompt-confirm" role="alertdialog" aria-label={asking.confirm!.title}>
          <Icon name="warning" size="lg" /><b>{asking.confirm!.title}</b><p>{asking.confirm!.description}</p>
          <div><Button size="sm" data-autofocus="" onClick={() => setAsking(undefined)}>{words.cancel}</Button><Button size="sm" variant="solid" tone="danger" onClick={() => { onChange(asking.id); close(); }}>{asking.confirm!.action}</Button></div>
        </div>
      ) : (
        <>
          <OptionList label={words.permission.title} value={value} items={modes.map(mode => ({ id: mode.id, label: mode.name, description: mode.description, icon: mode.icon, tone: mode.tone, unavailable: mode.unavailable }))}
            onSelect={id => { const mode = modes.find(item => item.id === id)!; if (mode.confirm && id !== value) setAsking(mode); else { onChange(id); close(); } }} />
          {switches.length > 0 && onSwitch && (
            <div className="du-prompt-switches" role="group" aria-label={words.permission.also}><div className="du-prompt-options-group">{words.permission.also}</div>
              {switches.map(item => <Switch key={item.id} label={item.label} description={item.description} icon={item.icon} checked={item.on} side disabledReason={item.unavailable} onChange={on => onSwitch(item.id, on)} />)}</div>
          )}
          {onManage && <div className="du-prompt-options-foot"><TextButton tone="neutral" end="arrowUpRight" onClick={() => { close(); onManage(); }} className="du-prompt-link">{words.permission.manage}</TextButton></div>}
        </>
      )}>
      {current?.name ?? value}
    </PickerChip>
  );
}
