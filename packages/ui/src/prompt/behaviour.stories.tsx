import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";
import { ModelCatalogue, PromptComposer, type ModelMaker, type ModelOption, type PromptDraft, type RunChoice } from "./index.ts";

export default { title: "组织/输入/行为" } satisfies Meta;

const listed: readonly ModelOption[] = [{ id: "mini", name: "小号", maker: "甲家", efforts: ["low", "high"] }, { id: "max", name: "大号", maker: "甲家", efforts: ["low", "high"] }];

function Late({ onChange }: { onChange: (choice: RunChoice) => void }) {
  const [how, set] = useState<"failed" | "reading" | "read">("failed");
  const maker: ModelMaker = { name: "甲家", ...how === "failed" ? { note: "没有读到有哪些模型", onRetry: () => { set("reading"); setTimeout(() => set("read"), 60); } } : how === "reading" ? { note: "正在问有哪些模型", reading: true } : {} };
  return <ModelCatalogue open onOpenChange={() => undefined} models={how === "read" ? listed : []} makers={[maker]} efforts={[{ id: "low", name: "低" }, { id: "high", name: "高" }]} value={{ model: how === "read" ? "max" : "", effort: "high" }} onChange={onChange} />;
}

const pro: readonly ModelOption[] = [{ id: "a/pro", name: "甲 Pro", maker: "甲家" }, { id: "b/pro", name: "乙 Pro", maker: "乙家" }], renew = fn();

/** 甲家有上次的单子，按重新读取以后，甲家的那个不在了，这次也没有读到新的。 */
function Renewed({ onChange }: { onChange: (choice: RunChoice) => void }) {
  const [gone, set] = useState(false);
  return <ModelCatalogue open onOpenChange={() => undefined} models={gone ? pro.slice(1) : pro} makers={[{ name: "甲家", note: gone ? "没有读到，先用上次读到的" : undefined, onRetry: () => { renew(); set(true); } }, { name: "乙家" }]} value={{ model: "" }} onChange={onChange} />;
}

export const 指着的那个没了_回车不选别家的: StoryObj<{ onChange: (choice: RunChoice) => void }> = {
  args: { onChange: fn() },
  render: args => <Renewed {...args} />,
  play: async ({ args, userEvent }) => {
    await userEvent.type(await screen.findByRole("searchbox"), "pro");
    await userEvent.click(screen.getByRole("option", { name: /甲/ }));
    // 有单子时也随时能重新读，读得怎样写在单子上面，单子照常能选
    await userEvent.click(screen.getByRole("button", { name: "重新读取有哪些模型" }));
    await expect(renew).toHaveBeenCalledOnce();
    await expect(await screen.findByText(/先用上次读到的/)).toBeVisible();
    await expect(screen.getByRole("searchbox")).toHaveFocus();
    await expect(screen.queryByRole("option", { selected: true })).toBeNull();
    await userEvent.keyboard("{Enter}");
    await expect(args.onChange).not.toHaveBeenCalled();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await expect(args.onChange).toHaveBeenCalledExactlyOnceWith({ model: "b/pro" });
  },
};

let arrive: (names: readonly string[]) => void;
function Naming({ onSubmit }: { onSubmit: () => void }) {
  const [names, set] = useState<readonly string[]>(["小林", "小周"]), [draft, setDraft] = useState<PromptDraft>([]);
  arrive = set;
  return <PromptComposer draft={draft} onDraftChange={setDraft} onSubmit={onSubmit} sources={[{ id: "people", title: "找谁", trigger: "@", items: names.map(name => ({ id: name, label: name })) }]} />;
}

export const 要叫的那位没了_回车不叫别人也不发出去: StoryObj<{ onSubmit: () => void }> = {
  args: { onSubmit: fn() },
  render: args => <Naming {...args} />,
  play: async ({ args, canvas, userEvent }) => {
    const box = canvas.getByRole("textbox"), at = () => document.getElementById(box.getAttribute("aria-activedescendant") ?? "")?.textContent;
    await userEvent.click(box);
    await userEvent.keyboard("@小");
    await waitFor(() => expect(at()).toMatch("小林"));
    await userEvent.keyboard("{ArrowDown}");
    // 有人排到了前面，指着的还是那一位
    arrive(["小王", "小林", "小周"]);
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(3));
    await expect(at()).toMatch("小周");
    arrive(["小王", "小林"]);
    await waitFor(() => expect(at()).toBeUndefined());
    await userEvent.keyboard("{Enter}");
    await expect(args.onSubmit).not.toHaveBeenCalled();
    await expect(box).toHaveTextContent(/^@小$/);
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await expect(box).toHaveTextContent("小王");
    // 名字写了很长，名单收起来了，也一样
    const long = "abcdefghijklmn";
    arrive([`${long}1`, `${long}2`]);
    await userEvent.keyboard(`@${long}`);
    await waitFor(() => expect(at()).toMatch(`${long}1`));
    await userEvent.keyboard("{ArrowDown}");
    arrive([]);
    await waitFor(() => expect(at()).toBeUndefined());
    await userEvent.keyboard("{Enter}");
    await expect(args.onSubmit).not.toHaveBeenCalled();
  },
};

export const 没读到的能再读_读到了接着选: StoryObj<{ onChange: (choice: RunChoice) => void }> = {
  args: { onChange: fn() },
  render: args => <Late {...args} />,
  play: async ({ args, userEvent }) => {
    await waitFor(() => expect(screen.getByText(/没有读到有哪些模型/)).toBeVisible());
    await expect(screen.queryByText("还没有可用的模型")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "重试" }));
    await expect(await screen.findByText(/正在问有哪些模型/)).toBeVisible();
    await expect(screen.getByRole("searchbox")).toHaveFocus();
    // 单子后到，正在用的那个和它的力度照样选着
    await waitFor(() => expect(screen.getByRole("option", { selected: true })).toHaveTextContent("大号"));
    await userEvent.keyboard("{Enter}");
    await expect(args.onChange).not.toHaveBeenCalled();
    await userEvent.keyboard("{ArrowUp}{Enter}");
    await expect(args.onChange).toHaveBeenCalledExactlyOnceWith({ model: "mini", effort: "high" });
  },
};
