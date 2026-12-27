// Puts the files of ../instead in the place of Orca's while the host is bundled, and says where one of them has nothing to stand in for.
import { build, type Metafile, type Plugin } from 'esbuild'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { basename, join, relative, resolve, sep } from 'node:path'
import { INSTEAD, NAMED, type Instead } from '../instead/list.ts'

const OURS = join(import.meta.dirname, '..', 'instead')
/** Asked for where Orca's own file is, and not for ours. */
const THEIRS = Symbol('theirs')
const isNodes = (theirs: string) => theirs.startsWith('node:')
const slashed = (path: string) => path.split(sep).join('/')

export function insteadOfTheirs(orca: string, list: readonly Instead[] = INSTEAD, folder = OURS) {
  const used = new Set<Instead>()
  let made: { metafile: Metafile; from: string } | undefined
  const plugin: Plugin = {
    name: 'instead',
    setup(bundle) {
      const { absWorkingDir: from = process.cwd() } = bundle.initialOptions
      bundle.initialOptions.metafile = true
      bundle.onEnd(({ metafile }) => { if (metafile) made = { metafile, from } })
      for (const one of list) {
        const ours = join(folder, one.ours), name = basename(one.theirs).replace(/^node:|\.tsx?$/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        bundle.onResolve({ filter: new RegExp(isNodes(one.theirs) ? `^(node:)?${name}$` : `(^|/)${name}(\\.[jt]sx?)?$`) }, async ({ path, kind, importer, resolveDir, pluginData }) => {
          if (importer === ours || pluginData === THEIRS || (one.only && !one.only.test(slashed(relative(orca, importer))))) return
          if (!isNodes(one.theirs)) {
            const found = await bundle.resolve(path, { kind, importer, resolveDir, pluginData: THEIRS })
            if (slashed(relative(orca, found.path)) !== one.theirs) return
          }
          used.add(one)
          return { path: ours }
        })
      }
    }
  }
  /** Who in the bundle still has Orca's own, though ours is to stand there: asked for by a folder or another name for it, it is not known by its
   *  own. What was bundled says so for certain. */
  function stillTheirs({ theirs, ours, only }: Instead): string[] {
    if (!made) throw new Error('nothing was bundled')
    const { metafile, from } = made, isTheirs = isNodes(theirs) ? (path: string) => path.replace(/^node:/, '') === theirs.slice('node:'.length) : (path: string) => resolve(from, path) === join(orca, theirs)
    return Object.entries(metafile.inputs).filter(([file, { imports }]) => resolve(from, file) !== join(folder, ours) && imports.some(({ path }) => isTheirs(path))).map(([file]) => slashed(relative(orca, resolve(from, file)))).filter((file) => (only ? only.test(file) : true))
  }
  /** Left out in silence, Orca's own would run, and nobody would see it. */
  async function mustStand(): Promise<void> {
    const wrong = list.flatMap((one) => (isNodes(one.theirs) || existsSync(join(orca, one.theirs)) ? (used.has(one) ? [] : [`${one.ours} stands in for nothing: nothing asks for ${one.theirs} any more${one.only ? ` where it did (${one.only})` : ''}`]) : [`${one.ours}: Orca has no ${one.theirs} any more`]))
    for (const one of list) for (const file of stillTheirs(one)) wrong.push(`${file} still has ${one.theirs}, and not ${one.ours}`)
    if (!wrong.length) {
      const files = list.filter(({ theirs }) => !isNodes(theirs))
      const names = await exportsOf([...list.map(({ ours }) => join(folder, ours)), ...files.map(({ theirs }) => join(orca, theirs))])
      for (const { theirs, ours, adds = [] } of list) {
        const had = isNodes(theirs) ? Object.keys(createRequire(import.meta.url)(theirs) as object) : names.get(join(orca, theirs))!
        const gone = names.get(join(folder, ours))!.filter((name) => !had.includes(name) && !adds.includes(name))
        if (gone.length) wrong.push(`${ours} has ${gone.join(', ')} for something that ${theirs} has no more`)
      }
    }
    if (wrong.length) throw new Error(`packages/refs/instead does not follow refs/orca. See its list.ts:\n${wrong.join('\n')}`)
  }
  return { plugin, mustStand }
}

/** Has Daoris named in these files where Orca names itself: by its Chinese name on a line of Chinese. */
export function namedOurs(orca: string, files: readonly string[] = NAMED): Plugin {
  const wanted = new Map(files.map((file) => [join(orca, file), file]))
  return {
    name: 'named-ours',
    setup(bundle) {
      bundle.onLoad({ filter: new RegExp(`(${[...new Set(files.map((file) => basename(file).replace(/\./g, '\\.')))].join('|')})$`) }, async ({ path }) => {
        if (!wanted.has(path)) return
        const theirs = await readFile(path, 'utf8'), contents = theirs.split('\n').map((line) => line.replace(/\bOrca\b/g, /\p{Script=Han}/u.test(line) && !/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(line) ? '道衍' : 'Daoris')).join('\n')
        if (contents === theirs) return { errors: [{ text: `packages/refs/instead/list.ts has ${wanted.get(path)} named otherwise, and it names Orca nowhere` }] }
        return { contents, loader: path.endsWith('.json') ? 'json' : 'ts' }
      })
      bundle.onEnd(() => ({ errors: files.filter((file) => !existsSync(join(orca, file))).map((file) => ({ text: `packages/refs/instead/list.ts names ${file}, and Orca has it no more` })) }))
    }
  }
}

/** The names each file gives out by itself, without what it only passes on with `export *`. */
async function exportsOf(files: readonly string[]): Promise<Map<string, string[]>> {
  const all = new Map<string, string[]>()
  for (const file of new Set(files)) {
    const { metafile } = await build({ entryPoints: [file], bundle: false, write: false, metafile: true, format: 'esm', outdir: 'out', logLevel: 'error' })
    all.set(file, Object.values(metafile.outputs).flatMap(({ exports }) => exports))
  }
  return all
}
