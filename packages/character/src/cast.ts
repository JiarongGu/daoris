import type { Id, Identity, Kernel } from '@daoris/kernel'
import type { Colleague } from './outside.ts'

/** Who does the work, the same one in every role, project and model. */
export interface Companion {
  name: string
  nature: string
  /** A picture of them, by its path. */
  face?: string | undefined
  /** No more to be had for anything new. Where they are they stay, and what they said stays theirs. So with a role and a project. */
  removed?: true | undefined
}

/** What the work is, whose agent does it and what it may do. */
export interface Role {
  name: string
  work: string
  maker: string
  model?: string | undefined
  permissions?: unknown
  /** The companion, or whoever is there in the role, who decides before the person is asked. */
  askFirst?: Id | undefined
  removed?: true | undefined
}

export interface Project {
  name: string
  rules?: string | undefined
  folder?: string | undefined
  roles?: readonly Id[] | undefined
  companions?: readonly Usual[] | undefined
  /** Where what is learned here is kept: by Daoris on this machine, nowhere, or by the agents in the folder's own
   *  AGENTS.md and docs. Left out, by Daoris. */
  memory?: 'daoris' | 'none' | 'documents' | undefined
  removed?: true | undefined
}

export interface Usual {
  companion: Id
  role: Id
}

/** Words of the person's that wait until those they are for are done with what they are at. Nobody has heard them yet. */
export interface Later {
  id: string
  at: number
  text: string
  to?: readonly Id[] | undefined
  files?: readonly string[] | undefined
}

export interface Room {
  name?: string | undefined
  /** What it is about in a few words, for as long as the person has not named it. */
  title?: string | undefined
  project?: Id | undefined
  queue?: readonly Later[] | undefined
  /** Where the person keeps it in their list, and the last message in it they have seen, by its number. */
  pinned?: boolean | undefined
  archived?: boolean | undefined
  read?: number | undefined
}

/** What the person chose for somebody in one room, in place of what the role says. */
export interface Choice {
  maker?: string | undefined
  model?: string | undefined
  /** How hard the model thinks. A role does not say. */
  effort?: string | undefined
  permissions?: unknown
}

/** Somebody at work in a room: a role, and usually a companion in it. */
export interface Seat {
  room: Id
  role: Id
  companion?: Id | undefined
  choice?: Choice | undefined
  /** The one session all its work is in, whichever maker's agent does it, the last of the room's messages that agent has, and as of when
   *  it was told what is remembered. */
  session?: { id: string; told: number; knows?: number | undefined }
  /** What an agent of that maker is given of what came before, until it has taken over and the room is told so. */
  handing?: { to: string; what: unknown } | undefined
  /** The message its latest turn answers. */
  turn?: number
  /** What it asked colleagues, by the numbers of the questions, for as long as its agent has no answer. */
  out?: readonly number[]
}

export interface Kinds {
  companion: Companion
  role: Role
  project: Project
  room: Room
  seat: Seat
}

export function get<K extends keyof Kinds>(kernel: Kernel, is: K, id: Id): Kinds[K] {
  const { attributes } = kernel.identity(id)
  if (attributes.is !== is) throw new Error(`${id} is no ${is}`)
  return attributes as unknown as Kinds[K]
}

/** The role somebody works as here: whose agent, on which model, and what it may do. The person's word for this room goes before the
 *  role's, and that before what the person said for everybody. What somebody may do is theirs and not a maker's, so it goes along to
 *  another. A model is a maker's own. */
export function roleOf(kernel: Kernel, { role: id, choice }: Seat): Role {
  const role = get(kernel, 'role', id), maker = choice?.maker ?? role.maker
  return { ...role, maker, model: choice?.model ?? (maker === role.maker ? role.model : undefined), permissions: choice?.permissions ?? role.permissions ?? personIn(kernel).attributes.permissions }
}

/** Whose agent does somebody's work here, on what, and what that one may do. */
export interface RunsOn {
  maker: string
  model?: string | undefined
  effort?: string | undefined
  /** Only the maker's side reads them. */
  permissions?: unknown
}

export function runsOn(kernel: Kernel, somebody: Seat): RunsOn {
  const { maker, model, permissions } = roleOf(kernel, somebody)
  return { maker, model, effort: somebody.choice?.effort, permissions }
}

export const personIn = (kernel: Kernel): Identity => kernel.find({ is: 'person' })[0]!

export const isPerson = (kernel: Kernel, id: Id): boolean => kernel.identity(id).attributes.is === 'person'

export function nameOf(kernel: Kernel, id: Id): string {
  if (isPerson(kernel, id)) return 'the person'
  const { companion, role } = get(kernel, 'seat', id)
  return companion === undefined ? get(kernel, 'role', role).name : get(kernel, 'companion', companion).name
}

export function seatsIn(kernel: Kernel, room: Id): Colleague[] {
  return kernel.find({ is: 'seat', room })
    .map(({ id }) => ({ id, name: nameOf(kernel, id), role: get(kernel, 'role', get(kernel, 'seat', id).role).name }))
}

/** Whether somebody can only go on once the other has answered, directly or through others. */
export function waitsFor(kernel: Kernel, somebody: Id, other: Id): boolean {
  return kernel.questions({ from: somebody, open: true }).some(({ put }) => {
    const asked = put.at(-1)!.about
    return asked === other || waitsFor(kernel, asked, other)
  })
}
