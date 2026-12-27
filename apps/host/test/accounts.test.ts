// Several accounts with one maker: signing in, their order, and work that goes on when one of them is used up.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test, type TestContext } from 'node:test'
import { addAccount as add, AGENTS, alive, elsewhere, limit, lines, makerOf, openHost, place, saved, until } from './host.ts'

const MAKERS = ['claude', 'codex']
const ONE = 'one@example.invalid'
const TWO = 'two@example.invalid'
const THREE = 'three@example.invalid'
const HOUR = 3_600_000

type Host = Awaited<ReturnType<typeof openHost>>
type At = ReturnType<typeof place>

const env = (at: At) => ({ STAND_IN_PERSON: at('person.txt'), STAND_IN_LIMITS: at('limits.json'), STAND_IN_REPORT: at('report.json') })
/** What a conversation that a limit stopped waits for. */
const waitsFor = (host: Host) => [...host.statuses.values()].findLast(({ usageLimitContinue }) => usageLimitContinue)?.usageLimitContinue
const accountsOf = async (host: Host, agent: string) =>
  (await host.call('accounts.list')).find((maker: any) => maker.agent === agent).accounts.map(({ email, name, selected }: any) => [name ?? email, selected])

describe('accounts are signed in to, named, put in order and taken out', { concurrency: true, timeout: 90_000 }, () => {
  for (const agent of MAKERS) test(agent, async (t) => {
    const at = place(`accounts-${agent}`)
    limit(at, {})
    const first = await openHost(t, at, env(at))
    const one = await add(first, at, agent, ONE)
    const two = await add(first, at, agent, TWO)
    assert.deepEqual(await accountsOf(first, agent), [[ONE, true], [TWO, false]], 'a new one waits its turn')

    await first.call('accounts.rename', { agent, accountId: two, name: 'work' })
    await assert.rejects(first.call('accounts.order', { agent, accountIds: [two] }), /names every account/)
    await first.call('accounts.order', { agent, accountIds: [two, one] })
    await assert.rejects(first.call('accounts.select', { agent, accountId: null }), /no account of \w+ has the id null/)
    await first.close()

    const second = await openHost(t, at, env(at))
    assert.deepEqual(await accountsOf(second, agent), [['work', false], [ONE, true]])
    // The one that is left is signed out, which only Claude's folder says.
    if (agent === 'claude') rmSync(at('data', 'state', 'claude-profiles', two, 'home', '.claude.json'))
    await second.call('accounts.remove', { agent, accountId: one })
    assert.deepEqual(await accountsOf(second, agent), [['work', agent !== 'claude']])
    await add(second, at, agent, TWO, two)
    assert.deepEqual(await accountsOf(second, agent), [['work', true]])
    // Orca asks for the limits by itself once somebody is signed in, and Codex's program has to be started for that first.
    const reached = () => lines(at('watch.jsonl')).flatMap(({ refused }) => refused?.resource ?? [])
    await until('the maker to be asked for the limits', () => reached().length)
    await second.close()
    assert.deepEqual([...new Set(reached())], [{ claude: 'api.anthropic.com', codex: 'chatgpt.com' }[agent]], 'only the maker is asked, for its limits')
  })
})

describe('a sign-in is gone through in the window', { concurrency: true, timeout: 90_000 }, () => {
  /** A host whose stand-ins give a page and wait. It may be on the network of this computer, where their pages come back to. */
  const waitingAt = (name: string) => {
    const at = place(name)
    limit(at, {})
    writeFileSync(at('person.txt'), ONE)
    return at
  }
  const open = (t: TestContext, at: At) => openHost(t, at, { ...env(at), STAND_IN_PAGE: at('page.txt') })
  const signIn = async (host: Host, agent: string, phase: string) => {
    await host.call('accounts.subscribe')
    return until(`the sign-in to be ${phase}`, () => {
      const now = host.accounts.at(-1)?.find((maker: any) => maker.agent === agent).signIn
      return now?.phase === phase && now
    }, 20_000)
  }
  const gone = (host: Host, agent: string) => until('the sign-in to be over', () => !host.accounts.at(-1)?.find((maker: any) => maker.agent === agent).signIn, 20_000)
  /** What the person's browser does once they have let Daoris in on the page. */
  async function letIn(url: string, how: Record<string, string> = { code: 'any' }): Promise<void> {
    const { searchParams: page } = new URL(url)
    await (await fetch(`${page.get('redirect_uri')}?${new URLSearchParams({ ...how, state: page.get('state')! })}`)).text()
  }
  const folders = (at: At) => ['claude-profiles', 'codex-accounts'].flatMap((name) => (existsSync(at('data', 'state', name)) ? readdirSync(at('data', 'state', name)) : []))
  /** What a sign-in under way keeps for itself. */
  const kept = (at: At) => readdirSync(at('data', 'temp')).filter((name) => /sign-in|^page-/.test(name))
  const running = (at: At) => lines(at('watch.jsonl')).filter(({ started, args }) => started && /login|app-server/.test(String(args))).map(({ pid }) => pid)

  for (const agent of MAKERS) test(`${agent}: on the page, which comes back by itself, and nothing else waits for it meanwhile`, async (t) => {
    const at = waitingAt(`page-${agent}`)
    const host = await open(t, at)
    const pageFor = async (email: string) => {
      writeFileSync(at('person.txt'), email)
      await host.call('accounts.add', { agent })
      const { url, until: ends, way } = await signIn(host, agent, 'waiting')
      assert.equal(way, 'page')
      const minutes = (ends - Date.now()) / 60_000
      assert.ok(minutes > 5 && (agent === 'claude' || minutes <= 10), `${minutes} minutes`)
      return url
    }
    for (const email of [ONE, TWO]) {
      await letIn(await pageFor(email))
      await gone(host, agent)
    }
    const url = await pageFor(THREE)
    const sessionId = await host.begin(agent)
    limit(at, { [ONE]: Date.now() + HOUR })
    await host.say(sessionId, JSON.stringify({ job: 'report' }))
    await until('the job to be finished on the next', () => existsSync(at('workspace', 'job.txt')) && /finished/.test(readFileSync(at('workspace', 'job.txt'), 'utf8')), 40_000)
    const [{ accountId: one }] = (await makerOf(host, agent)).accounts
    await host.call('accounts.select', { agent, accountId: one })
    // A program that is in the folder of the sign-in keeps nobody from the account, and only the next sign-in from beginning.
    const inside = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { cwd: at('data', 'temp', `${agent}-sign-in`), stdio: 'ignore', windowsHide: true })
    t.after(() => inside.kill())
    await letIn(url)
    await gone(host, agent)
    assert.deepEqual(await accountsOf(host, agent), [[ONE, true], [TWO, false], [THREE, false]])
    await host.call('accounts.add', { agent })
    assert.equal((await signIn(host, agent, 'failed')).problem.kind, 'held')
    inside.kill()
    await until('it to be gone', () => inside.signalCode)
    writeFileSync(at('person.txt'), 'four@example.invalid')
    await letIn(await pageFor('four@example.invalid'))
    await gone(host, agent)
    await host.close()
  })

  test('claude: with the code its page gives, and not with another', async (t) => {
    const at = waitingAt('code-claude')
    const host = await open(t, at)
    const agent = 'claude'
    await host.call('accounts.add', { agent })
    await signIn(host, agent, 'waiting')
    await host.call('accounts.signInBy', { agent, way: 'code' })
    const { url } = await until('the page that gives a code', () => host.accounts.at(-1).find((maker: any) => maker.agent === agent).signIn?.pastes && host.accounts.at(-1)[0].signIn)
    const state = new URL(url).searchParams.get('state')
    for (const code of ['right', 'right#of-another', '']) assert.deepEqual(await host.call('accounts.pasteCode', { agent, code }), { taken: false }, code)
    assert.deepEqual(await host.call('accounts.pasteCode', { agent, code: `wrong#${state}` }), { taken: true })
    assert.equal((await signIn(host, agent, 'failed')).problem.kind, 'code')
    assert.deepEqual([await accountsOf(host, agent), folders(at)], [[], []], 'nothing is left of it')

    await host.call('accounts.add', { agent })
    await signIn(host, agent, 'waiting')
    await host.call('accounts.signInBy', { agent, way: 'code' })
    const again = await until('the page that gives a code', () => host.accounts.at(-1)[0].signIn?.pastes && host.accounts.at(-1)[0].signIn)
    await host.call('accounts.pasteCode', { agent, code: ` right#${new URL(again.url).searchParams.get('state')}\n` })
    await gone(host, agent)
    assert.deepEqual(await accountsOf(host, agent), [[ONE, true]])
    await host.close()
  })

  test('codex: with a code taken to its page once the other is no good any more, to a new account and to one that is there', async (t) => {
    const at = waitingAt('code-codex')
    const host = await open(t, at)
    const agent = 'codex'
    await host.call('accounts.add', { agent })
    await letIn((await signIn(host, agent, 'waiting')).url, { error: 'Login timed out' })
    assert.equal((await signIn(host, agent, 'failed')).problem.kind, 'late')
    for (const again of [false, true]) {
      const accountId = again ? (await host.call('accounts.list'))[1].accounts[0].accountId : undefined
      rmSync(at('page.txt'), { force: true })
      await host.call(again ? 'accounts.signIn' : 'accounts.add', { agent, accountId })
      await signIn(host, agent, 'waiting')
      await host.call('accounts.signInBy', { agent, way: 'code' })
      const { code } = await until('a code', () => host.accounts.at(-1)[1].signIn?.code && host.accounts.at(-1)[1].signIn)
      writeFileSync(at('page.txt'), code)
      await gone(host, agent)
      assert.deepEqual(await accountsOf(host, agent), [[ONE, true]])
    }
    await host.close()
  })

  for (const agent of MAKERS) test(`${agent}: given up, left with the window or cut off with the host, it leaves nothing behind`, async (t) => {
    const at = waitingAt(`left-${agent}`)
    const host = await open(t, at)
    await host.call('accounts.add', { agent })
    const { url } = await signIn(host, agent, 'waiting')
    await host.call('accounts.cancelSignIn', { agent })
    assert.deepEqual([(await host.call('accounts.list')).map(({ signIn, accounts }: any) => [signIn, accounts]), folders(at)], [[[undefined, []], [undefined, []]], []])
    await assert.rejects(letIn(url), 'nothing listens for the page any more')

    await host.call('accounts.add', { agent })
    await signIn(host, agent, 'waiting')
    await host.close()
    assert.deepEqual([folders(at), running(at).filter(alive)], [[], []])
    const second = await open(t, at)
    assert.deepEqual(await accountsOf(second, agent), [])

    // To a new one, and again to one that is there: Orca has a folder for that in another place.
    await second.call('accounts.add', { agent })
    await signIn(second, agent, 'waiting')
    await second.kill()
    const third = await open(t, at)
    assert.deepEqual([await accountsOf(third, agent), folders(at), kept(at)], [[], [], []])
    await third.call('accounts.add', { agent })
    await letIn((await signIn(third, agent, 'waiting')).url)
    await gone(third, agent)
    const [{ accountId }] = (await makerOf(third, agent)).accounts, home = at('data', 'state', agent === 'claude' ? 'claude-profiles' : 'codex-accounts', accountId)
    const there = () => [folders(at), readdirSync(home)], before = there()
    await third.call('accounts.signIn', { agent, accountId })
    await signIn(third, agent, 'waiting')
    await third.kill()

    rmSync(at('programs', `${agent}.cmd`))
    const fourth = await open(t, at)
    assert.deepEqual([await accountsOf(fourth, agent), there(), kept(at)], [[[ONE, true]], before, []])
    await fourth.call('accounts.add', { agent })
    assert.equal((await signIn(fourth, agent, 'failed')).problem.kind, 'program')
    await fourth.close()
  })
})

test('two accounts of one person, and one that somebody else has signed in to, are told apart', { timeout: 90_000 }, async (t) => {
  const at = place('same-person')
  limit(at, {})
  const host = await openHost(t, at, env(at))
  const listed = async (agent: string) => (await makerOf(host, agent)).accounts.map(({ email, sameAs, was }: any) => [email, sameAs, was])
  // Orca takes neither from Claude.
  const claude = await add(host, at, 'claude', ONE)
  const refused = async (agent: string, email: string, accountId?: string) => {
    await assert.rejects(add(host, at, agent, email, accountId))
    return (await makerOf(host, agent)).signIn.problem
  }
  assert.equal((await refused('claude', ONE)).kind, 'here')
  const { kind, who } = await refused('claude', TWO, claude)
  assert.deepEqual([kind, who, await listed('claude')], ['other', TWO, [[ONE, undefined, undefined]]])

  const one = await add(host, at, 'codex', ONE)
  const two = await add(host, at, 'codex', ONE)
  assert.deepEqual(await listed('codex'), [[ONE, undefined, undefined], [ONE, one, undefined]])
  await add(host, at, 'codex', TWO, two)
  assert.deepEqual(await listed('codex'), [[ONE, undefined, undefined], [TWO, undefined, ONE]])
  await host.close()
})

for (const agent of MAKERS) test(`${agent}: one that is kept out or taken out makes way for the one said to be next, and is not gone over to`, { timeout: 90_000 }, async (t) => {
  const at = place(`kept-out-${agent}`)
  limit(at, {})
  const host = await openHost(t, at, env(at))
  const [one, two, three, four] = [await add(host, at, agent, ONE), await add(host, at, agent, TWO), await add(host, at, agent, THREE), await add(host, at, agent, 'four@example.invalid')]
  const stand = async () => (await makerOf(host, agent)).accounts.map(({ selected, off, next, usedUp }: any) => [selected && 'in use', off && 'off', next && 'next', usedUp && 'used up'].filter(Boolean).join(', '))
  await host.call('accounts.enable', { agent, accountId: two, on: false })
  const sessionId = await host.begin(agent)
  limit(at, { [ONE]: Date.now() + HOUR })
  await host.say(sessionId, JSON.stringify({ job: 'report' }))
  for (const deadline = Date.now() + 60_000; (await stand())[2] !== 'in use'; await new Promise((next) => setTimeout(next, 100))) assert.ok(Date.now() < deadline, 'it goes on past that one')
  assert.deepEqual(await stand(), ['used up', 'off', 'in use', 'next'])
  await host.call('accounts.enable', { agent, accountId: three, on: false })
  assert.deepEqual(await stand(), ['used up', 'off', 'off', 'in use'], 'not the first, which has nothing left')
  await host.call('accounts.enable', { agent, accountId: four, on: false })
  assert.deepEqual(await stand(), ['in use, used up', 'off', 'off', 'off'], 'unless there is no other')
  await assert.rejects(host.call('accounts.enable', { agent, accountId: one, on: false }), /can take over/)
  await host.call('accounts.enable', { agent, accountId: three, on: true })
  await host.call('accounts.remove', { agent, accountId: one })
  assert.deepEqual(await stand(), ['off', 'in use', 'off'])
  for (const accountId of [two, four]) await host.call('accounts.enable', { agent, accountId, on: true })
  await Promise.all([three, four].map((accountId) => host.call('accounts.enable', { agent, accountId, on: false })))
  assert.deepEqual(await stand(), ['in use', 'off', 'off'], 'nor to one that is kept out at the same moment')
  await host.close()
})

test('only what was done in Daoris is counted, and each reply is told with what gave it', { timeout: 90_000 }, async (t) => {
  const at = place('usage')
  limit(at, {})
  // As a power cut leaves a file that was being written.
  mkdirSync(at('data', 'state'), { recursive: true })
  writeFileSync(at('data', 'state', 'efforts.json'), Buffer.alloc(40))
  const host = await openHost(t, at, { ...env(at), ...elsewhere(at) })
  assert.deepEqual((await host.call('usage.read', { range: 'all' })).makers.map(({ days, models, error }: any) => [days, models, error]), [[[], [], null], [[], [], null]], "the person's own is not Daoris's")
  const replies = [], conversations: Record<string, string> = {}
  for (const agent of MAKERS) {
    await add(host, at, agent, ONE)
    const sessionId = (conversations[agent] = await host.begin(agent, undefined, { effort: 'high' }))
    await host.say(sessionId, JSON.stringify({ job: 'report' }))
    await until('the job to be done', () => existsSync(at('workspace', 'job.txt')) && readFileSync(at('workspace', 'job.txt'), 'utf8').includes('finished') && host.statuses.get(sessionId)?.status === 'idle')
    rmSync(at('workspace', 'job.txt'))
    replies.push(...(await host.call('talk.spent', { sessionId })).replies.map(({ at: _, ...reply }: any) => reply))
  }
  assert.deepEqual(replies, [{ agent: 'claude', model: 'stand-in', input: 1, cached: 0, output: 1, effort: 'high' }, { agent: 'codex', model: 'stand-in', input: 60, cached: 40, output: 20, effort: 'high' }])
  const { makers } = await host.call('usage.read', { range: 'all', again: true })
  assert.deepEqual(makers.map(({ models, cost, isPart }: any) => [models, cost, isPart]), [
    [[{ model: 'stand-in', cost: null, input: 1, cached: 0, output: 1 }], null, true], [[{ model: 'stand-in', cost: null, input: 60, cached: 40, output: 20 }], null, true]
  ], 'a model without a price has no cost, and not none')

  // Also once the account is gone that a conversation was begun with.
  for (const [agent, sessionId] of Object.entries(conversations)) {
    const { accounts: [{ accountId }] } = await makerOf(host, agent)
    await add(host, at, agent, TWO)
    await host.call('accounts.remove', { agent, accountId })
    assert.equal((await host.call('talk.spent', { sessionId })).replies.length, 1, agent)
  }
  await host.close()
})

// Claude's are read from its own server, which no test reaches.
test('what is left of each account of Codex, and when it has room again, is said', { timeout: 60_000 }, async (t) => {
  const at = place('limits')
  limit(at, {})
  const host = await openHost(t, at, env(at))
  await add(host, at, 'codex', ONE)
  await add(host, at, 'codex', TWO)
  const until1 = Date.now() + 10_000
  limit(at, { [TWO]: until1 })
  await host.call('accounts.subscribe')
  await host.call('accounts.refresh')
  const said = await until('both to be read', () => {
    const accounts = host.accounts.at(-1)?.find((maker: any) => maker.agent === 'codex').accounts
    return accounts?.every(({ limits }: any) => limits?.status === 'ok') && accounts
  })
  assert.deepEqual(said.map(({ email, usedUp, limits }: any) => [email, limits.session.usedPercent, usedUp?.until ?? null]), [
    [ONE, 20, null],
    [TWO, 100, Math.ceil(until1 / 1000) * 1000]
  ])
  await until('it to be said once it has', () => !host.accounts.at(-1).find((maker: any) => maker.agent === 'codex').accounts[1].usedUp)
  assert.ok(Date.now() >= until1)
  await host.close()
})

test('what is used up can be had back at once, as often as its maker gives it and by the account in use alone', { timeout: 60_000 }, async (t) => {
  const at = place('reset'), one = { [ONE]: Date.now() + HOUR, [`${ONE} has`]: 1, [`${TWO} has`]: 1 }
  limit(at, {})
  const host = await openHost(t, at, env(at)), agent = 'codex'
  const accountId = await add(host, at, agent, ONE)
  await add(host, at, agent, TWO)
  await host.call('accounts.enable', { agent, accountId: (await makerOf(host, agent)).accounts[1].accountId, on: false })
  limit(at, one)
  const { accounts } = (await host.call('accounts.refresh')).find((maker: any) => maker.agent === agent)
  assert.deepEqual(accounts.map(({ resets, limits }: any) => [resets.map(({ left }: any) => left), limits.session.usedPercent]), [[[1], 100], [[], 20]])
  assert.deepEqual(await host.call('accounts.reset', { agent, accountId, id: 'codex' }), { outcome: 'reset' })
  const [now] = (await makerOf(host, agent)).accounts
  assert.deepEqual([now.limits.session.usedPercent, now.resets, now.usedUp], [20, [], undefined])
  assert.deepEqual(await host.call('accounts.reset', { agent, accountId, id: 'codex' }), { outcome: 'noCredit' })
  await host.close()
})

test('a proxy is given to a sign-in and to every agent, and one that is none is not taken', { timeout: 60_000 }, async (t) => {
  const at = place('proxy'), proxy = 'http://127.0.0.1:9'
  const host = await openHost(t, at, { ...env(at), STAND_IN_LIMITS: '' })
  await assert.rejects(host.call('settings.change', { proxy: 'nowhere' }), /valid proxy URL/)
  await host.call('settings.change', { proxy })
  assert.equal((await host.call('settings.read')).proxy, proxy)
  for (const agent of MAKERS) await add(host, at, agent, ONE)
  for (const agent of AGENTS) await host.say(await host.begin(agent), JSON.stringify({ writes: {} }))
  const told = await until('all of them to be told', () => { const all = lines(at('report.json')), told = all.filter(({ heard }) => heard.length); return told.length >= AGENTS.length && all })
  assert.deepEqual(told.filter((one) => one.proxy !== proxy), [])
  // What is run in a command line of the person's has it as well.
  for (const [agent, what] of [['claude', 'install'], ['grok', 'signIn']]) assert.equal((await host.call('makers.command', { agent, what })).env.HTTPS_PROXY, proxy, what)
  await host.close()
})

test('a maker\'s program is started with what the person says besides, also after a start, and not with what cannot be read', { timeout: 60_000 }, async (t) => {
  const at = place('started-with'), begun = async (host: Awaited<ReturnType<typeof openHost>>, agent: string) => {
    const before = lines(at('report.json')).length
    await host.say(await host.begin(agent), JSON.stringify({ writes: {} }))
    return until(`${agent} to be told`, () => lines(at('report.json')).slice(before).find(({ heard }) => heard.length))
  }
  const host = await openHost(t, at, { ...env(at), XAI_API_KEY: 'the computer\'s', STAND_IN_LIMITS: '' }), of = async (one: typeof host, name: string) => (await one.call('makers.list')).find(({ agent }: { agent: string }) => agent === name)!
  await add(host, at, 'claude', ONE)
  await host.call('makers.change', { agent: 'claude', args: ' --add-dir "D:/our photos" ', env: { MY_NOTE: 'planted' } })
  await assert.rejects(host.call('makers.change', { agent: 'claude', args: '--add-dir "D:/our' }), /invalid/)
  const { args, planted, draws } = await begun(host, 'claude')
  assert.ok(existsSync(draws), 'where it can put a page that stands in its answer')
  assert.match(JSON.stringify(args), /--add-dir[^-]*D:\/our photos/)
  assert.deepEqual(planted, ['MY_NOTE'])
  assert.deepEqual((await begun(host, 'grok')).planted, [], 'it is no other maker\'s')
  // A key that the person writes down is meant, whatever the computer has.
  await host.call('makers.change', { agent: 'grok', env: { XAI_API_KEY: 'planted' } })
  assert.deepEqual((await begun(host, 'grok')).planted, ['XAI_API_KEY'])
  await host.close()

  const again = await openHost(t, at, { ...env(at), STAND_IN_LIMITS: '' })
  assert.deepEqual([(await of(again, 'claude')).args, (await begun(again, 'claude')).planted], ['--add-dir "D:/our photos"', ['MY_NOTE']])
  await again.call('makers.change', { agent: 'claude', args: '', env: {} })
  await again.call('settings.change', { visuals: false })
  const { args: none, planted: nothing, draws: nowhere } = await begun(again, 'claude')
  assert.equal(nowhere, undefined)
  assert.deepEqual([JSON.stringify(none).includes('our photos'), nothing, (await of(again, 'claude')).args], [false, [], undefined])
  await again.close()
})

describe('nothing signs an agent in but what was chosen', { concurrency: true, timeout: 90_000 }, () => {
  const plant = (...names: string[]) => Object.fromEntries(names.map((name) => [name, 'planted']))
  const KEYS = plant('ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'XAI_API_KEY')
  /** Says something in a conversation and returns what the agent was then started as. */
  async function startedAs(host: Host, at: At, sessionId: string) {
    const before = lines(at('report.json')).length
    await host.say(sessionId, JSON.stringify({ writes: {} }))
    return until('the agent to be told', () => lines(at('report.json')).slice(before).find(({ heard }) => heard.length))
  }
  test('nothing in the environment signs an agent in, has it pay another way or sends it to another folder; what is of no use for that it gets, and the folder it works in is trusted, which only the host\'s own files say', async (t) => {
    const at = place('keys')
    const more = plant('CLAUDE_CODE_USE_FOUNDRY', 'CLAUDE_SECURESTORAGE_CONFIG_DIR', 'OPENAI_FEDERATION_RULE_ID', 'CODEX_SQLITE_HOME', 'AWS_PROFILE', 'AWS_BEARER_TOKEN_BEDROCK')
    // OpenCode works with any maker's key, and Grok with its own.
    const GIVEN: Record<string, string[]> = {
      claude: ['AWS_PROFILE', 'OPENAI_API_KEY', 'OPENAI_FEDERATION_RULE_ID', 'XAI_API_KEY'], codex: ['ANTHROPIC_API_KEY', 'AWS_BEARER_TOKEN_BEDROCK', 'AWS_PROFILE', 'CLAUDE_CODE_USE_FOUNDRY', 'XAI_API_KEY'],
      grok: ['ANTHROPIC_API_KEY', 'AWS_BEARER_TOKEN_BEDROCK', 'AWS_PROFILE', 'CLAUDE_CODE_USE_FOUNDRY', 'OPENAI_API_KEY', 'OPENAI_FEDERATION_RULE_ID'], opencode: ['AWS_PROFILE']
    }
    const host = await openHost(t, at, { ...env(at), ...KEYS, ...more, STAND_IN_LIMITS: '' })
    for (const agent of MAKERS) await add(host, at, agent, ONE)
    assert.deepEqual(lines(at('report.json')).map(({ planted }) => planted), [[], []], 'nor a sign-in')
    for (const agent of AGENTS) {
      const sessionId = await host.begin(agent)
      const { planted, account } = await startedAs(host, at, sessionId)
      assert.deepEqual(planted.sort(), GIVEN[agent], agent)
      assert.ok(account.startsWith(at('data')), `${account} is not the host's own`)
      const [file, trusted] = { claude: ['.claude.json', /"hasTrustDialogAccepted": ?true/], codex: ['config.toml', /trust_level = "trusted"/] }[agent] as [string, RegExp] ?? []
      if (file) assert.match(readFileSync(join(account, file), 'utf8'), trusted)
    }
    for (const agent of MAKERS) await assert.rejects(host.call('makers.change', { agent, usesComputer: true }), /cannot use the sign-in this computer has[^]*accounts\.add/)
    // A maker of one account gets the person's folder and keys, once they say so, and from then on.
    const signsIn = async (host: Host) => (await host.call('makers.command', { agent: 'grok', what: 'signIn' })).env.GROK_HOME
    assert.ok((await signsIn(host)).startsWith(at('data')))
    for (const agent of ['grok', 'opencode']) await host.call('makers.change', { agent, usesComputer: true })
    const theirs = async (host: Host) => { const { planted, account } = await startedAs(host, at, await host.begin('grok')); return [Object.keys(KEYS).every((name) => planted.includes(name)), account, await signsIn(host)] }
    assert.deepEqual(await theirs(host), [true, at('person', '.grok'), undefined])
    await host.close()
    const second = await openHost(t, at, { ...env(at), ...KEYS, STAND_IN_LIMITS: '' })
    assert.deepEqual(await theirs(second), [true, at('person', '.grok'), undefined])
    await second.close()
  })

  test('what only the person\'s PowerShell profile puts on PATH is found, to sign in and by the agents, and nothing else that it sets is taken over', async (t) => {
    const at = place('profile'), tools = at('person', 'tools')
    mkdirSync(tools)
    renameSync(at('programs', 'claude.cmd'), join(tools, 'claude.cmd'))
    const away = at('person', 'elsewhere', '.claude')
    writeFileSync(at('person', 'profile.ps1'), `$env:Path = "${tools};$env:Path"; $env:CLAUDE_CONFIG_DIR = '${away}'; $env:ANTHROPIC_API_KEY = 'planted'; Write-Output 'Good morning.'\n`)
    const host = await openHost(t, at, { ...env(at), STAND_IN_LIMITS: '' })
    await add(host, at, 'claude', ONE)
    const sessionId = await host.begin('claude')
    const { planted, account, email, path } = await startedAs(host, at, sessionId)
    assert.deepEqual([planted, email, path.split(';').includes(tools)], [[], ONE, true])
    assert.ok(account.startsWith(at('data')), account)
    await host.close()
  })

  test('what host.json says and cannot be done is not passed over in silence', async (t) => {
    const at = place('misspelt')
    const say = (settings: object) => writeFileSync(at('data', 'host.json'), JSON.stringify(settings))
    say({ commands: { clade: 'claude' } })
    await assert.rejects(openHost(t, at), /no agent is called clade/)
    say({ command: { claude: 'claude' } })
    await assert.rejects(openHost(t, at), /host\.json says command, which the host does not know/)
    say({ computerSignIn: ['grok', 'codex'] })
    await assert.rejects(openHost(t, at), /codex cannot use the sign-in this computer has[^]*accounts\.add/)
  })
})

describe('work goes on when an account is used up', { concurrency: true, timeout: 120_000 }, () => {
  /** A host with both accounts, and a conversation in it that was given a job. */
  async function begin(t: TestContext, name: string, agent: string, limits: () => Record<string, number>) {
    const at = place(`${name}-${agent}`)
    limit(at, {})
    const host = await openHost(t, at, env(at))
    const one = await add(host, at, agent, ONE)
    const two = await add(host, at, agent, TWO)
    const sessionId = await host.begin(agent)
    limit(at, limits())
    await host.say(sessionId, JSON.stringify({ job: 'report' }))
    return { at, host, one, two, sessionId }
  }
  const job = (at: At) => existsSync(at('workspace', 'job.txt')) && readFileSync(at('workspace', 'job.txt'), 'utf8')
  const DONE = 'began report\nfinished report\n'
  /** What the agent that finished the job was started as and told. */
  function finishedBy(at: At) {
    const { email, resumed, heard } = lines(at('report.json')).findLast(({ heard }) => heard.length)
    assert.equal(resumed, true, 'the same conversation is taken up')
    assert.ok(!JSON.stringify(heard).includes('report'), 'it is not told again what to do')
    return email
  }

  for (const agent of MAKERS) test(`${agent}: on the next one, in the same conversation`, async (t) => {
    const { at, host } = await begin(t, 'next-account', agent, () => ({ [ONE]: Date.now() + HOUR }))
    await until('the job to be finished', () => job(at) === DONE, 60_000)
    assert.equal(finishedBy(at), TWO)
    assert.deepEqual(await accountsOf(host, agent), [[ONE, false], [TWO, true]])
    await host.close()
  })

  for (const agent of MAKERS) test(`${agent}: on a new one, once the person signs in to it`, async (t) => {
    const at = place(`new-account-${agent}`)
    limit(at, {})
    const host = await openHost(t, at, env(at))
    await add(host, at, agent, ONE)
    const sessionId = await host.begin(agent)
    limit(at, { [ONE]: Date.now() + HOUR })
    await host.say(sessionId, JSON.stringify({ job: 'report' }))
    await until('it to wait', () => waitsFor(host), 30_000)
    await add(host, at, agent, TWO)
    await until('the job to be finished', () => job(at) === DONE, 40_000)
    assert.equal(finishedBy(at), TWO)
    await host.close()
  })

  for (const agent of MAKERS) test(`${agent}: on the one the person chooses`, async (t) => {
    const { at, host, one } = await begin(t, 'chosen-account', agent, () => ({ [ONE]: Date.now() + HOUR, [TWO]: Date.now() + HOUR }))
    await until('both to be used up', () => lines(at('report.json')).some(({ email }) => email === TWO) && waitsFor(host), 30_000)
    // They bought more on the first, which nobody told Daoris.
    limit(at, { [TWO]: Date.now() + HOUR })
    await host.call('accounts.select', { agent, accountId: one })
    await until('the job to be finished', () => job(at) === DONE, 40_000)
    assert.equal(finishedBy(at), ONE)
    await host.close()
  })

  for (const agent of MAKERS) test(`${agent}: when one has room again, though the host was killed meanwhile`, async (t) => {
    let free = 0
    const { at, host, sessionId } = await begin(t, 'no-account', agent, () => ({ [ONE]: (free = Date.now() + 30_000), [TWO]: free + HOUR }))
    const waits = await until('it to be said what is waited for', () => waitsFor(host), 30_000)
    assert.equal(waits.state, 'scheduled')
    await saved()
    await host.kill()
    assert.equal(job(at), 'began report\n')

    const second = await openHost(t, at, env(at))
    const state = (wanted: string) =>
      until(`it to be ${wanted}`, () => {
        const now = second.statuses.get(sessionId)?.usageLimitContinue
        return now?.state === wanted && now
      })
    const { turnItemId, resetsAt } = await state('scheduled')
    await second.orca('agentSession.cancelUsageLimitContinue', { sessionId, turnItemId, resetsAt })
    await state('cancelled')
    await second.orca('agentSession.resumeUsageLimitContinue', { sessionId, turnItemId, resetsAt })
    await state('scheduled')
    // Up to 40 seconds after there is room.
    await until('the job to be finished', () => job(at) === DONE, 75_000)
    assert.ok(Date.now() >= free, 'not before there is room')
    finishedBy(at)
    await second.close()
  })
})
