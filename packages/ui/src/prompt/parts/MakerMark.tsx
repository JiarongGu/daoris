/* 厂家的记号：有标志用标志，没有就是方形的首字，颜色照名字取。旁边或读屏的名字里要写着是谁。 */
import { Avatar } from "../../foundation/Avatar.tsx";
import { renderIcon } from "../../foundation/Icon.tsx";
import type { ModelMaker } from "../types.ts";
import "../styles/pickers.css";

export const MakerMark = ({ maker: { name, icon }, size }: { maker: Pick<ModelMaker, "name" | "icon">; size: "xs" | "sm" }) =>
  <span className="du-prompt-model-mark">{icon ? renderIcon(icon, size) : <Avatar name={name} size={size} shape="square" decorative />}</span>;
