// What a folder has from before all of Orca ran here, brought along once: the accounts, the projects, and the companions with what they remember. All else
// stays in its files as it was. This can go once nobody has such a folder any more.
import type { PermissionMode, Settings } from '@daoris/refs/orca'
import { existsSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Actions } from './actions.ts'
import type { Companions } from './companions.ts'

/** The accounts as they were kept then. Their folders are where they were. */
export function accountsBefore(state: string): Partial<Settings> {
  const file = join(state, 'settings.db')
  if (existsSync(join(state, 'orca-profile-index.json')) || !existsSync(file)) return {}
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const { payload = '{}' } = (db.prepare("SELECT payload FROM profile_state_documents WHERE domain = 'settings'").get() ?? {}) as { payload?: string }
    return Object.fromEntries(Object.entries(JSON.parse(payload)).filter(([name]) => /ManagedAccount|^(providerAccountOrder|pausedAccounts|accountCooldowns|accountFallbackCooldowns)$/.test(name)))
  } finally {
    db.close()
  }
}

type Was = { is: string; name?: string; nature?: string; face?: string; folder?: string; removed?: true; maker?: string; role?: number; companion?: number; choice?: { maker?: string }; permissions?: PermissionMode }

export async function bringAlong({ data, companions, actions }: { data: string; companions: Companions; actions: Actions }): Promise<void> {
  const file = join(data, 'daoris.db')
  if (!existsSync(file)) return
  const db = new DatabaseSync(file), rows = db.prepare('SELECT id, attributes FROM identities WHERE version IN (SELECT max(version) FROM identities GROUP BY id)').all() as { id: number; attributes: string }[]
  db.close()
  const all = new Map(rows.map(({ id, attributes }) => [id, JSON.parse(attributes) as Was])), of = (is: string) => [...all].filter(([, one]) => one.is === is && !one.removed)
  const [[, person] = []] = of('person')
  if (person?.permissions) await actions['settings.change']({ permissions: person.permissions })
  for (const [, { folder }] of of('project')) if (folder && existsSync(folder)) await actions['project.open']({ path: folder })
  // Where this was cut off before, some of them are there.
  const there = new Set((await companions.list()).map(({ name }) => name))
  for (const [id, { name = '', nature, face }] of of('companion')) {
    if (there.has(name)) continue
    const seat = of('seat').findLast(([, one]) => one.companion === id)?.[1], maker = seat?.choice?.maker ?? all.get(seat?.role ?? 0)?.maker
    const { id: companion } = await companions.add({ name, nature, face: face && existsSync(face) ? face : undefined, maker })
    for (const { text, until } of await companions.rememberedBefore(id)) if (until === undefined) await actions['orca.call']({ method: 'bots.memory.edit', params: { botId: companion, text } })
  }
  renameSync(file, `${file}.before`)
}
