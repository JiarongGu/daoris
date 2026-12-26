// Stands in for Orca's codex-accounts/login/codex-login-session.ts while it is bundled. On Windows that one runs `codex login` in a
// console window of its own. Neither the address of the page nor the code gets out of there, and for signing in again it knows no other
// way. Codex's own server gives both to whoever asks it and opens nothing. Which accounts there are, and what becomes of one once this
// is over, stays Orca's.
import { CODEX_DISABLE_PLUGINS_ARGS } from '../../../refs/orca/src/main/codex-cli/codex-read-only-app-server-args'
import { resolveCodexCommandAsync } from '../../../refs/orca/src/main/codex-cli/command'
import { runCodexAppServerSession } from '../../../refs/orca/src/main/codex/app-server/codex-app-server-session'
import { readRecord, readString } from '../../../refs/orca/src/main/codex/app-server/codex-item-field-readers'
import type { CodexLoginSessionDependencies } from '../../../refs/orca/src/main/codex-accounts/login/codex-login-types'
import { CODEX_LOGIN_CANCELLED_MESSAGE } from '../../../refs/orca/src/shared/agent-accounts/codex/codex-auth-errors'

export type { CodexLoginChild } from '../../../refs/orca/src/main/codex-accounts/login/codex-login-types'

/** Codex takes its one-time code for a quarter of an hour. The page gets as long. */
export const CODEX_SIGN_IN_MS = 15 * 60_000

type Asked = Pick<CodexLoginSessionDependencies, 'setCancel' | 'onAuthUrl' | 'deviceAuth'>

/** With `deviceAuth` the person takes a code to a page that any device can open. Without it, the page comes back to this computer. */
export async function runCodexLoginSession(home: string, { setCancel, onAuthUrl, deviceAuth }: Asked): Promise<void> {
  const stop = new AbortController(), over = Promise.withResolvers<Record<string, unknown>>()
  let accepted = false
  setCancel(() => {
    if (accepted || stop.signal.aborted) return false
    stop.abort()
    return true
  })
  try {
    const command = await resolveCodexCommandAsync()
    await runCodexAppServerSession({
      command, args: [...CODEX_DISABLE_PLUGINS_ARGS, 'app-server'], cliPath: command, env: { CODEX_HOME: home }, timeoutMs: CODEX_SIGN_IN_MS, signal: stop.signal, experimentalApi: true,
      onNotification(method, params) {
        if (method !== 'account/login/completed') return
        accepted = readRecord(params).success === true
        over.resolve(readRecord(params))
      }
    }, async (codex) => {
      const begun = readRecord(await codex.request('account/login/start', { type: deviceAuth ? 'chatgptDeviceCode' : 'chatgpt' }))
      const url = readString(begun, deviceAuth ? 'verificationUrl' : 'authUrl'), userCode = readString(begun, 'userCode')
      if (!url || (deviceAuth && !userCode)) throw new Error('Codex gave no page to sign in on.')
      if (deviceAuth) deviceAuth.onPrompt({ url, userCode: userCode! })
      else onAuthUrl(url)
      codex.signal?.addEventListener('abort', () => over.resolve({}), { once: true })
      const { success, error } = await over.promise
      if (success !== true) throw new Error(typeof error === 'string' && error ? error : 'Codex did not finish signing in.')
    })
  } catch (error) {
    throw stop.signal.aborted ? new Error(CODEX_LOGIN_CANCELLED_MESSAGE) : error
  }
}
