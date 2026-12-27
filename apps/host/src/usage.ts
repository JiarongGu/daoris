// How many tokens the work in Daoris took, and what that would cost at the prices the makers publish. Orca counts it from the files the
// makers' programs keep of every conversation, and here only from those in the host's own folder: see packages/refs/src/codex-home.ts.
import { invokeHostUsageAnalytics, parseCodexUsageRecord, readClaudeUsageScanFile, structuredSessionRecoveryOptions, type SessionRecord, type UsageRange } from '@daoris/refs/orca'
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
type Counted = ClaudeTokens & CodexTokens
/** Codex counts what it had kept among what it read. */
type CodexTokens = { inputTokens: number; outputTokens: number; cachedInputTokens: number }
const ofCodex = ({ inputTokens, outputTokens: output, cachedInputTokens: cached }: CodexTokens): Tokens => ({ input: inputTokens - cached, cached, output })

export function openUsage(state: string) {
  /** Null for a cost says that no price is known, and `isPart` that the sum lacks some. */
  type Added = { summary: { sessions: number; estimatedCostUsd: number | null; hasUnpricedModels: boolean }; daily: ({ day: string } & Counted)[]; modelBreakdown: ({ label: string; estimatedCostUsd: number | null } & Counted)[] }
  async function counted(agent: 'claude' | 'codex', range: UsageRange, again: boolean) {
    const ask = (what: string, params?: object): Promise<any> => invokeHostUsageAnalytics({ method: `${agent}Usage:${what}`, params })
    await ask('setEnabled', { enabled: true })
    await ask('refresh', { force: again })
    const { lastScanError, lastScanCompletedAt } = await ask('getScanState'), { summary, daily, modelBreakdown }: Added = await ask('getSnapshot', { scope: 'all', range, limit: 0 }), tokens = agent === 'claude' ? ofClaude : ofCodex
    return {
      agent, readAt: lastScanCompletedAt as number | null, error: lastScanError as string | null, conversations: summary.sessions, cost: summary.estimatedCostUsd, isPart: summary.hasUnpricedModels,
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
    read: async ({ range = '30d', again = false }: { range?: UsageRange; again?: boolean }) => ({ makers: await Promise.all([counted('claude', range, again), counted('codex', range, again)]) }),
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
