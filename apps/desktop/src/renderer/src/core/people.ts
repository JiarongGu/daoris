// Who is who: a companion, or an agent of some maker's that works in nobody's name. The same companion is the same everywhere.
import { useMemo } from "react";
import type { Participant } from "@daoris/ui/conversation";
import { modelName } from "@daoris/refs/orca-tools";
import { useStore, type Companion, type Maker, type Seat } from "./store.ts";
import { useSay } from "./words.ts";

export const makerName = (makers: readonly Maker[], agent: string) => makers.find(maker => maker.agent === agent)?.name ?? agent;
/** Whose agent does somebody's work, and on which model. */
export const agentOf = ({ maker, model }: Participant) => [maker, model].filter(Boolean).join(" · ");

export interface People {
  me: Participant;
  seat: (seat: Pick<Seat, "name" | "maker"> & Partial<Pick<Seat, "companion" | "model">>) => Participant;
  companion: (companion: Pick<Companion, "id" | "name" | "maker"> & Partial<Pick<Companion, "model">>) => Participant;
}

export function usePeople(): People {
  const companions = useStore(state => state.companions), makers = useStore(state => state.makers), models = useStore(state => state.models), say = useSay();
  return useMemo(() => {
    const known = new Map<string, Participant>(), faces = new Map(companions.map(({ id, face }) => [id, face]));
    const seat: People["seat"] = ({ name, companion, maker, model }) => {
      const key = [companion ?? "", name, maker, model].join("/"), face = companion === undefined ? undefined : faces.get(companion);
      if (!known.has(key)) known.set(key, {
        id: companion === undefined ? `agent/${maker}` : `companion/${companion}`, name: companion === undefined ? makerName(makers, maker) : name, maker: maker && makerName(makers, maker),
        model: maker && model && (models[maker]?.find(({ id }) => id === model)?.label ?? modelName(maker, model)), ...face && { face },
      });
      return known.get(key)!;
    };
    return { me: { id: "me", name: say.me, kind: "person" }, seat, companion: ({ id, ...one }) => seat({ ...one, companion: id }) };
  }, [companions, makers, models, say]);
}
