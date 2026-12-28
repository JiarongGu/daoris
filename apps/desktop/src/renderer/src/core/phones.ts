// The companions on the person's phone: each application of Telegram's or Feishu's that one of them has, how it stands, and what is wrong with it. Orca tells
// the two in ways of their own, and here they are one.
import type { LarkRegion, LarkStands, PhoneAnswer, PhoneApp, PhoneAsker, PhoneGuest, TelegramStands } from "@daoris/refs/orca";
import { now, orca, type Companion, type Room, type State } from "./store.ts";

/** `on` it is there. `joining` it is on its way, or comes back by itself. `lost` it does not come back unless somebody has it do so. `elsewhere` the same key is
 *  used by something else. `refused` the key is not taken any more. `unclaimed` it does not know who the person is yet. `admin` somebody who runs the
 *  organisation has to let it in. `mute` it hears and cannot answer. `unread` what was kept of it cannot be read. */
export type Stands = "on" | "joining" | "lost" | "elsewhere" | "refused" | "unclaimed" | "admin" | "mute" | "unread";
export interface PhoneLink { id: string; app: PhoneApp; region?: LarkRegion | undefined; companion: Companion; /** What it is called there. */ name: string; stands: Stands; /** Who the person is there. */ owner?: string | undefined; /** It hears nothing in a group unless it is called there in a way that few know. */ isShut?: boolean }

const ofTelegram: Record<TelegramStands["pollState"], Stands> = { connecting: "joining", connected: "on", reconnecting: "joining", disconnected: "lost", conflict: "elsewhere", auth_error: "refused", failed: "lost" };
const larkStands = ({ wsState, wsFailureReason, ownerOpenId, appEnabled, canSendReplies }: LarkStands): Stands =>
  wsState === "failed" && wsFailureReason !== "other" && wsFailureReason ? "refused" : wsState !== "connected" ? "joining" : !ownerOpenId ? "unclaimed" : appEnabled === false ? "admin" : canSendReplies === false ? "mute" : "on";

export function linksOf(companion: Companion, { telegram, lark, unread }: State["phones"]): PhoneLink[] {
  return [
    ...companion.telegram.map(({ telegramBotId: id, botUsername, ownerName, ownerUsername }): PhoneLink => {
      const now = telegram.find(one => one.telegramBotId === id), stands = now ? ofTelegram[now.pollState] : unread.includes("telegram") ? "unread" : "joining";
      return { id, app: "telegram", companion, name: `@${botUsername.replace(/^@+/, "")}`, stands: stands === "on" && !now!.ownerTelegramUserId ? "unclaimed" : stands, owner: ownerUsername ? `@${ownerUsername}` : ownerName, isShut: now?.canReadAllGroupMessages === false };
    }),
    ...companion.lark.map(({ appId: id, region, botName, ownerName, tenantName }): PhoneLink => {
      const now = lark.find(one => one.appId === id);
      return { id, app: "lark", region, companion, name: now?.botName ?? botName ?? companion.name, stands: now ? larkStands(now) : unread.includes("lark") ? "unread" : "joining", owner: ownerName ?? tenantName };
    }),
  ];
}
/** Those that nobody is answered by until the person does something about it. One that the person is only on the way of connecting is none. */
export const brokenIn = ({ companions, phones }: Pick<State, "companions" | "phones">) => companions.flatMap(one => linksOf(one, phones)).filter(({ stands }) => stands === "lost" || stands === "elsewhere" || stands === "refused" || stands === "unread" || stands === "mute");
/** The person has shown there who they are, so something can be told to them. */
export const isReached = ({ telegram, lark }: Companion) => telegram.some(({ ownerTelegramUserId }) => ownerTelegramUserId) || lark.some(({ ownerOpenId }) => ownerOpenId);

/** What the person calls it. Where nothing says which of its two Lark is, it is the one that they have. */
export const appName = (app: string, region: LarkRegion = now().companions.flatMap(({ lark }) => lark)[0]?.region ?? "feishu"): "telegram" | "feishu" | "larkApp" => app === "telegram" ? "telegram" : region === "lark" ? "larkApp" : "feishu";
/** Where a conversation was begun, if that was on a phone. */
export function phoneOf({ seats: [seat], id, group }: Room, companions: readonly Companion[]) {
  const app = group || seat?.companion === undefined ? undefined : companions.find(one => one.id === seat.companion)?.phoneChats[id];
  return app && appName(app);
}
export const isMe = ({ role, app, via }: PhoneAsker) => role === "owner" && !app && !via;

/** Asks one of the two something. What it says to be wrong is a word of Orca's for it. */
export async function ask<T>(app: PhoneApp, what: string, params?: object): Promise<T> {
  const answer = await orca<PhoneAnswer<T>>(`bots.${app}.${what}`, params);
  if (!answer.ok) throw new Error(answer.error);
  return answer.value;
}
/** Who can speak to them there beside the person. All of them are told each time, as Orca keeps them. */
export const letIn = (companion: Companion, guests: readonly PhoneGuest[]) => orca("bots.update", { botId: companion.id, updates: { members: guests } });
export const takeOff = ({ app, id, companion }: PhoneLink) => ask(app, "disconnect", { botId: companion.id, ...app === "telegram" ? { telegramBotId: id } : { appId: id } });
/** Those who have written there or are in a group with it, and are not let in yet. */
export async function strangersAt({ app, id, companion }: PhoneLink): Promise<PhoneGuest[]> {
  const found = app === "telegram" ? (await ask<{ people: { userId: string; name: string }[] }>(app, "people", { telegramBotId: id, query: "" })).people.map(({ userId, name }) => ({ id: userId, name })) : (await ask<{ people: { openId: string; name: string; app?: true }[] }>(app, "people", { appId: id, query: "" })).people.filter(({ app }) => !app).map(({ openId, name }) => ({ id: openId, name }));
  return found.filter(one => !companion.guests.some(guest => guest.id === one.id && guest.workspaceId === id)).map(one => ({ ...one, source: app, workspaceId: id }));
}
