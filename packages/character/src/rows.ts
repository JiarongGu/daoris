// What lyntai keeps in its tables and has no call for. Entries are read, written and ended by lyntai alone. Here is only asked which ones there are, by what is noted of them, what
// somebody has beside their entries, and what of the words of an entry its own search leaves out.
import { ftsQuery, type GraphNode, type SeedSource } from 'lyntai'
import type { DatabaseSync } from 'node:sqlite'
import { termsOf } from './sure.ts'

/** Which entries: all that is given has to be so. `not` is a kind that they are not of. */
export type Which = { metadata?: Readonly<Record<string, string>>; not?: string; scope?: string; content?: string; occurrence?: string }
export type Tie = { from: number; to: number; kind: string; note: string | null }

/** So many short words of a long text are looked for: each takes a look at every entry, and there are long ones enough. */
const SHORT = 48
const among = (ids: Iterable<number>): string => JSON.stringify([...ids])

export type Rows = ReturnType<typeof openRows>
/** `engine` is under which name the file has the entries. */
export function openRows(db: DatabaseSync, engine: string) {
  function all<Row>(sql: string, values: Record<string, string | number | null | undefined> = {}): Row[] {
    const asked = db.prepare(sql)
    asked.setAllowUnknownNamedParameters(true)
    // The earlier lyntai had the other wordings of an entry as entries of this engine.
    return asked.all({ engine, own: `${engine}/own`, ...Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value ?? null])) }) as Row[]
  }
  const inTask = '+n.engine = @engine AND +n.task_key = @task AND (@scope IS NULL OR n.scope = @scope)'

  /** How lyntai searches here. Its own search has what is authoritative take the first places, whether or not it has the words. And it looks for words of two characters only where nothing has a longer
   *  one, in one entry after the other. So it is asked for more, and only where it can go by its index, and the short words and the other wordings are looked for beside it. */
  const words: SeedSource = {
    name: 'words', kind: 'lexical',
    async seed({ store, query: { taskKey: task, scope, query }, limit }) {
      const match = ftsQuery(query), isAsked = !!query?.trim()
      if (isAsked && (match === undefined || !all(`SELECT 1 FROM lyntai_memory_node_fts f JOIN lyntai_memory_node n ON n.id = f.rowid WHERE lyntai_memory_node_fts MATCH @match AND ${inTask} LIMIT 1`, { task, scope, match }).length)) return []
      const [{ exact }] = all<{ exact: number }>('SELECT count(*) AS exact FROM lyntai_memory_node n WHERE n.engine = @engine AND n.task_key = @task AND n.grade = 2', { task }) as [{ exact: number }]
      const found = (await store.seed(engine, task, scope, query, limit + exact)).filter(({ matched }) => matched !== false), isExact = ({ grade }: GraphNode) => Number(grade === 'authoritative')
      return (isAsked ? found : found.sort((one, other) => isExact(one) - isExact(other))).slice(0, limit)
    }
  }
  const shortWords: SeedSource = {
    name: 'short words', kind: 'lexical',
    async seed({ store, query: { taskKey: task, scope, query }, limit }) {
      const terms = [...termsOf(query ?? '')], every = terms.map((_, at) => at), short = every.filter((at) => terms[at]!.length === 2).slice(0, SHORT)
      if (!terms.length) return []
      const held = (column: string, which: readonly number[]) => which.map((at) => `(${column} LIKE @term${at})`).join(' + ') || '0'
      // What somebody went through is found by the project it was in as well.
      const rows = all<{ id: number; held: number }>(`SELECT id, max(held) AS held FROM (
          SELECT n.id, ${held('n.content', short)} AS held FROM lyntai_memory_node n WHERE n.engine = @engine AND n.task_key = @task AND (@scope IS NULL OR n.scope = @scope) AND ${short.length > 0}
          UNION ALL SELECT n.id, ${held('w.content', every)} FROM lyntai_memory_node w JOIN lyntai_memory_node n ON n.id = CAST(substr(w.occurrence, 5) AS INTEGER) WHERE w.engine = @own AND w.task_key = @task AND ${inTask}
          UNION ALL SELECT n.id, ${held('p.value', every)} FROM lyntai_memory_node_meta p JOIN lyntai_memory_node_meta k ON k.node_id = p.node_id AND k.key = 'kind' AND k.value = 'lived' JOIN lyntai_memory_node n ON n.id = p.node_id WHERE p.key = 'project' AND ${inTask}
        ) WHERE held > 0 GROUP BY id ORDER BY held DESC, id DESC LIMIT @limit`, { task, scope, limit, ...Object.fromEntries(terms.map((term, at) => [`term${at}`, `%${term}%`])) })
      const nodes: GraphNode[] = []
      for (const { id, held } of rows) { const node = await store.get(engine, id); if (node) nodes.push({ ...node, relevance: held / terms.length, matched: true }) }
      return nodes
    }
  }

  return {
    seeds: [words, shortWords],
    ids(task: string, { metadata = {}, not, scope, content, occurrence }: Which = {}): number[] {
      // With a `+` SQLite goes by the one condition that names few, and not through the whole task.
      const noted = Object.entries(metadata), byNoted = noted.length > 0 ? '+' : '', byFew = byNoted || occurrence !== undefined ? '+' : '', by = (is: unknown, sql: string) => (is === undefined ? '' : ` AND ${sql}`)
      return all<{ id: number }>(`SELECT n.id FROM lyntai_memory_node n WHERE ${byNoted}n.engine = @engine AND ${byFew}n.task_key = @task${by(scope, 'n.scope = @scope')}${by(content, 'n.content = @content')}${by(occurrence, 'n.occurrence = @occurrence')}${noted.map((_, at) => ` AND n.id IN (SELECT node_id FROM lyntai_memory_node_meta WHERE key = @key${at} AND value = @value${at})`).join('')}${by(not, "NOT EXISTS (SELECT 1 FROM lyntai_memory_node_meta m WHERE m.node_id = n.id AND m.key = 'kind' AND m.value = @not)")} ORDER BY n.id`,
        { task, scope, content, occurrence, not, ...Object.fromEntries(noted.flatMap(([key, value], at) => [[`key${at}`, key], [`value${at}`, value]])) }).map(({ id }) => id)
    },
    scopes: (task: string): string[] => all<{ scope: string }>('SELECT DISTINCT scope FROM lyntai_memory_node WHERE engine = @engine AND task_key = @task', { task }).map(({ scope }) => scope),
    /** Those whose place was taken by one of these. */
    replacedBy: (ids: Iterable<number>): number[] => all<{ id: number }>('SELECT id FROM lyntai_memory_node WHERE superseded_by IN (SELECT value FROM json_each(@ids)) AND +engine = @engine ORDER BY id DESC', { ids: among(ids) }).map(({ id }) => id),
    /** What leads from these to others, or with `into` from others to these. */
    ties: (ids: Iterable<number>, kind: string, { into = false } = {}): Tie[] => all(`SELECT from_id AS "from", to_id AS "to", kind, note FROM lyntai_memory_edge WHERE ${into ? 'to_id' : 'from_id'} IN (SELECT value FROM json_each(@ids)) AND kind = @kind ORDER BY 1, 2`, { ids: among(ids), kind }),
    /** Lyntai lets go of all the ties of a kind, or of none. */
    untie(pairs: Iterable<readonly [from: number, to: number]>, kind: string): void {
      for (const [from, to] of pairs) all('DELETE FROM lyntai_memory_edge WHERE kind = @kind AND (from_id = @from AND to_id = @to OR from_id = @to AND to_id = @from)', { from, to, kind })
    },
    /** The other wordings that these can be found by. */
    wordings: (task: string, ids: Iterable<number>): { id: number; text: string }[] => all('SELECT CAST(substr(occurrence, 5) AS INTEGER) AS id, content AS text FROM lyntai_memory_node WHERE engine = @own AND task_key = @task AND CAST(substr(occurrence, 5) AS INTEGER) IN (SELECT value FROM json_each(@ids)) ORDER BY lyntai_memory_node.id', { task, ids: among(ids) }),
    /** What is noted of somebody, by names that begin so. It goes with them. */
    notes: (task: string, begins: string): { name: string; value: string }[] => all('SELECT name, value FROM lyntai_memory_note WHERE engine = @engine AND task_key = @task AND substr(name, 1, length(@begins)) = @begins ORDER BY name', { task, begins }),
    note(task: string, name: string, value: string | undefined): void {
      all(value === undefined ? 'DELETE FROM lyntai_memory_note WHERE engine = @engine AND task_key = @task AND name = @name' : 'INSERT OR REPLACE INTO lyntai_memory_note (engine, task_key, name, value) VALUES (@engine, @task, @name, @value)', { task, name, value })
    },
    /** The index only marks what was deleted, and holds its words until this. */
    tidy: (): void => db.exec("INSERT INTO lyntai_memory_node_fts(lyntai_memory_node_fts) VALUES ('optimize')")
  }
}
