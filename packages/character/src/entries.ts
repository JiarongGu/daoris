// What an entry of lyntai's says of itself. Lyntai knows it by its words. Who said it, when and of what sort it is stands in its metadata, as in the samples of its forerunner.
import { admits, endOf, flatten, validityOf, type GraphNode, type MemoryItem } from 'lyntai'
import { readMatter } from 'lyntai/matters'
import { createHash, randomUUID } from 'node:crypto'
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

/** A day or a time as somebody writes it who says nothing of where: it is that of whoever sits here. Lyntai takes it for one of Greenwich. */
export const hereOf = (text: string): string => (/^\d{4}-\d\d-\d\d([T ]\d\d:\d\d(:\d\d(\.\d+)?)?)?$/i.test(text.trim()) ? ((date) => (Number.isNaN(date.getTime()) ? text : date.toISOString()))(new Date(text.trim().length > 10 ? text.trim().replace(' ', 'T') : `${text.trim()}T00:00`)) : text)

export const untilOf = (one: Entry): Date | undefined => endOf(validityOf(one) ?? {})
export const holdsAt = (one: Entry, at: Date): boolean => admits('current', validityOf(one), at)

/** So much of one thing is told wherever it is not opened. Of what is longer that is the beginning and the end, where it often stands what is to be kept in mind of it. */
export const BRIEF = 400
const HEAD = 260, AND = ' … '
export function briefOf(text: string): string {
  const line = flatten(text), whole = (part: string) => part.replace(/^[\udc00-\udfff]|[\ud800-\udbff]$/g, '').trim()
  return line.length <= BRIEF ? line : `${whole(line.slice(0, HEAD))}${AND}${whole(line.slice(HEAD - BRIEF))}`
}
/** The same with the words that something was found by, where they stand between the two. */
export const briefWith = (brief: string, found: string): string => (brief.includes(flatten(found)) ? brief : brief.includes(AND) ? brief.replace(AND, () => `${AND}${flatten(found)}${AND}`) : brief.endsWith('…') ? `${brief} ${flatten(found)}…` : brief)

/** By what lyntai tells an entry from others in the same words. That has to be short, and a folder can be of any length. */
export const occurrenceOf = (...parts: string[]): string => { const all = parts.join('/'); return all.length <= 200 ? all : createHash('sha256').update(all).digest('hex') }
/** The same for words that are written down once more. They are the entry that holds. Once that is over it stays so, and they are another one from then on. */
export function occurrenceIn(there: readonly Entry[], text: string, at: Date): string | undefined {
  const same = there.filter((one) => one.content === text && isOf(one) === 'fact'), held = same.find((one) => holdsAt(one, at))
  return held ? held.occurrence : same.some(({ scope }) => scope === KEPT) ? randomUUID() : undefined
}

/** What was said is none of what is remembered of it. What was dreamt is in lyntai's journal, and no entry. */
export const isOf = ({ metadata: { kind } = {}, recheck }: { metadata?: Readonly<Record<string, string | undefined>> | undefined; recheck?: string | undefined }): Exclude<Is, 'dream'> | undefined =>
  kind === 'said' ? undefined : readMatter({ recheck } as MemoryItem) ? 'matter' : kind === 'lived' ? 'lived' : 'fact'
/** The day something that is not settled is to be brought up again, where it has one. */
export const opensOf = (recheck: string | undefined): Date | undefined => readMatter({ recheck } as MemoryItem)?.from

/** All there is of somebody and ever was, in the order it happened. */
export function all({ graph, engine, task }: Pick<Its, 'graph' | 'engine' | 'task'>): Entry[] {
  const { nodes, links } = graph.exportTask(engine.name, task, undefined), from = Map.groupBy(links.filter(({ kind }) => kind === 'comes-from'), (link) => link.from)
  return nodes.map((node) => ({ ...node, metadata: node.metadata ?? {}, of: from.get(node.id)?.map(({ to }) => to) ?? [] })).sort((one, other) => whenOf(one).getTime() - whenOf(other).getTime() || one.id - other.id)
}
