// What the plugins for chat applications have in common, tried once with an application that is none.
import assert from 'node:assert/strict'
import test from 'node:test'
import { chat, type App, type Bot, type Found, type Stands } from '../src/chat.ts'
import { openPlugins, read, type Row } from '../src/index.ts'

type Kept = { id: string; bot: string }
const soon = () => new Promise((next) => setTimeout(next, 5))
/** Ann and Bo with that application open. `keys` are those that are kept, and what a companion is said to have there is `telegramBots`, as Orca has it for one of
 *  them. `slow` holds up the answer to a key that was put in. */
async function opened({ guests = [], found = [], apps = ['calls'] }: { guests?: Bot['members']; found?: readonly Found[]; apps?: string[] } = {}) {
  const bots: Bot[] = ['Ann', 'Bo'].map((name) => ({ id: name.toLowerCase(), name, agent: 'claude', folder: '', folderWorkspaceId: '', telegramBots: [], members: name === 'Ann' ? guests : [] }))
  const asked: { method: string; params: any }[] = [], its = { keys: [] as Kept[], shut: undefined as string | undefined, stuck: false, slow: undefined as Promise<void> | undefined, posts: undefined as Error | undefined }
  const known = (id: string) => bots.find((one) => one.id === id)!
  const app = (source: string): App => ({
    source, none: { telegramBots: [] }, most: 2, hasGroups: true,
    read: async (all) => all.flatMap((bot) => bot.telegramBots!.map(({ telegramBotId: id }) => ({ id, bot, name: `@${id}`, isKnown: true, stands: (its.shut ? 'unread' : its.keys.some((one) => one.id === id) ? 'on' : 'gone') as Stands }))),
    begin: ({ came }, bot, link) => ({
      see: () => ({ id: 'key', parts: [], presses: [] }),
      async hear(_, { key = '' }) {
        await its.slow
        its.keys.push({ id: key, bot: bot.id })
        known(bot.id).telegramBots = [...known(bot.id).telegramBots!.filter(({ telegramBotId }) => telegramBotId !== (link?.id ?? key)), { telegramBotId: key, botUsername: key }]
        await came(key)
      }
    }),
    async takeOff(_, { id, bot }) {
      if (its.shut) throw new Error(its.shut)
      if (its.stuck) throw new Error('the file is in use')
      its.keys = its.keys.filter((one) => one.id !== id)
      known(bot.id).telegramBots = known(bot.id).telegramBots!.filter(({ telegramBotId }) => telegramBotId !== id)
    },
    press: async () => {}, others: async () => found
  })
  const plugins = openPlugins({
    plugins: apps.map((id) => chat({ id, name: id, does: '', wants: '', icon: 'send', wakes: [id] }, app(id), '')), opened: apps, keep() {}, wake() {}, forget: async () => { its.keys = [] }, changed() {}, failed() {},
    async ask(method, params: any) {
      asked.push({ method, params })
      if (method === 'bots.list') return { bots: structuredClone(bots) }
      if (method === 'connector.postOwner') { if (its.posts) throw its.posts; return { source: 'telegram' } }
      // As Orca changes who can speak to a bot: from what it has now, and never by a whole list.
      const { removeMembers = [], addMembers = [], ...others } = params.updates, bot = known(params.botId)
      Object.assign(bot, others, { members: [...bot.members!.filter((one) => !removeMembers.some((gone: { id: string; source: string; workspaceId: string }) => gone.id === one.id && gone.source === one.source && gone.workspaceId === one.workspaceId)), ...addMembers] })
      return {}
    }
  })
  plugins.start()
  await soon()
  const [first = ''] = apps, list = (plugin = first) => plugins.list().find(({ id }) => id === plugin)!
  return {
    its, asked, known, plugins, list, row: (id: string, plugin = first) => list(plugin).rows.find((one) => one.id === id), press: (does: string, on?: string, written?: Record<string, string>, plugin = first) => plugins.press({ plugin, does, on, with: written }),
    /** Connects one with this key, without a hand on anything else. */
    async join(bot: string, key: string, plugin = first) { await plugins.press({ plugin, does: 'join', on: bot }); await plugins.press({ plugin, does: 'next', with: { key } }); await plugins.press({ plugin, does: 'leave' }) }
  }
}
const said = (row: Row | undefined) => read(row?.help ?? '', 'en'), labels = (row: Row | undefined) => row!.presses!.map(({ does }) => does)

test('whoever is let in or taken out is the only one that changes, also where two applications are at it at once', async () => {
  const sam = (source: string) => ({ id: '51', name: 'Sam', source, workspaceId: '7' }), { join, press, known, plugins } = await opened({ guests: [sam('calls'), sam('mail')], apps: ['calls', 'mail'] })
  await join('ann', '7')
  await soon()
  await plugins.press({ plugin: 'mail', does: 'wake', on: 'ann' })
  await Promise.all([press('drop', 'ann/7/51'), press('drop', 'ann/7/51', {}, 'mail')])
  assert.deepEqual(known('ann').members, [])
})

test('two of the same name are told apart as they are let in and after that, and a group is let in as one', async () => {
  const where = { source: 'calls', workspaceId: '7' }, found: Found[] = [{ id: '51', name: 'Alex', handle: '@first', ...where }, { id: '52', name: 'Alex', handle: '@second', ...where }, { id: 'ou_0123456789abcdef', name: 'Kim', ...where }, { id: 'oc_1', name: 'Round table', kind: 'group', ...where }], { join, press, row, known } = await opened({ found })
  await join('ann', '7')
  await press('who', '7')
  const rows = () => row('7')!.below!.rows
  assert.deepEqual(rows().map(({ name, detail, presses }) => [name, read(detail ?? '', 'en'), read(presses![0]!.sure!.title, 'en')]), [
    ['Alex', '@first', 'Let Alex (@first) speak to Ann too?'], ['Alex', '@second', 'Let Alex (@second) speak to Ann too?'], ['Kim', '', 'Let Kim speak to Ann too?'],
    ['Round table', 'A group: whoever is in it calls them there', 'Let everybody in “Round table” speak to Ann?']
  ])
  await press('let', 'ann/7/52')
  await press('let', 'ann/7/oc_1')
  assert.deepEqual(known('ann').members, [{ id: '52', name: 'Alex (@second)', ...where }, { id: 'oc_1', name: 'Round table', kind: 'group', ...where }])
})

test('one whose key could not be deleted is still there and can be taken off again, and the plugin is not closed over it', async () => {
  const { join, press, row, its, plugins, list } = await opened()
  await join('ann', '7')
  its.stuck = true
  await press('off', '7')
  assert.match(said(row('7')), /was not taken off/)
  assert.ok(labels(row('7')).includes('off'))
  await assert.rejects(plugins.close({ plugin: 'calls' }), /in use/)
  assert.deepEqual([list().isOpen, list().rows.length, its.keys.length], [true, 2, 1])
  its.stuck = false
  await press('off', '7')
  assert.deepEqual([row('7'), its.keys], [undefined, []])
})

test('what is still on its way as the person leaves or closes the plugin is taken back once it is there, and one that was there before stays', async () => {
  const { join, press, its, known, plugins } = await opened()
  await join('ann', '7')
  const late = async (act: () => Promise<unknown>, on = 'bo', key = '8') => {
    let go = () => {}
    its.slow = new Promise((next) => { go = next })
    await press('join', on)
    const coming = press('next', undefined, { key })
    await soon()
    const over = act()
    go()
    await Promise.all([coming, over])
  }
  await late(() => press('leave'))
  assert.deepEqual([its.keys.map(({ id }) => id), known('bo').telegramBots], [['7'], []])
  await late(() => press('leave'), '7', '7')
  assert.equal(known('ann').telegramBots!.length, 1)
  await late(() => plugins.close({ plugin: 'calls' }))
  assert.deepEqual([its.keys, known('ann').telegramBots, known('bo').telegramBots], [[], [], []])
})

test('where the keys cannot be read nobody is said to be taken off, connecting one again says whom else that concerns, and closing the plugin is rid of all', async () => {
  const { join, row, its, plugins, press, known } = await opened({ guests: [{ id: '51', name: 'Sam', source: 'calls', workspaceId: '7' }] })
  await join('ann', '7')
  await join('bo', '8')
  its.shut = 'credentials_unreadable'
  await press('look', '7')
  const [again] = row('7')!.presses!
  assert.deepEqual([labels(row('7')), read(again!.sure!.text, 'en')], [['join'], 'All the keys that are kept are replaced. Bo are here too, and have to be connected once more after that.'])
  assert.match(said(row('7')), /Bo will have to be connected/)
  // With new ones there the other is there no more, and that is said.
  its.shut = undefined
  its.keys = [{ id: '7', bot: 'ann' }]
  await press('look', '7')
  assert.match(said(row('8')), /hears nothing/)
  its.shut = 'credentials_unreadable'
  await plugins.close({ plugin: 'calls' })
  assert.deepEqual([its.keys, known('ann').telegramBots, known('bo').telegramBots, known('ann').members], [[], [], [], []])
})

test('a companion can be there more than once, and what is to be decided is brought to the person only for one who is there', async () => {
  const { join, row, list, its, plugins, asked } = await opened(), ask = (from: string) => plugins.said({ kind: 'ask', id: 'e1', place: 'x', from, to: ['person'], text: 'When?' })
  await join('ann', '7')
  assert.deepEqual(labels(row('7')), ['off', 'join'])
  await join('ann', '9')
  // As many as there can be.
  assert.deepEqual([list().rows.map(({ id }) => id), labels(row('7')), labels(row('9'))], [['7', '9', 'bo'], ['off'], ['off']])
  assert.deepEqual([await ask('bo'), await ask('ann')], [undefined, 'telegram'])
  its.posts = new Error('reply_not_saved')
  await assert.rejects(ask('ann'), /not_saved/)
  assert.deepEqual(asked.filter(({ method }) => method === 'connector.postOwner').map(({ params }) => params.botId), ['ann', 'ann'])
})
