// A folder from before all of Orca ran here: it opens, and the accounts, the projects and the companions with what they remember are there, once each.
import { openMemories } from '@daoris/character'
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { openHost, place } from './host.ts'

test('what a folder had before is brought along, once', { timeout: 60_000 }, async (t) => {
  const at = place('before')
  mkdirSync(at('data', 'state'), { recursive: true })
  const settings = new DatabaseSync(at('data', 'state', 'settings.db')), account = (id: string) => ({ id, email: `${id}@example.invalid`, managedAuthPath: at('data', 'state', 'claude-profiles', id, 'auth'), createdAt: 1, updatedAt: 1, lastAuthenticatedAt: 1 })
  settings.exec('CREATE TABLE profile_state_documents (domain TEXT PRIMARY KEY, payload TEXT)')
  settings.prepare("INSERT INTO profile_state_documents VALUES ('settings', ?)").run(JSON.stringify({ claudeManagedAccounts: [account('li'), account('wang')], providerAccountOrder: { claude: ['wang', 'li'] }, workspaceDir: 'elsewhere' }))
  settings.close()
  const kernel = new DatabaseSync(at('data', 'daoris.db')), rows = [
    [1, { is: 'person', permissions: 'ask' }], [2, { is: 'companion', name: 'Ann', nature: 'Calm.' }], [3, { is: 'role', name: 'Writer', work: 'Write.', maker: 'codex' }], [4, { is: 'project', name: 'Kitchen', folder: at('workspace') }],
    [5, { is: 'room', project: 4 }], [6, { is: 'seat', room: 5, role: 3, companion: 2 }], [7, { is: 'companion', name: 'Bo', nature: '', removed: true }], [2, { is: 'companion', name: 'Ann', nature: 'Calm, and exact.' }]
  ] as const
  kernel.exec('CREATE TABLE identities (version INTEGER PRIMARY KEY, id INTEGER NOT NULL, at INTEGER NOT NULL, attributes TEXT NOT NULL) STRICT')
  for (const [id, attributes] of rows) kernel.prepare('INSERT INTO identities (id, at, attributes) VALUES (?, 1, ?)').run(id, JSON.stringify(attributes))
  kernel.close()
  const memories = openMemories(at('data', 'memory.db')), by = 'the person'
  await memories.changed('2', { added: [{ text: 'The market is closed on Wednesdays.' }, { text: 'Dinner is at six.' }], removed: [], by })
  await memories.changed('2', { added: [], removed: [{ text: 'Dinner is at six.' }], by })
  await memories.close()

  // What is there after the first start is there after the next, and no more of it.
  for (const start of ['the first', 'the next']) {
    const host = await openHost(t, at), [ann, ...others] = await host.call('companion.list'), { projects } = await host.call('project.list')
    assert.deepEqual([ann.name, ann.nature, ann.maker, others, projects.map(({ folder }: { folder: string }) => folder)], ['Ann', 'Calm, and exact.', 'codex', [], [at('workspace')]], start)
    assert.deepEqual((await host.call('companion.remembers', { companion: ann.id })).memories.map(({ text, isOnPage }: { text: string; isOnPage: boolean }) => [text, isOnPage]), [['The market is closed on Wednesdays.', true]], start)
    assert.deepEqual((await host.call('accounts.list'))[0].accounts.map(({ email }: { email: string }) => email), ['wang@example.invalid', 'li@example.invalid'], start)
    assert.equal((await host.call('settings.read')).permissions, 'ask', start)
    await host.close()
  }
  assert.ok(readdirSync(at('data')).includes('daoris.db.before'), 'nothing of it is thrown away')
})
