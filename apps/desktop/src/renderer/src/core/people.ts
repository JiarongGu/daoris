// Who is who: a companion, or a role that works in nobody's name. The same one is the same in every room.
import { useMemo } from "react";
import type { Participant } from "@daoris/ui/conversation";
import { modelName } from "@daoris/refs/orca-tools";
import { useStore, type Cast, type Maker, type Seat } from "./store.ts";
import { useSay } from "./words.ts";

export type Role = Cast["roles"][number];
export type Companion = Cast["companions"][number];
export type Project = Cast["projects"][number];

/** One of these as it is written in a form. */
export const plain = <What extends { id: number }>(what: What | undefined): Omit<What, "id"> | undefined => { if (!what) return; const { id: _, ...rest } = what; return rest; };
/** What it is to be now, with what it was and is no longer taken away. */
export const whole = <What extends { id: number }, Now extends object>(was: What, now: Now) => {
  const { id, ...before } = was, left = Object.fromEntries(Object.entries(now).filter(([, value]) => value !== undefined)) as Now;
  return { ...Object.fromEntries(Object.keys(before).filter(name => !(name in left)).map(name => [name, null])), ...left, id };
};

/** Whose agent does somebody's work, and on which model. */
export const agentOf = ({ maker, model }: Participant) => [maker, model].filter(Boolean).join(" · ");
export const makerName = (makers: readonly Maker[], agent: string) => makers.find(maker => maker.agent === agent)?.name ?? agent;

export interface People {
  me: Participant;
  /** As whoever's agent does the work there: `maker`, or else the one that was chosen, or the role's. `model` is given for what was once
   *  so, and null where nobody knows it any more. */
  seat: (seat: Pick<Seat, "name" | "role" | "companion"> & Partial<Pick<Seat, "maker" | "choice">> & { model?: string | null }) => Participant;
  role: (role: Role) => Participant;
  companion: (companion: Companion, role?: number) => Participant;
}

export function usePeople(): People {
  const cast = useStore(state => state.everybody), makers = useStore(state => state.makers), models = useStore(state => state.models), say = useSay();
  return useMemo(() => {
    const known = new Map<string, Participant>(), once = (key: string, make: () => Participant) => { if (!known.has(key)) known.set(key, make()); return known.get(key)!; };
    const roles = new Map(cast?.roles.map(role => [role.id, role])), faces = new Map(cast?.companions.map(({ id, face }) => [id, face]));
    const seat: People["seat"] = ({ name, role: id, companion, choice, maker: at, model: was }) => {
      const role = roles.get(id), wanted = choice?.maker ?? role?.maker, maker = at ?? wanted, model = was !== undefined ? was ?? undefined : maker !== wanted ? undefined : choice?.model ?? (maker === role?.maker ? role?.model : undefined);
      const face = companion === undefined ? undefined : faces.get(companion);
      return once([companion ?? "", id, name, maker, model].join("/"), () => ({
        id: companion === undefined ? `role/${id}` : `companion/${companion}`, name, role: companion === undefined ? undefined : role?.name, maker: maker && makerName(makers, maker), model: maker && model && (models[maker]?.find(({ id }) => id === model)?.label ?? modelName(maker, model)), ...face && { face },
      }));
    };
    return {
      me: { id: "me", name: say.me, kind: "person" }, seat,
      role: role => seat({ name: role.name, role: role.id }),
      companion: ({ id, name }, role = -1) => seat({ name, role, companion: id }),
    };
  }, [cast, makers, models, say]);
}
