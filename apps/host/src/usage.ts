// How many tokens the work in Daoris took, and what that would cost at the prices the makers publish. Orca counts it from the files the
// makers' programs keep of every conversation, and here only from those in the host's own folder: see packages/refs/src/codex-home.ts.
import { ClaudeUsageStore, CodexUsageStore, parseCodexUsageRecord, readClaudeUsageScanFile, stopUsageScanWorker, structuredSessionRecoveryOptions, type SessionRecord, type UsageRange } from '@daoris/refs/orca'
import { readFileSync, writeFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { join } from 'node:path'

/** `input` was read anew and `cached` out of what the maker had kept, which costs a tenth or so. */
type Tokens = { input: number; cached: number; output: number }
/** One reply of a model, out of the many that a turn can take. */
export type Spent = Tokens & { at: number; model: string | null; effort?: string | undefined }
/** From when to when a turn went on. */
export type Span = { from: number; to: number }

type ClaudeTokens = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number }
const ofClaude = ({ inputTokens, outputTokens: output, cacheReadTokens: cached, cacheWriteTokens }: ClaudeTokens): Tokens => ({ input: inputTokens + cacheWriteTokens, cached, output })
/** Codex counts what it had kept among what it read. */
type CodexTokens = { inputTokens: number; outputTokens: number; cachedInputTokens: number }
const ofCodex = ({ inputTokens, outputTokens: output, cachedInputTokens: cached }: CodexTokens): Tokens => ({ input: inputTokens - cached, cached, output })

export function openUsage(state: string) {
  const over = new AbortController()
  const host = {
    signal: over.signal, userDataPath: state,
    // Orca tells projects apart by its own list of them. There is none here, so all of it is counted.
    readCatalog: async () => ({ repoIds: [], worktreesByRepo: [] }),
    claudeProfileDirs: async () => [], openCodeAccountDataDirs: async () => [],
    telemetry: { isEnabled: async () => false, capture: async () => false }
  }
  const claude = new ClaudeUsageStore(host), codex = new CodexUsageStore(host), stores = [claude, codex]

  /** Null for a cost says that no price is known, and `isPart` that the sum lacks some. */
  type Added<Row> = { summary: { sessions: number; estimatedCostUsd: number | null; hasUnpricedModels: boolean }; daily: ({ day: string } & Row)[]; modelBreakdown: ({ label: string; estimatedCostUsd: number | null } & Row)[] }
  const told = <Row>(agent: string, store: typeof claude | typeof codex, { summary, daily, modelBreakdown }: Added<Row>, tokens: (row: Row) => Tokens) => {
    const { lastScanError, lastScanCompletedAt } = store.getScanState()
    return {
      agent, readAt: lastScanCompletedAt, error: lastScanError, conversations: summary.sessions, cost: summary.estimatedCostUsd, isPart: summary.hasUnpricedModels,
      days: daily.map((row) => ({ day: row.day, ...tokens(row) })),
      models: modelBreakdown.map((row) => ({ model: row.label, cost: row.estimatedCostUsd, ...tokens(row) }))
    }
  }

  // Claude's files name the model of a reply, and not how hard it was made to think.
  const file = join(state, 'efforts.json')
  let efforts: Record<string, [at: number, effort: string][]> = {}
  try {
    efforts = JSON.parse(readFileSync(file, 'utf8')) ?? {}
  } catch {
    // There is none yet, or it was cut off as it was written. Nobody is kept from working by that.
  }
  const keep = () => writeFileSync(file, JSON.stringify(efforts))

  return {
    /** Counted from the files anew with `again`, and otherwise where that is more than five minutes ago. */
    async read({ range = '30d', again = false }: { range?: UsageRange; again?: boolean }) {
      await Promise.all(stores.map(async (store) => {
        if (!store.getScanState().enabled) await store.setEnabled(true)
        await store.refresh(again)
      }))
      return [told('claude', claude, claude.getSnapshot('all', range, 0), ofClaude), told('codex', codex, codex.getSnapshot('all', range, 0), ofCodex)]
    },
    /** Says how hard a conversation's model thinks from now on. */
    thinks(sessionId: string, effort: string) {
      const known = (efforts[sessionId] ??= [])
      if (known.at(-1)?.[1] === effort) return
      known.push([Date.now(), effort])
      keep()
    },
    forget(sessionId: string) {
      if (delete efforts[sessionId]) keep()
    },
    /** What each reply in a conversation took. None where the maker keeps no such file. What is chosen in the middle of a turn holds from
     *  the next, so `turnsBackTo` is asked for them, the last one first, back to the one that was under way then. */
    async spent(sessionId: string, record: SessionRecord | null, env: NodeJS.ProcessEnv, turnsBackTo: (since: number) => Promise<readonly Span[]>): Promise<Spent[]> {
      const { transcriptPath: path } = await structuredSessionRecoveryOptions(record, env, { cache: {}, assertCurrent() {} })
      if (!path) return []
      const replies = record?.provider === 'claude' ? (await readClaudeUsageScanFile(path)).turns.map(({ timestamp, model, ...row }): Spent => ({ at: Date.parse(timestamp), model, ...ofClaude(row) })) : await fromCodex(path)
      const known = efforts[sessionId] ?? [], [, changed] = known
      // One that never changed holds for all of them.
      const turns = changed && replies.some(({ effort }) => !effort) ? await turnsBackTo(changed[0]) : []
      return replies.map((one) => {
        // The first of a turn can be stamped a moment before the host saw that begin, and is in none then. It is not the one's before.
        const from = turns.find(({ from, to }) => from <= one.at && one.at <= to)?.from ?? one.at
        // Of the first turn it is only known once that is under way.
        const [, effort] = known.findLast(([at]) => at <= from) ?? known.find(([at]) => at <= one.at) ?? []
        return { ...one, effort: one.effort ?? effort }
      })
    },
    async close() {
      for (const store of stores) store.stopScanAdmission()
      over.abort()
      await stopUsageScanWorker()
      await Promise.all(stores.map((store) => store.settleScansForShutdown().then(() => store.flush())))
    }
  }
}

async function fromCodex(path: string): Promise<Spent[]> {
  const context = { sessionId: '', rootSessionId: null, sessionCwd: null, currentCwd: null, currentModel: null, previousTotals: null }, replies: Spent[] = []
  let effort: string | undefined
  const file = await open(path)
  for await (const line of file.readLines()) {
    if (line.includes('"turn_context"')) effort = JSON.parse(line).payload?.effort ?? undefined
    const reply = parseCodexUsageRecord(line, context)
    if (reply) replies.push({ at: Date.parse(reply.timestamp), model: reply.model, effort, ...ofCodex(reply) })
  }
  return replies
}
