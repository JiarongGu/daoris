import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, waitFor } from "storybook/test";
import { LimitMeter, ScheduleEditor, type ScheduleDraft } from "./index.ts";

export default { title: "组织/运行与调度/行为" } satisfies Meta;

function Nearly() {
  const [at] = useState(() => Date.now() + 1200);
  return <LimitMeter window={{ id: "5h", label: "5 小时", used: 1, level: "spent", resetsAt: at, elapsed: 0.99 }} />;
}

export const 到了恢复的时刻当场改口: StoryObj = {
  render: () => <Nearly />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("额度用完")).toBeVisible();
    // 钟二十秒才走一次，不等它
    await waitFor(() => expect(canvas.queryByText("额度用完")).toBeNull(), { timeout: 4000 });
    await expect(canvas.getByText(/已恢复/)).toBeVisible();
  },
};

const saved: ScheduleDraft[] = [];
export const 告诉到的那一处没有了就存成写着的: StoryObj = {
  render: () => <ScheduleEditor value={{ title: "周报", prompt: "写一份周报。", tell: "phone" }} tells={() => [{ id: "chat", label: "写在对话里" }, { id: "none", label: "不用告诉" }]} onSave={(draft) => void saved.push(draft)} />,
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("写在对话里")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(saved.at(-1)?.tell).toBe("chat"));
  },
};
