import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, waitFor } from "storybook/test";
import { LimitMeter } from "./index.ts";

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
