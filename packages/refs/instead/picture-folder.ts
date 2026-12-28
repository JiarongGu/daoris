// Only for Orca's CLI screenshot writer. It still checks the directory, its owner and its
// permissions, but must never recreate a directory that the host has withdrawn.
export * from 'node:fs'
export const mkdirSync: typeof import('node:fs').mkdirSync = () => undefined
