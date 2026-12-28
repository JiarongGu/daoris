// What a conversation, a companion or a time has to do with the plugins. Which there are is the host's to say, and no name of one is here.
import type { PhoneAsker } from "@daoris/refs/orca";
import type { Page, Question } from "../../../bridge.ts";
import type { Companion, Room, Seat, State } from "./store.ts";

/** The application a conversation was begun in, where that was not here and the plugin for it is open: with that closed it is a conversation as any other. */
export function begunElsewhere({ seats: [seat], id, group }: Room, { companions, plugins }: Pick<State, "companions" | "plugins">): string | undefined {
  const app = group || seat?.companion === undefined ? undefined : companions.find(one => one.id === seat.companion)?.elsewhere[id];
  return app !== undefined && plugins.some(({ isOpen, chats }) => isOpen && chats.includes(app)) ? app : undefined;
}
/** The companion can tell the person something where they are. */
export const isReached = ({ id }: Companion, plugins: State["plugins"]) => plugins.some(({ reaches }) => reaches?.includes(id));
/** What does not work until the person does something about it. */
export const brokenIn = (plugins: State["plugins"]) => plugins.flatMap(({ id, broken = [] }) => broken.map(said => ({ plugin: id, said })));
/** Somebody here may have pages of the web open, and there is a place for them beside a conversation. */
export const hasPages = (plugins: State["plugins"]) => plugins.some(({ isOpen, shows }) => isOpen && shows.includes("pages"));
/** Where somebody works. What they have open is known by that. */
export const workspaceOf = ({ session, companion }: Seat, { statuses, companions }: Pick<State, "statuses" | "companions">): string | undefined => statuses[session]?.workspaceId ?? companions.find(({ id }) => id === companion)?.workspace;
/** The pages that are open for whoever is in it. A companion has them with them in all their conversations. */
export function pagesIn(room: Room, { pages, ...state }: Pick<State, "pages" | "statuses" | "companions">): readonly Page[] {
  const theirs = new Set(room.seats.map(seat => workspaceOf(seat, state)));
  return pages.filter(({ workspace }) => workspace !== undefined && theirs.has(workspace));
}
/** Nobody but the person can answer it. What a page says by itself in a small box is told to whoever works in it, and they answer that. */
export const isForPerson = ({ kind }: Question) => kind !== "javascript-dialog";
/** Pages stand beside it: it has some, or the person went there to open one, or was there as the last was closed. */
export const isAtPages = (room: Room, { side, pagesOf, ...state }: Pick<State, "side" | "pagesOf" | "plugins" | "pages" | "statuses" | "companions">) =>
  side === "pages" && hasPages(state.plugins) && !room.isBefore && !room.isGone && (pagesOf === room.id || pagesIn(room, state).length > 0);
/** The person wrote it themselves, and no application or bot of theirs. */
export const isMe = ({ role, app, via }: PhoneAsker) => role === "owner" && !app && !via;
