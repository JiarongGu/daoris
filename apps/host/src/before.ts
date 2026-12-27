// What a folder has from before all of Orca ran here, brought along once: the accounts, the projects with what is known there, and the companions with what
// they remember and may do. Each step is written down in host.json as it is done, so that one that was cut off goes on where it was. All else stays in
// its files as it was, and what of it is not here is told. This can go once nobody has such a folder any more.
import type { Memories, Owner } from '@daoris/character'
import type { PermissionMode, Settings as OrcaSettings } from '@daoris/refs/orca'
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import type { Actions } from './actions.ts'
import type { Companions } from './companions.ts'
import { folderKey, type Projects } from './projects.ts'
import type { openSettings } from './settings.ts'

/** `companions` and `projects` are by the numbers they had. Their memories stay where they are in lyntai, under these. */
export type Before = {
  accounts?: true | undefined
  companions: Readonly<Record<string, { name: string; id?: string | undefined; done?: true | undefined }>>
  projects: Readonly<Record<string, { folder: string; done?: true | undefined }>>
  /** There once all of it is over. */
  left?: Left | undefined
}
/** What is not here any more, or is otherwise than it was, for the person to know. */
export type Left = {
  /** Where all of it still is as it was. */
  files: string[]
  rooms: { id: number; name: string; sessions: string[]; /** Words of the person's that nobody had heard yet. */ unsaid: { text: string; files: string[] }[] }[]
  roles: { name: string; work: string }[]
  /** Those who ask first now since they did so before, by name, and what everybody may do where a role alone was kept to less. */
  kept: { companions: { name: string; permissions: PermissionMode }[]; everybody?: { permissions: PermissionMode; roles: string[] } | undefined }
  /** Two of a name are told apart by another one, and a project without a folder, or whose folder is gone, got one in Daoris's own. */
  renamed: { was: string; name: string }[]
  folders: { name: string; folder: string }[]
}

/** From the one that asks most to the one that asks nothing. */
const MODES: readonly PermissionMode[] = ['ask', 'accept-edits', 'auto', 'full-access']
const least = (modes: readonly PermissionMode[]): PermissionMode | undefined => modes.toSorted((one, other) => MODES.indexOf(one) - MODES.indexOf(other))[0]

/** The name lyntai has for whose it is: what somebody or a project had before goes on being theirs. */
export function taskOf({ companions, projects }: Before, owner: Owner): string {
  const [, is, name] = /^(companion|project)\/([^]*)$/.exec(owner)!
  const [was] = is === 'companion' ? (Object.entries(companions).find(([, { id }]) => id === name) ?? []) : (Object.entries(projects).find(([, { folder }]) => folderKey(folder) === name) ?? [])
  return was === undefined ? owner : `${is}/${was}`
}

/** Lyntai brings its file up to date as it is opened, and no earlier version can open it then. So it is copied first, as it stands. */
export async function copyMemory(data: string): Promise<void> {
  const file = join(data, 'memory.db'), copy = `${file}.before`
  if (!existsSync(join(data, 'daoris.db')) || !existsSync(file) || existsSync(copy)) return
  rmSync(`${copy}.new`, { force: true })
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    await backup(db, `${copy}.new`)
  } finally {
    db.close()
  }
  renameSync(`${copy}.new`, copy)
}

/** The accounts as they were kept then. Their folders are where they were. */
export function accountsBefore(data: string, state: string, { accounts }: Before): Partial<OrcaSettings> {
  const file = join(state, 'settings.db')
  // Without the other file it was brought along before any of this was written down.
  if (accounts || !existsSync(file) || (existsSync(join(state, 'orca-profile-index.json')) && !existsSync(join(data, 'daoris.db')))) return {}
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const { payload = '{}' } = (db.prepare("SELECT payload FROM profile_state_documents WHERE domain = 'settings'").get() ?? {}) as { payload?: string }
    return Object.fromEntries(Object.entries(JSON.parse(payload)).filter(([name]) => /ManagedAccount|^(providerAccountOrder|pausedAccounts|accountCooldowns|accountFallbackCooldowns)$/.test(name)))
  } finally {
    db.close()
  }
}

type Was = {
  is: string; name?: string; removed?: true; title?: string
  nature?: string; face?: string
  folder?: string; memory?: 'daoris' | 'none' | 'documents'; rules?: string
  maker?: string; work?: string; permissions?: PermissionMode
  room?: number; role?: number; companion?: number; choice?: { maker?: string; permissions?: PermissionMode }; session?: { id: string }
  queue?: { text: string; files?: string[] }[]
}

type Parts = { data: string; settings: ReturnType<typeof openSettings>; memories: Memories; companions: Companions; projects: Projects; actions: Actions; /** Orca has it all in its file. */ save(): Promise<void> }
export async function bringAlong({ data, settings, memories, companions, projects, actions, save }: Parts): Promise<void> {
  const note = (what: Partial<Before>) => settings.change({ before: { ...settings.now.before, ...what } }), before = () => settings.now.before
  const file = join(data, 'daoris.db')
  if (!existsSync(file)) return
  if (!before().accounts) {
    await save()
    note({ accounts: true })
  }
  const db = new DatabaseSync(file, { readOnly: true }), rows = db.prepare('SELECT id, attributes FROM identities WHERE version IN (SELECT max(version) FROM identities GROUP BY id) ORDER BY id').all() as { id: number; attributes: string }[]
  const said = new Map((db.prepare('SELECT seq, at FROM messages').all() as { seq: number; at: number }[]).map(({ seq, at }) => [String(seq), at]))
  /** How each room began, which it goes by where it was given no name. */
  const began = new Map((db.prepare("SELECT about, body, min(seq) FROM messages WHERE kind = 'said' AND refused IS NULL GROUP BY about").all() as { about: number; body: string }[]).map(({ about, body }) => [about, String(JSON.parse(body)?.text ?? '').trim().split('\n')[0]!.slice(0, 80)]))
  db.close()
  /** Lyntai had no place then for who said something and why, and when that was is only known of the message it came of. */
  const restate = (owner: Owner) => memories.restate(owner, ({ by, message = '', why }, written) => ({ ...(by ? { by } : {}), at: new Date(said.get(message) ?? written), ...(why ? { note: why } : {}) }))
  const all = new Map(rows.map(({ id, attributes }) => [id, JSON.parse(attributes) as Was])), of = (is: string) => [...all].filter(([, one]) => one.is === is && !one.removed)
  const seats = of('seat').map(([, one]) => one), [[, person] = []] = of('person'), everybody: PermissionMode = person?.permissions ?? 'full-access'
  /** What somebody was kept to there: the person's word for one room goes before the role's, and that before the one for everybody. */
  const mayOf = ({ choice, role }: Was): PermissionMode => choice?.permissions ?? all.get(role ?? 0)?.permissions ?? everybody

  // Nobody may do more than before. A role that was kept to less and is no companion's has nobody left to hold that for but everybody.
  const roles = of('role'), taken = new Set(seats.flatMap(({ companion, role }) => (companion !== undefined && !all.get(companion)?.removed ? role : []))), alone = roles.filter(([id, { permissions }]) => permissions && !taken.has(id) && MODES.indexOf(permissions) < MODES.indexOf(everybody))
  const now = least([everybody, ...alone.map(([, { permissions }]) => permissions!)])!
  await actions['settings.change']({ permissions: now })

  const folders: Left['folders'] = []
  for (const [id, { name = '', folder: had, memory, rules }] of of('project')) {
    const free = join(data, 'projects', name.replace(/[<>:"/\\|?*\p{Cc}]/gu, ' ').trim().replace(/\.+$/, '') || String(id)), isTaken = Object.entries(before().projects).some(([other, { folder }]) => other !== String(id) && folderKey(folder) === folderKey(free))
    const own = had && existsSync(had) ? had : (before().projects[id]?.folder ?? (isTaken ? `${free} ${id}` : free))
    if (own !== had) folders.push({ name, folder: own })
    if (before().projects[id]?.done) continue
    if (own !== had) mkdirSync(own, { recursive: true })
    // Two can have had one folder. It is one project now, with what was known in both.
    const twin = Object.entries(before().projects).some(([other, one]) => other !== String(id) && one.done && folderKey(one.folder) === folderKey(own))
    if (twin) for (const { text, always, by, date, why, until } of await memories.history(`project/${id}`)) { if (until === undefined) await memories.learn(`project/${folderKey(own)}`, { text, always, by, date, why }) }
    else note({ projects: { ...before().projects, [id]: { folder: own } } })
    if (!twin) await restate(`project/${folderKey(own)}`)
    const other = twin ? projects.saysOf(own) : {}, both = [other.rules, rules].filter((one, at, all) => one?.trim() && all.indexOf(one) === at).join('\n')
    projects.say(own, { memory: memory ?? 'daoris', rules: both })
    const { project } = await actions['project.open']({ path: own })
    if (name && !twin) await actions['orca.call']({ method: 'repo.update', params: { repo: `id:${project}`, updates: { displayName: name } } })
    await save()
    note({ projects: { ...before().projects, [id]: { folder: own, done: true } } })
  }

  const kept: Left['kept'] = { companions: [], ...(now === everybody ? {} : { everybody: { permissions: now, roles: alone.map(([, { name = '' }]) => name) } }) }, renamed: Left['renamed'] = []
  for (const [id, { name: was = '', nature, face }] of of('companion')) {
    const theirs = seats.filter(({ companion }) => companion === id), permissions = least(theirs.map(mayOf)), seat = theirs.at(-1), maker = seat?.choice?.maker ?? all.get(seat?.role ?? 0)?.maker
    const there = await companions.list(), known = before().companions[id], held = new Set([...there.filter((one) => one.id !== known?.id && !(known && !known.id && one.name === known.name)).map(({ name }) => name), ...Object.entries(before().companions).flatMap(([other, { name }]) => (other === String(id) ? [] : name))].map((name) => name.toLowerCase()))
    let name = known?.name ?? was
    for (let n = 2; !known && held.has(name.toLowerCase()); n++) name = `${was} ${n}`
    if (name !== was) renamed.push({ was, name })
    if (permissions && permissions !== now) kept.companions.push({ name, permissions })
    if (known?.done && there.some((one) => one.id === known.id)) continue
    // Written down before there is anybody, so that whoever has that name after a cut is this one.
    note({ companions: { ...before().companions, [id]: { name } } })
    const more = { nature, face: face && existsSync(face) ? face : undefined, ...(permissions && permissions !== now ? { permissions } : {}) }
    const made = there.find((one) => one.id === known?.id || one.name === name)?.id ?? (await companions.add({ name, maker, ...more })).id
    await companions.change({ id: made, ...more })
    await save()
    note({ companions: { ...before().companions, [id]: { name, id: made } } })
    await restate(`companion/${made}`)
    await companions.writePage(made)
    note({ companions: { ...before().companions, [id]: { name, id: made, done: true } } })
  }

  const rooms = of('room').map(([id, { name, title, queue = [] }]) => ({ id, name: name || title || began.get(id) || '', sessions: seats.flatMap(({ room, session }) => (room === id && session ? session.id : [])), unsaid: queue.map(({ text, files = [] }) => ({ text, files })) }))
  note({ left: { files: [file, join(data, 'memory.db')].map((one) => `${one}.before`), rooms, roles: roles.map(([, { name = '', work = '' }]) => ({ name, work })), kept, renamed, folders } })
  renameSync(file, `${file}.before`)
}
