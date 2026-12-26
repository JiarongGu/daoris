// Stands in for `node:os` in Orca's code for Codex, and in the one file that lists Claude's conversations to count what they took. That
// code always looks in the home folder: `.codex` there is the account of its own that every other one shares its conversations with, and
// `.claude` is where it counts. It offers no setting for either. The host says here which folder has them. Where it has not, the code
// fails, and does not reach for the person's own.
export * from 'node:os'

export const homedir = (): string => process.env.DAORIS_CODEX_PARENT!
