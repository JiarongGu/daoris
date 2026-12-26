// How many tokens the work in Daoris took, and what that would cost at the prices the makers publish. Orca counts it from the files the
// makers' programs keep of every conversation, and here only from those in the host's own folder: see packages/refs/src/codex-home.ts.
import { ClaudeUsageStore, CodexUsageStore, parseCodexUsageRecord, readClaudeUsageScanFile, stopUsageScanWorker, structuredSessionRecoveryOptions, type SessionRecord, type UsageRange } from '@daoris/refs/orca'
import { readFileSync, writeFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { join } from 'node:path'

/** `input` was read anew and `cached` out of what the maker had kept, which costs a tenth or so. */
type Tokens = { input: number; cached: number; output: number }
/** One reply of a model, out of the many that a turn can take. */
type Reply = Tokens & { at: number; model: string | null; effort?: string | undefined }
/** `agent` is whose it was: a conversation can have had several. */
export type Spent = Reply & { agent: string }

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
  let efforts: Record<string, [at: number, agent: string, effort: string | null][]> = {}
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
    /** Says how hard a conversation's model is to think about the words it is about to get, and all it gets by itself after those. Null
     *  where nobody chose that. */
    begins(sessionId: string, agent: string, effort: string | null) {
      const known = (efforts[sessionId] ??= []), [, was, before] = known.at(-1) ?? []
      if (was === agent && before === effort) return
      known.push([Date.now(), agent, effort])
      keep()
    },
    /** Says how hard it does, where nobody chose that and its maker has told by now. */
    thinks(sessionId: string, agent: string, effort: string) {
      const last = efforts[sessionId]?.at(-1)
      if (last?.[1] !== agent || last[2] !== null) return
      last[2] = effort
      keep()
    },
    forget(sessionId: string) {
      if (delete efforts[sessionId]) keep()
    },
    /** What each reply in a conversation took, whichever maker's agent gave it. None of a maker that keeps no such file. */
    async spent(sessionId: string, record: SessionRecord | null): Promise<Spent[]> {
      if (!record) return []
      const before = (record.pastConversations ?? []).map(({ provider: agent, nativeId }) => ({ agent, nativeId })), now = record.providerHandleChain.at(-1)?.handle
      const all = new Map([...before, ...(now ? [now] : [])].map((one) => [`${one.agent}/${one.nativeId}`, one])), known = efforts[sessionId] ?? []
      const replies = await Promise.all([...all.values()].map(async ({ agent, nativeId }): Promise<Spent[]> => {
        const keeps = KEEPS[agent]
        if (!keeps) return []
        const its = { ...record, provider: agent, accountHome: { variable: keeps.variable, path: process.env[keeps.variable]! }, providerHandleChain: [{ handle: { agent, nativeId } }] }
        const { transcriptPath: path } = await structuredSessionRecoveryOptions(its, process.env, { cache: {}, assertCurrent() {} })
        return path ? (await keeps.read(path)).map((one) => ({ ...one, agent, effort: one.effort ?? known.findLast(([at, whose]) => at <= one.at && whose === agent)?.[2] ?? undefined })) : []
      }))
      return replies.flat().sort((one, other) => one.at - other.at)
    },
    async close() {
      for (const store of stores) store.stopScanAdmission()
      over.abort()
      await stopUsageScanWorker()
      await Promise.all(stores.map((store) => store.settleScansForShutdown().then(() => store.flush())))
    }
  }
}

/** Which makers' programs keep files of a conversation, and what those say. They are in the one folder that all accounts of a maker share
 *  for that: the account a conversation was begun with can be gone, and a new one's own folder has nothing until it is first used. */
const KEEPS: Record<string, { variable: string; read(path: string): Promise<Reply[]> } | undefined> = { claude: { variable: 'CLAUDE_CONFIG_DIR', read: fromClaude }, codex: { variable: 'CODEX_HOME', read: fromCodex } }

async function fromClaude(path: string): Promise<Reply[]> {
  return (await readClaudeUsageScanFile(path)).turns.map(({ timestamp, model, ...row }) => ({ at: Date.parse(timestamp), model, ...ofClaude(row) }))
}

async function fromCodex(path: string): Promise<Reply[]> {
  const context = { sessionId: '', rootSessionId: null, sessionCwd: null, currentCwd: null, currentModel: null, previousTotals: null }, replies: Reply[] = []
  let effort: string | undefined
  const file = await open(path)
  for await (const line of file.readLines()) {
    if (line.includes('"turn_context"')) effort = JSON.parse(line).payload?.effort ?? undefined
    const reply = parseCodexUsageRecord(line, context)
    if (reply) replies.push({ at: Date.parse(reply.timestamp), model: reply.model, effort, ...ofCodex(reply) })
  }
  return replies
}
