// A folder from before all of Orca ran here: it opens, and the accounts, the projects and the companions with what they remember are there, once each.
import { openMemories } from '@daoris/character'
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { openHost, place } from './host.ts'

test('what a folder had before is brought along, once, and nobody may do more than they might', { timeout: 60_000 }, async (t) => {
  const at = place('before')
  mkdirSync(at('data', 'state'), { recursive: true })
  const settings = new DatabaseSync(at('data', 'state', 'settings.db')), account = (id: string) => ({ id, email: `${id}@example.invalid`, managedAuthPath: at('data', 'state', 'claude-profiles', id, 'auth'), createdAt: 1, updatedAt: 1, lastAuthenticatedAt: 1 })
  settings.exec('CREATE TABLE profile_state_documents (domain TEXT PRIMARY KEY, payload TEXT)')
  settings.prepare("INSERT INTO profile_state_documents VALUES ('settings', ?)").run(JSON.stringify({ claudeManagedAccounts: [account('li'), account('wang')], providerAccountOrder: { claude: ['wang', 'li'] }, workspaceDir: 'elsewhere' }))
  settings.close()
  const kernel = new DatabaseSync(at('data', 'daoris.db')), rows = [
    [1, { is: 'person', permissions: 'full-access' }], [2, { is: 'companion', name: 'Ann', nature: 'Calm.' }], [3, { is: 'role', name: 'Writer', work: 'Write.', maker: 'codex', permissions: 'accept-edits' }], [4, { is: 'project', name: 'Kitchen', folder: at('workspace'), rules: 'Keep the negatives.' }],
    [5, { is: 'room', name: 'Dinner', project: 4, queue: [{ id: 'a', at: 1, text: 'And the wine?' }] }], [6, { is: 'seat', room: 5, role: 3, companion: 2, choice: { permissions: 'ask' }, session: { id: 'old', told: 1 } }], [8, { is: 'companion', name: 'Ann', nature: '' }], [9, { is: 'project', name: 'Ideas', memory: 'none' }], [10, { is: 'room' }], [7, { is: 'companion', name: 'Bo', nature: '', removed: true }], [2, { is: 'companion', name: 'Ann', nature: 'Calm, and exact.' }]
  ] as const
  kernel.exec('CREATE TABLE identities (version INTEGER PRIMARY KEY, id INTEGER NOT NULL, at INTEGER NOT NULL, attributes TEXT NOT NULL) STRICT; CREATE TABLE messages (seq INTEGER PRIMARY KEY, at INTEGER NOT NULL, about INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL, refused TEXT) STRICT')
  for (const [about, text] of [[5, 'What shall we eat?'], [10, 'Sort them.\nBy day.'], [10, 'Done.']]) kernel.prepare("INSERT INTO messages (at, about, kind, body) VALUES (1, ?, 'said', ?)").run(about!, JSON.stringify({ text }))
  for (const [id, attributes] of rows) kernel.prepare('INSERT INTO identities (id, at, attributes) VALUES (?, 1, ?)').run(id, JSON.stringify(attributes))
  kernel.close()
  const memories = openMemories(at('data', 'memory.db')), by = 'the person'
  await memories.changed('companion/2', { added: [{ text: 'The market is closed on Wednesdays.' }, { text: 'Dinner is at six.' }], removed: [], by })
  await memories.changed('companion/2', { added: [], removed: [{ text: 'Dinner is at six.' }], by })
  await memories.changed('companion/8', { added: [{ text: 'Is the other Ann.' }], removed: [], by })
  await memories.learn('project/4', { text: 'No filters.', always: true, by })
  await memories.close()
  // Whoever wrote it then noted nothing there of the version it was.
  const old = new DatabaseSync(at('data', 'memory.db'))
  old.exec('PRAGMA user_version = 0')
  old.close()

  // What is there after the first start is there after the next, and no more of it. The third time it was cut off as Ann had just been made.
  for (const start of ['the first', 'the next', 'one after a cut']) {
    if (start === 'one after a cut') {
      renameSync(at('data', 'daoris.db.before'), at('data', 'daoris.db'))
      const host = JSON.parse(readFileSync(at('data', 'host.json'), 'utf8'))
      writeFileSync(at('data', 'host.json'), JSON.stringify({ ...host, before: { accounts: true, projects: host.before.projects, companions: { ...host.before.companions, 2: { name: 'Ann' } } } }))
    }
    const host = await openHost(t, at), all = await host.call('companion.list'), [ann, other] = all, { projects } = await host.call('project.list')
    assert.deepEqual(all.map(({ name, nature, maker, permissions }: any) => [name, nature, maker, permissions]), [['Ann', 'Calm, and exact.', 'codex', 'ask'], ['Ann 2', '', 'claude', undefined]], start)
    assert.deepEqual(projects.map(({ name, folder, memory, rules }: any) => [name, folder, memory, rules]), [['Kitchen', at('workspace'), 'daoris', 'Keep the negatives.'], ['Ideas', at('data', 'projects', 'Ideas'), 'none', undefined]], start)
    const kept = async (companion: string) => (await host.call('companion.remembers', { companion })).memories.map(({ text, until, isOnPage }: any) => [text, until === undefined, isOnPage])
    assert.deepEqual(await kept(ann.id), [['The market is closed on Wednesdays.', true, true], ['Dinner is at six.', false, false]], start)
    assert.deepEqual(await kept(other.id), [['Is the other Ann.', true, true]], start)
    assert.deepEqual((await host.call('project.remembers', { project: projects[0].id })).memories.map(({ text }: { text: string }) => text), ['No filters.'], start)
    assert.deepEqual((await host.call('accounts.list'))[0].accounts.map(({ email }: { email: string }) => email), ['wang@example.invalid', 'li@example.invalid'], start)
    const { permissions, left } = await host.call('settings.read')
    assert.equal(permissions, 'full-access', start)
    assert.deepEqual([left.rooms, left.renamed, left.kept], [[{ id: 5, name: 'Dinner', sessions: ['old'], unsaid: [{ text: 'And the wine?', files: [] }] }, { id: 10, name: 'Sort them.', sessions: [], unsaid: [] }], [{ was: 'Ann', name: 'Ann 2' }], { companions: [{ name: 'Ann', permissions: 'ask' }] }], start)
    await host.close()
  }
  assert.deepEqual(readdirSync(at('data')).filter((name) => name.includes('.before')).sort(), ['daoris.db.before', 'memory.db.before'], 'nothing of it is thrown away')
})
