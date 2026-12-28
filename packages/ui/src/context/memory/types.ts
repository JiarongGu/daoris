import type { Actor, Origin, Revision, Scope, TimeInput } from "../core/types.ts";

/** note 是没有归类、照原样记下的；matter 还没了结，到时候要再提；feeling 是当时的感受；lived 是经历过的事；dream 是隔一阵自己归出来的。 */
export type MemoryKind = "preference" | "fact" | "lesson" | "rule" | "method" | "note" | "matter" | "feeling" | "lived" | "dream";
export type MemoryStatus = "active" | "pending" | "questioned" | "superseded" | "withdrawn" | "expired";
/** 可信程度的来由：亲口说的、做事时看到的、推断的。 */
export type MemoryTrust = "stated" | "observed" | "inferred";

export interface Memory {
  id: string;
  text: string;
  kind: MemoryKind;
  scope: Scope;
  status?: MemoryStatus;
  trust?: MemoryTrust;
  /** 为什么记下它。 */
  reason?: string;
  /** 最直接的来源，卡片上只显示这一条。 */
  origin?: Origin;
  /** 完整的来龙去脉，从最早开始。给函数就等展开时再取，记忆多的时候用。 */
  trail?: readonly Origin[] | (() => Promise<readonly Origin[]>);
  revisions?: readonly Revision[];
  by?: Actor;
  createdAt?: TimeInput;
  updatedAt?: TimeInput;
  usedAt?: TimeInput;
  /** 用过几次。不写就是没有人数过，不显示。 */
  used?: number;
  expiresAt?: TimeInput;
  /** 没了结的事：从哪天起再提，和上次提起是什么时候。 */
  dueAt?: TimeInput;
  raisedAt?: TimeInput;
  pinned?: boolean;
  /** 说法不一致的另外几条。 */
  conflicts?: readonly string[];
  /** 只读，例如组织统一下发的。 */
  locked?: boolean;
}

export const isLive = (memory: Memory): boolean => !["superseded", "withdrawn", "expired"].includes(memory.status ?? "active");
