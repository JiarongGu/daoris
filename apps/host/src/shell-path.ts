// Tools that the person put on PATH only in the profile of their shell. A program that a window starts has no such PATH, and without them the
// agents would not find what the person does.
import { hydrateShellPath, mergePathSegments, selectWindowsShell } from '@daoris/refs/orca'

/** Takes PATH as the person's shell has it into this process, as Orca does as it opens, and nothing else that their profile sets. */
export async function takeShellPath(): Promise<void> {
  const isWindows = process.platform === 'win32', { shell, fallback } = isWindows ? selectWindowsShell({ shell: 'powershell.exe', implementation: 'auto' }) : {}
  let found = await hydrateShellPath(shell ? { shellOverride: shell } : {})
  if (found.failureReason === 'spawn_error' && fallback) found = await hydrateShellPath({ shellOverride: fallback })
  if (found.ok) mergePathSegments(found.segments)
  else console.warn(`PATH stays as Daoris was given it, for the person's shell did not say its own: ${found.failureReason}`)
}
