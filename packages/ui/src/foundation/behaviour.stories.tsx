import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { Button, ConfirmButton, Disclosure, DisclosureGroup, IconButton, Segments, Tag, ToastProvider, Truncate, usePointed, useToast } from "./index.ts";

export default { title: "原子/行为" } satisfies Meta;
type Story = StoryObj;

const done = fn(), pressed = fn();
let finish: (() => void) | undefined;

export const 按下去要等一会儿: Story = {
  render: () => <Button action={() => { pressed(); return new Promise<void>((ready) => { finish = ready; }); }}>保存</Button>,
  play: async ({ canvas, userEvent }) => {
    pressed.mockClear();
    const button = canvas.getByRole("button", { name: "保存" }), { width } = button.getBoundingClientRect();
    await userEvent.click(button);
    await expect(button).toHaveAttribute("aria-busy", "true");
    await expect(button.getBoundingClientRect().width).toBe(width);
    await expect(button).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(pressed).toHaveBeenCalledTimes(1);
    finish!();
    await waitFor(() => expect(button).not.toHaveAttribute("aria-busy", "true"));
  },
};

export const 不能按也说得出为什么: Story = {
  render: () => <Button disabledReason="先选一个项目" onClick={pressed}>开始</Button>,
  play: async ({ canvas, userEvent }) => {
    pressed.mockClear();
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "开始" })).toHaveFocus();
    await waitFor(() => expect(document.body).toHaveTextContent("先选一个项目"));
    await userEvent.keyboard("{Enter}");
    await expect(pressed).not.toHaveBeenCalled();
  },
};

export const 按两次才算: Story = {
  render: () => <ConfirmButton confirmLabel="再按一次删除" onConfirm={done}>删除</ConfirmButton>,
  play: async ({ canvas, userEvent }) => {
    done.mockClear();
    const button = canvas.getByRole("button");
    await userEvent.click(button);
    await expect(button).toHaveTextContent("再按一次删除");
    await userEvent.click(button); // 连着按两下不算
    await expect(done).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    await expect(button).toHaveTextContent(/^删除$/);
    // 看清了那句话再按才算：一直按，到它算数为止
    await waitFor(async () => { await userEvent.click(button); await expect(done).toHaveBeenCalledTimes(1); });
    await expect(button).toHaveTextContent(/^删除$/);
  },
};

function Views() {
  const [value, setValue] = useState("list");
  return <Segments label="显示方式" value={value} onChange={setValue} options={[{ value: "list", label: "列表" }, { value: "grid", label: "网格", disabled: true }, { value: "table", label: "表格" }]} />;
}

export const 几段里选一: Story = {
  render: () => <Views />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(canvas.getByRole("radio", { name: "列表" })).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    await expect(canvas.getByRole("radio", { name: "表格" })).toHaveFocus();
    await expect(canvas.getByRole("radio", { name: "表格" })).toBeChecked();
    await userEvent.keyboard("{ArrowRight}");
    await expect(canvas.getByRole("radio", { name: "列表" })).toBeChecked();
  },
};

export const 展开和收起: Story = {
  render: () => <DisclosureGroup><Disclosure id="a" title="放在哪里">这台电脑上</Disclosure><Disclosure id="b" title="谁能看到">只有你自己</Disclosure></DisclosureGroup>,
  play: async ({ canvas, userEvent }) => {
    const [first, second] = canvas.getAllByRole("button");
    first!.focus();
    await userEvent.keyboard("{Enter}");
    await expect(first).toHaveAttribute("aria-expanded", "true");
    await userEvent.keyboard("{ArrowDown}");
    await expect(second).toHaveFocus();
    await userEvent.keyboard(" ");
    await expect(second).toHaveAttribute("aria-expanded", "true");
    await expect(first).toHaveAttribute("aria-expanded", "false");
  },
};

export const 去掉一个标签: Story = {
  render: () => <Tag onRemove={done}>设计</Tag>,
  play: async ({ canvas, userEvent }) => {
    done.mockClear();
    canvas.getByRole("button").focus();
    await userEvent.keyboard("{Delete}");
    await expect(done).toHaveBeenCalledTimes(1);
  },
};

export const 图标按钮有名字和提示: Story = {
  render: () => <IconButton icon="settings" label="设置" shortcut="mod+," />,
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button", { name: "设置" });
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await waitFor(() => expect(document.querySelector(".du-foundation-hint")).toHaveTextContent("设置"));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(document.querySelector(".du-foundation-hint")).toBeNull());
  },
};

export const 放不下才给全文: Story = {
  render: () => <div style={{ width: 120 }}><Truncate at="middle">资料/春季市集/第二场/场地图-最终版.pdf</Truncate></div>,
  play: async ({ canvasElement }) => {
    const [head, tail] = canvasElement.querySelectorAll<HTMLElement>(".du-foundation-truncate > span");
    await expect(head!.scrollWidth).toBeGreaterThan(head!.clientWidth);
    await expect(tail!).toHaveTextContent("场地图-最终版.pdf");
  },
};

const chosen = fn();
let reverse: () => void;
function Long() {
  const [rows, set] = useState(() => Array.from({ length: 40 }, (_, at) => ({ name: `第 ${at + 1} 个` })));
  reverse = () => set((all) => [...all].reverse());
  const { id, row, field, keys } = usePointed(rows, { keyOf: ({ name }) => name, start: 0, reset: "", onPick: ({ name }) => chosen(name) });
  return <><input role="combobox" aria-label="找" aria-expanded="true" {...field} onKeyDown={keys} /><ul id={id} role="listbox" style={{ height: 120, overflow: "auto" }}>{rows.map(({ name }, at) => <li key={name} role="option" {...row(at)}>{name}</li>)}</ul></>;
}

export const 指到哪一行_就滚到看得见哪一行: Story = {
  render: () => <Long />,
  play: async ({ canvas, userEvent }) => {
    chosen.mockClear();
    const list = canvas.getByRole("listbox"), at = () => canvas.getByRole("option", { selected: true });
    const inside = () => { const view = list.getBoundingClientRect(), own = at().getBoundingClientRect(); return own.top >= view.top && own.bottom <= view.bottom; };
    canvas.getByRole("combobox").focus();
    await userEvent.keyboard("{PageDown}");
    await expect(at()).toHaveTextContent("第 9 个");
    await expect(inside()).toBe(true);
    // 名单自己倒了过来，指着的还是它，也还看得见
    reverse();
    await waitFor(() => expect(list.firstChild).toHaveTextContent("第 40 个"));
    await expect(at()).toHaveTextContent("第 9 个");
    await expect(inside()).toBe(true);
    // 鼠标碰到露出半截的一行，不把它从鼠标下面挪走
    const top = list.scrollTop, half = [...list.children].find((one) => one.getBoundingClientRect().bottom > list.getBoundingClientRect().bottom)!;
    await userEvent.hover(half);
    await expect(at()).toBe(half);
    await expect(list.scrollTop).toBe(top);
    // 名单变矮了，它不会落到看不见的地方
    list.style.height = "60px";
    await waitFor(() => expect(inside()).toBe(true));
    await userEvent.keyboard("{Enter}");
    await expect(chosen).toHaveBeenCalledExactlyOnceWith(half.textContent);
  },
};

function Notify() {
  const toast = useToast();
  return <Button onClick={() => toast.show({ title: "已移除", action: { label: "撤销", onPress: done } })}>移除</Button>;
}

export const 说一声还能撤销: Story = {
  render: () => <ToastProvider><Notify /></ToastProvider>,
  play: async ({ canvas, userEvent }) => {
    done.mockClear();
    await userEvent.click(canvas.getByRole("button", { name: "移除" }));
    const undo = await waitFor(() => { const found = [...document.querySelectorAll("button")].find((one) => one.textContent === "撤销"); if (!found) throw new Error("no undo"); return found; });
    await userEvent.click(undo);
    await expect(done).toHaveBeenCalledTimes(1);
  },
};
