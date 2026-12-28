// By whom something was answered that an agent asked leave for or wanted to know. Of an answer from a phone Orca keeps only through which conversation it came.
// Where it was not the person, ../instead/who-answered.ts writes their name behind that, and a window reads it here.

const BY = ':by:'
export const answeredAs = (callerKey: string, name: string): string => `${callerKey}${BY}${encodeURIComponent(name)}`
/** `phone`, or somebody else by their name there. Nothing where it was answered in the window. */
export function answeredElsewhere(resolvedBy: string | undefined): 'phone' | { name: string } | undefined {
  if (!resolvedBy?.includes(':connector:')) return undefined
  const at = resolvedBy.lastIndexOf(BY)
  return at < 0 ? 'phone' : { name: decodeURIComponent(resolvedBy.slice(at + BY.length)) }
}
