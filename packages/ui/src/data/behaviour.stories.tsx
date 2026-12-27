import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { DataTable } from "./index.ts";

export default { title: "组织/数据/行为" } satisfies Meta;

const open = fn(), pick = fn();
let renew: (names: readonly string[]) => void;
function Renewed() {
  const [names, set] = useState<readonly string[]>(["甲", "乙", "丙"]);
  renew = set;
  return <DataTable label="名单" columns={[{ key: "name", title: "名字", value: (row: { id: string }) => row.id }]} rows={names.map(id => ({ id }))} rowKey={row => row.id} onRowOpen={open} selection="multi" onSelectedChange={pick} />;
}

export const 指着的那一行没了_回车和空格不落到别的行: StoryObj = {
  render: () => <Renewed />,
  play: async ({ canvas, userEvent }) => {
    const table = canvas.getByRole("grid"), at = () => table.getAttribute("aria-activedescendant");
    table.focus();
    await userEvent.keyboard("{ArrowDown}");
    renew(["甲", "丙"]);
    await waitFor(() => expect(at()).toBeNull());
    await userEvent.keyboard("{Enter} ");
    await expect(open).not.toHaveBeenCalled();
    await expect(pick).not.toHaveBeenCalled();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await expect(open).toHaveBeenCalledExactlyOnceWith({ id: "甲" });
  },
};
