import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { FileDetails } from "./index.ts";

export default { title: "组织/文件/行为" } satisfies Meta;

const made = fn((label: string) => ({ id: label, label })), put = fn();

export const 没有的标签_点一下或者回车就新建: StoryObj = {
  render: () => <FileDetails entries={[{ id: "a", name: "场地图.pdf" }]} tagChoices={[{ id: "apple", label: "Apple" }]} onCreateTag={made} onTagsChange={(_, { added }) => put(added)} />,
  play: async ({ canvas, userEvent }) => {
    const box = canvas.getByRole("combobox");
    await userEvent.type(box, "审核{Enter}");
    await userEvent.type(box, "定稿");
    await userEvent.click(canvas.getByRole("option"));
    // 有一个相近的在前面，往下走一步才是新建
    await userEvent.type(box, "App{ArrowDown}{Enter}");
    await expect(put.mock.calls).toEqual(["审核", "定稿", "App"].map((label) => [[{ id: label, label }]]));
  },
};
