// What an entry of lyntai's says of itself. Lyntai knows it by its words. Who said it, when and of what sort it is stands in its metadata, as in the samples of its forerunner.
import { endOf, type GraphNode, type MemoryItem, type Validity } from 'lyntai'
import { readMatter } from 'lyntai/matters'
import type { Its } from './places.ts'

/** What one is: something kept as it was told, what a dream made out of several, what is not settled yet, or what they went through. */
export type Is = 'fact' | 'dream' | 'matter' | 'lived'
/** Where they are kept: the very words, what is kept of them, and what somebody went through. */
export const SAID = 'said', KEPT = 'kept', LIVED = 'lived'

/** An entry with all that is noted of it. `of` is what it came of, by number. */
export type Entry = Omit<GraphNode, 'metadata'> & { metadata: Readonly<Record<string, string>>; of: number[] }

/** The day by the clock of the computer. */
export const dayOf = (at: Date): string => [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
/** A time as lyntai's feelings write it, by the clock of whoever sits there. Where a thing is gone back over, only what has its time noted so is told with its day and in its place. */
export function momentOf(at: Date): string {
  const offset = -at.getTimezoneOffset(), clock = [Math.trunc(Math.abs(offset) / 60), Math.abs(offset) % 60].map((part) => String(part).padStart(2, '0')).join(':')
  return `${new Date(at.getTime() + offset * 60_000).toISOString().slice(0, -1)}0000${offset < 0 ? '-' : '+'}${clock}`
}
/** When something was said or happened, where that is noted. Of what is kept only the day is. */
export function saidAt({ 'moment.at': moment, at = moment }: Readonly<Record<string, string | undefined>> = {}): Date | undefined {
  const date = at === undefined ? undefined : new Date(/^\d{4}-\d\d-\d\d$/.test(at) ? `${at}T12:00` : at)
  return date && !Number.isNaN(date.getTime()) ? date : undefined
}
export const whenOf = ({ metadata, createdAt }: Pick<Entry, 'metadata' | 'createdAt'>): Date => saidAt(metadata) ?? createdAt

const validityOf = ({ validFrom: from, validTo: to, supersededAt }: Partial<Entry>): Validity => ({ ...(from && { from }), ...(to && { to }), ...(supersededAt && { supersededAt }) })
export const untilOf = (one: Partial<Entry>): Date | undefined => endOf(validityOf(one))

export const holdsAt = (one: Partial<Entry>, at: Date): boolean => { const until = untilOf(one); return !until || until > at }

/** What was said is none of what is remembered of it. What was dreamt is in lyntai's journal, and no entry. */
export const isOf = ({ metadata: { kind } = {}, recheck }: { metadata?: Readonly<Record<string, string | undefined>> | undefined; recheck?: string | undefined }): Exclude<Is, 'dream'> | undefined =>
  kind === 'said' ? undefined : recheck?.startsWith('open-matter') ? 'matter' : kind === 'lived' ? 'lived' : 'fact'
/** The day something that is not settled is to be brought up again, where it has one. */
export const opensOf = (recheck: string | undefined): Date | undefined => readMatter({ recheck } as MemoryItem)?.from

/** All there is of somebody and ever was, in the order it happened. */
export function all({ graph, engine, task }: Pick<Its, 'graph' | 'engine' | 'task'>): Entry[] {
  const { nodes, links } = graph.exportTask(engine.name, task, undefined), from = Map.groupBy(links.filter(({ kind }) => kind === 'comes-from'), (link) => link.from)
  return nodes.map((node) => ({ ...node, metadata: node.metadata ?? {}, of: from.get(node.id)?.map(({ to }) => to) ?? [] })).sort((one, other) => whenOf(one).getTime() - whenOf(other).getTime() || one.id - other.id)
}
