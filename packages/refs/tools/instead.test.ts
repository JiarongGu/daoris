import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import type { Instead } from '../instead/list.ts'
import { insteadOfTheirs } from './instead.ts'
import { ROOT } from './repos.ts'

const at = (...path: string[]) => join(ROOT, '_fixtures', 'instead', ...path)

/** An Orca of three files, and one of ours for its greeting. */
function place(greeting = "export const greet = () => 'theirs'\nexport const name = 'orca'\n") {
  rmSync(at(), { recursive: true, force: true })
  const files = {
    'orca/src/words/greeting.ts': greeting,
    'orca/src/main.ts': "import { greet, name } from './words/greeting'\nimport { again } from './other'\nconsole.log(greet(), name, again())\n",
    'orca/src/other.ts': "import { greet } from './words/greeting'\nexport const again = () => greet()\n",
    'ours/greeting.ts': "export * from '../orca/src/words/greeting'\nexport const greet = () => 'ours'\n"
  }
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(at(file)), { recursive: true })
    writeFileSync(at(file), text)
  }
}

async function bundled(line: Partial<Instead> = {}): Promise<string> {
  const { plugin, mustStand } = insteadOfTheirs(at('orca'), [{ theirs: 'src/words/greeting.ts', ours: 'greeting.ts', why: 'a test', ...line }], at('ours'))
  const { outputFiles } = await build({ entryPoints: [at('orca/src/main.ts')], bundle: true, write: false, format: 'cjs', plugins: [plugin], logLevel: 'silent' })
  await mustStand()
  const said: unknown[] = []
  new Function('console', outputFiles[0]!.text)({ log: (...what: unknown[]) => said.push(...what) })
  return said.join(' ')
}

test('a file of ours stands in for one of Orca\'s, and the rest of that one stays as it is', async () => {
  place()
  assert.equal(await bundled(), 'ours orca ours')
  assert.equal(await bundled({ only: /other\.ts$/ }), 'theirs orca ours')
})

test('it is an error where somebody of Orca\'s still has the one that ours is to stand in for', async () => {
  place()
  // One asks by the folder, and one by another name for the file.
  for (const [file, text] of Object.entries({ 'words/index.ts': "export * from './greeting'\n", 'other.ts': "import { greet } from '@words'\nexport const again = () => greet()\n" })) writeFileSync(at('orca/src', file), text)
  writeFileSync(at('orca/tsconfig.json'), JSON.stringify({ compilerOptions: { paths: { '@words': ['./src/words/greeting.ts'] } } }))
  await assert.rejects(bundled(), /src\/other\.ts still has src\/words\/greeting\.ts, and not greeting\.ts/)
  writeFileSync(at('orca/src/other.ts'), "import { greet } from './words'\nexport const again = () => greet()\n")
  await assert.rejects(bundled({ theirs: 'src/words/index.ts', ours: 'greeting.ts' }), /stands in for nothing/)
  assert.equal(await bundled(), 'ours orca ours')
})

test('it is an error once Orca has moved what ours was there for', async () => {
  place()
  await assert.rejects(bundled({ theirs: 'src/words/hello.ts' }), /has no src\/words\/hello\.ts any more/)
  await assert.rejects(bundled({ only: /gone\.ts$/ }), /stands in for nothing/)
  place("export const name = 'orca'\n")
  writeFileSync(at('orca/src/main.ts'), "import { name } from './words/greeting'\nconsole.log(name)\n")
  await assert.rejects(bundled(), /greeting\.ts has greet for something/)
})
