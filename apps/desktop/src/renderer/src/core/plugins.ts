// What a conversation, a companion or a time has to do with the plugins. Which there are is the host's to say, and no name of one is here.
import type { PhoneAsker } from "@daoris/refs/orca";
import type { Companion, Room, State } from "./store.ts";

/** The application a conversation was begun in, where that was not here and the plugin for it is open: with that closed it is a conversation as any other. */
export function begunElsewhere({ seats: [seat], id, group }: Room, { companions, plugins }: Pick<State, "companions" | "plugins">): string | undefined {
  const app = group || seat?.companion === undefined ? undefined : companions.find(one => one.id === seat.companion)?.elsewhere[id];
  return app !== undefined && plugins.some(({ isOpen, chats }) => isOpen && chats.includes(app)) ? app : undefined;
}
/** The companion can tell the person something where they are. */
export const isReached = ({ id }: Companion, plugins: State["plugins"]) => plugins.some(({ reaches }) => reaches?.includes(id));
/** What does not work until the person does something about it. */
export const brokenIn = (plugins: State["plugins"]) => plugins.flatMap(({ id, broken = [] }) => broken.map(said => ({ plugin: id, said })));
/** The person wrote it themselves, and no application or bot of theirs. */
export const isMe = ({ role, app, via }: PhoneAsker) => role === "owner" && !app && !via;
