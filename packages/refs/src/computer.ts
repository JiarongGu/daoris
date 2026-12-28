/** Sidecars started by Orca, including those finishing an earlier shutdown. */
export const children = new Set<Promise<void>>()
