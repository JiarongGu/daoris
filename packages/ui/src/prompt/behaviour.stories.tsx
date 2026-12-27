import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";
import { ModelCatalogue, type ModelMaker, type ModelOption, type RunChoice } from "./index.ts";

export default { title: "组织/输入/行为" } satisfies Meta;

const listed: readonly ModelOption[] = [{ id: "mini", name: "小号", maker: "甲家", efforts: ["low", "high"] }, { id: "max", name: "大号", maker: "甲家", efforts: ["low", "high"] }];

function Late({ onChange }: { onChange: (choice: RunChoice) => void }) {
  const [how, set] = useState<"failed" | "reading" | "read">("failed");
  const maker: ModelMaker = { name: "甲家", ...how === "failed" ? { note: "没有读到有哪些模型", onRetry: () => { set("reading"); setTimeout(() => set("read"), 60); } } : how === "reading" ? { note: "正在问有哪些模型", reading: true } : {} };
  return <ModelCatalogue open onOpenChange={() => undefined} models={how === "read" ? listed : []} makers={[maker]} efforts={[{ id: "low", name: "低" }, { id: "high", name: "高" }]} value={{ model: how === "read" ? "max" : "", effort: "high" }} onChange={onChange} />;
}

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
