// Stands in for Orca's codex-accounts/login/codex-login-session.ts while it is bundled. On Windows that one runs `codex login` in a
// console window of its own. Neither the address of the page nor the code gets out of there, and for signing in again it knows no other
// way. Codex's own server gives both to whoever asks it and opens nothing. Which accounts there are, and what becomes of one once this
// is over, stays Orca's.
//
// Orca holds on to Codex's accounts for as long as this takes. Work whose account is used up would wait for somebody to come back from
// a page, and choosing another account would end the sign-in. So the person signs in to a folder of its own first, with nothing held,
// and Orca is called on once that is done, to take over what is in there.
import { copyFileSync, existsSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { CODEX_DISABLE_PLUGINS_ARGS } from '../../../refs/orca/src/main/codex-cli/codex-read-only-app-server-args'
import { resolveCodexCommandAsync } from '../../../refs/orca/src/main/codex-cli/command'
import { runCodexAppServerSession } from '../../../refs/orca/src/main/codex/app-server/codex-app-server-session'
import { readRecord, readString } from '../../../refs/orca/src/main/codex/app-server/codex-item-field-readers'
import { CodexManagedHomeLifecycle } from '../../../refs/orca/src/main/codex-accounts/managed-homes/codex-managed-home-lifecycle'
import { CodexManagedHomePath } from '../../../refs/orca/src/main/codex-accounts/managed-homes/codex-managed-home-path'
import { readNetworkProxySettings } from '../../../refs/orca/src/main/browser/network/execution-routes/browser-network-proxy-settings-source'
import { buildConfiguredProxyEnv } from '../../../refs/orca/src/shared/network/network-proxy'

export * from '../../../refs/orca/src/main/codex-accounts/login/codex-login-session'

/** Codex waits ten minutes for its page to come back, and takes its one-time code for a quarter of an hour. */
export const CODEX_SIGN_IN_MS = { page: 10 * 60_000, code: 15 * 60_000 }

type Asked = { way: keyof typeof CODEX_SIGN_IN_MS; signal: AbortSignal; onPage(page: { url: string; code?: string | undefined }): void }

/** Has the person sign in to that folder: on a page that comes back to this computer, or on one that any device can open, with a code. */
export async function signInToCodex(home: string, { way, signal, onPage }: Asked): Promise<void> {
  const over = Promise.withResolvers<Record<string, unknown>>(), byCode = way === 'code'
  const command = await resolveCodexCommandAsync()
  await runCodexAppServerSession({
    command, args: [...CODEX_DISABLE_PLUGINS_ARGS, 'app-server'], cliPath: command, env: { ...buildConfiguredProxyEnv(readNetworkProxySettings()), CODEX_HOME: home }, timeoutMs: CODEX_SIGN_IN_MS[way], signal, experimentalApi: true,
    onNotification: (method, params) => void (method === 'account/login/completed' && over.resolve(readRecord(params)))
  }, async (codex) => {
    const begun = readRecord(await codex.request('account/login/start', { type: byCode ? 'chatgptDeviceCode' : 'chatgpt' }))
    const url = readString(begun, byCode ? 'verificationUrl' : 'authUrl'), code = byCode ? readString(begun, 'userCode') : undefined
    if (!url || (byCode && !code)) throw new Error('Codex gave no page to sign in on.')
    onPage({ url, code: code ?? undefined })
    codex.signal?.addEventListener('abort', () => over.resolve({}), { once: true })
    const { success, error } = await over.promise
    if (success !== true) throw new Error(typeof error === 'string' && error ? error : 'Codex did not finish signing in.')
  })
}

let signedIn: { home: string; into(folder: string): void } | undefined
/** Has Orca take over what the person signed in to there, by whatever `take` asks of it. `into` is told which folder it goes to, before it does. */
export async function handOver<T>(home: string, into: (folder: string) => void, take: () => Promise<T>): Promise<T> {
  signedIn = { home, into }
  try {
    return await take()
  } finally {
    signedIn = undefined
  }
}
/** Orca calls this to have a folder of its own signed in to. */
export async function runCodexLoginSession(home: string): Promise<void> {
  if (!signedIn) throw new Error('nobody has signed in to Codex')
  signedIn.into(home)
  copyFileSync(join(signedIn.home, 'auth.json'), join(home, 'auth.json'))
}
/** Takes away such a folder, where Orca did not get to the end of it. `isKept` says that there is an account of that id. */
export async function undoHandOver(folder: string, accountId: string, isKept: boolean): Promise<void> {
  // An account that is signed in to again has a folder for that inside its own.
  if (basename(folder) !== 'home') await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  else if (!isKept && existsSync(folder)) await new CodexManagedHomeLifecycle(new CodexManagedHomePath()).safeRemove(folder, accountId)
}
