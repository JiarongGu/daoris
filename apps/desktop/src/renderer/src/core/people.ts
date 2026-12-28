// Who is who: a companion, or an agent of some maker's that works in nobody's name. The same companion is the same everywhere.
import { useMemo } from "react";
import type { Participant } from "@daoris/ui/conversation";
import { modelName } from "@daoris/refs/orca-tools";
import { useStore, type Companion, type Helper, type Maker, type PluginHere, type Project, type Room, type Seat, type State } from "./store.ts";
import { useSay } from "./words.ts";

/** The makers whose agents can be put to work now: their program is on this computer, and where Daoris keeps their accounts there is one that is signed in. */
export const readyMakers = ({ makers, accounts, installed }: Pick<State, "makers" | "accounts" | "installed">) => makers.filter(({ agent, accounts: here }) => here ? (installed?.includes(agent) ?? true) && accounts.some(one => one.agent === agent && one.accounts.some(({ needsSignIn }) => !needsSignIn)) : installed?.includes(agent));
export const makerName = (makers: readonly Maker[], agent: string) => makers.find(maker => maker.agent === agent)?.name ?? agent;
/** Whose agent does somebody's work, and on which model. */
export const agentOf = ({ maker, model }: Participant) => [maker, model].filter(Boolean).join(" · ");

/** The project that a helper works in, where that is not the one of the conversation they were sent off from. */
export const awayIn = ({ workspace }: Pick<Helper, "workspace">, projects: readonly Project[], room: Pick<Room, "project"> | undefined) => projects.find(({ id }) => id !== room?.project && workspace?.startsWith(`${id}::`))?.name;

export interface People {
  me: Participant;
  seat: (seat: Pick<Seat, "name" | "maker"> & Partial<Pick<Seat, "companion" | "model">>) => Participant;
  companion: (companion: Pick<Companion, "id" | "name" | "maker"> & Partial<Pick<Companion, "model">>) => Participant;
  /** What an application is called that words came from, by the name they are marked with. */
  app: (source: string) => string;
}

export function usePeople(): People {
  const companions = useStore(state => state.companions), makers = useStore(state => state.makers), models = useStore(state => state.models), say = useSay(), apps = useStore(({ plugins }) => JSON.stringify(plugins.map(({ chats, name }) => ({ chats, name }))));
  return useMemo(() => {
    const known = new Map<string, Participant>(), faces = new Map(companions.map(({ id, face }) => [id, face]));
    const seat: People["seat"] = ({ name, companion, maker, model }) => {
      const key = [companion ?? "", name, maker, model].join("/"), face = companion === undefined ? undefined : faces.get(companion);
      if (!known.has(key)) known.set(key, {
        id: companion === undefined ? `agent/${maker}` : `companion/${companion}`, name: companion === undefined ? makerName(makers, maker) : name, maker: maker && makerName(makers, maker),
        // Claude and Codex would both be a C.
        ...companion === undefined && maker !== undefined && { letters: makerName(makers, maker).slice(0, 2) },
        model: maker && model && (models[maker]?.find(({ id }) => id === model)?.label ?? modelName(maker, model)), ...face && { face },
      });
      return known.get(key)!;
    };
    return { me: { id: "me", name: say.me, kind: "person" }, seat, companion: ({ id, ...one }) => seat({ ...one, companion: id }), app: source => { const its = (JSON.parse(apps) as Pick<PluginHere, "chats" | "name">[]).find(({ chats }) => chats.includes(source)); return its ? say.said(its.name) : source; } };
  }, [companions, makers, models, say, apps]);
}
