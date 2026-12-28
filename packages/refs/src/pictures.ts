// A CLI may receive a screenshot after the plugin that asked for it has already closed.
// Bind it to this opening's directory before sending the command. Only the host creates it.
import { randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export function pictures(name: string): string | undefined {
  if (name === 'browser') return join(tmpdir(), 'orca-browser-screenshots')
  if (name === 'computer') return join(tmpdir(), 'orca-computer-use')
}

export function beginPictures(name: string): void {
  const folder = pictures(name)
  if (!folder) return
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const stat = lstatSync(folder)
  if (!stat.isDirectory() || (process.getuid && stat.uid !== process.getuid())) throw new Error('Unsafe screenshot directory')
  // A host restart with the plugin still enabled keeps Orca's expiry sweep in the same directory.
  const current = currentPictures(name)
  if (current) {
    mkdirSync(current, { recursive: true, mode: 0o700 })
    return
  }
  const id = randomUUID()
  mkdirSync(join(folder, id), { mode: 0o700 })
  writeFileSync(join(folder, 'current'), id, { flag: 'wx', mode: 0o600 })
}

export function currentPictures(name: string): string | undefined {
  const folder = pictures(name)
  if (!folder) return
  try {
    const id = readFileSync(join(folder, 'current'), 'utf8')
    if (/^[a-f0-9-]{36}$/.test(id)) return join(folder, id)
  } catch { /* Closed, or closing. */ }
}
