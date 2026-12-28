// What a bot's home has from the beginning, and is theirs to go by: who they are, what they remember, what they know how to do, and what Orca writes there for
// their agent. All else there is something they made. It asks nothing of Node, so a window reads it too.
const OF_HOME = { 'SOUL.md': 'nature', 'MEMORY.md': 'memory', 'MEMORY.md.new': 'memory', memory: 'memory', skills: 'skills', 'AGENTS.md': 'rules', 'CLAUDE.md': 'rules', 'bot.json': 'rules' } as const

/** Which of those a file is, by its path from their home. Nothing for any other. */
export const ownFile = (path: string): 'nature' | 'memory' | 'skills' | 'rules' | undefined => {
  const first = path.split(/[\\/]/)[0]!
  return Object.hasOwn(OF_HOME, first) ? OF_HOME[first as keyof typeof OF_HOME] : undefined
}
