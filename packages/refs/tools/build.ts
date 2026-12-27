// How a Daoris program is bundled when it uses refs/: their sources, their aliases, their third-party versions.
import { build, type BuildOptions, type Plugin } from 'esbuild'
import { copyFileSync, cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire, isBuiltin } from 'node:module'
import { dirname, join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { INSTEAD } from '../instead/list.ts'
import { insteadOfTheirs, namedOurs } from './instead.ts'
import { stageNativeAddons } from './native.ts'
import { assertReady, REPOS, readManifest, wantedVersions, workspaceMembers, type Repo } from './repos.ts'

const [orca] = REPOS as [Repo, Repo]

/** Orca's own server build: its options, plugins and worker entries, taken as they are. */
type OrcaRecipe = {
  ORCAD_CHILD_ENTRY_POINTS: Record<string, string>
  ORCAD_COMMONJS_MODULE_OPTIONS: { banner: { js: string }; define: Record<string, string> }
  ORCAD_BUNDLE_PLUGINS: Plugin[]
  orcadChildOutputFilename(entry: string): string
}
const RECIPE = join(orca.dir, 'config/scripts/orcad-distribution/server-bundle/orcad-entry-build.mjs')

/** The `orca` command, which agents run to reach the host. Orca's launcher for a server looks for it, and for its version, under `out`. */
const COMMAND = 'src/cli/index.ts'

/** Native addons: loaded from node_modules when something asks for them, never bundled. */
const NATIVE = new Set(['node-pty', '@parcel/watcher', '@vscode/windows-process-tree'])
/** Packages that only send data out. The build has none of them; loading one says so. */
const LEFT_OUT = new Set(['posthog-node'])

/** A package may resolve its own name, so its members resolve from their own folder, by their own exports. */
const RESOLVED = Symbol('resolved')

/** `missing` collects the third-party packages their code asks for and our lists do not have. */
function refs(missing: Set<string>): Plugin {
  const members = new Map(REPOS.map((repo) => [repo, workspaceMembers(repo)]))
  return {
    name: 'refs',
    setup(bundle) {
      // Aliases a repository declares for itself (Orca's `#shared/*`, their tsconfig paths) esbuild already reads.
      bundle.onResolve({ filter: /^[@a-z]/i }, async (args) => {
        const { path, kind, importer } = args
        if (kind === 'entry-point' || args.pluginData === RESOLVED || isBuiltin(path) || /^[a-z]:/i.test(path)) return
        const name = path.split('/', path.startsWith('@') ? 2 : 1).join('/')

        const home = REPOS.flatMap((repo) => members.get(repo)!.get(name) ?? [])[0]
        if (home) return bundle.resolve(path, { kind, resolveDir: home, pluginData: RESOLVED })

        const repo = REPOS.find(({ dir }) => importer.startsWith(dir + sep))
        if (!repo) return
        if (LEFT_OUT.has(name)) return { path: name, namespace: 'left-out' }
        if (NATIVE.has(name)) return { path, external: true }
        if (!readManifest(repo.deps).dependencies?.[name]) {
          const wanted = [...(wantedVersions(repo).get(name) ?? ['no version'])].join(' or ')
          missing.add(`${repo.name}: its code uses ${name} (${wanted}), which packages/refs/deps/${repo.name} does not list`)
          return { path, external: true }
        }
        return bundle.resolve(path, { kind, resolveDir: repo.deps, pluginData: RESOLVED })
      })
      bundle.onLoad({ filter: /.*/, namespace: 'left-out' }, ({ path }) => ({
        contents: `throw new Error('Daoris is built without ${path}')`
      }))
    }
  }
}

/** The UMD build of jsonc-parser cannot be bundled. Orca's recipe says the same, for its own node_modules. */
const jsoncParser: Plugin = {
  name: 'jsonc-parser',
  setup(bundle) {
    const file = createRequire(join(orca.deps, 'package.json')).resolve('jsonc-parser/package.json')
    bundle.onResolve({ filter: /^jsonc-parser$/ }, () => ({ path: join(file, '..', 'lib', 'esm', 'main.js') }))
  }
}

/** Bundles one file of ../src by itself, with nothing of ours in the place of theirs: Orca's stand-ins for what is outside, for a test. */
export async function bundleAsTheyAre({ entry, outfile }: { entry: string; outfile: string }): Promise<void> {
  assertReady()
  const recipe: OrcaRecipe = await import(pathToFileURL(RECIPE).href), missing = new Set<string>()
  await build({ ...recipe.ORCAD_COMMONJS_MODULE_OPTIONS, entryPoints: [join(import.meta.dirname, '..', 'src', `${entry}.ts`)], outfile, bundle: true, platform: 'node', target: 'node26', format: 'cjs', conditions: ['orca-source'], plugins: [refs(missing), jsoncParser, ...recipe.ORCAD_BUNDLE_PLUGINS], logLevel: 'error' })
  if (missing.size) throw new Error([...missing].join('\n'))
}

/** Has each of ours that puts other words into Orca's look for the place once. Else that would show only when somebody comes to need it. `outfile` ends in
 *  `.cjs`: in a checkout that was never built nothing beside it says yet that it is CommonJS. */
async function tryOut(outfile: string, how: BuildOptions): Promise<void> {
  const tried = INSTEAD.filter(({ tries }) => tries), folder = join(import.meta.dirname, '..', 'instead')
  const contents = tried.map(({ ours, tries }, at) => `import { ${tries} as try${at} } from ${JSON.stringify(join(folder, ours))}\ntry${at}()`).join('\n')
  await build({ ...how, stdin: { contents, resolveDir: folder, loader: 'ts' }, outfile, bundle: true, platform: 'node', target: 'node26', format: 'cjs', conditions: ['orca-source'], logLevel: 'error' })
  try {
    createRequire(outfile)(outfile)
  } catch (error) {
    throw new Error(`packages/refs/instead does not follow refs/orca. See its list.ts:\n${(error as Error).message}`)
  } finally {
    rmSync(outfile, { force: true })
  }
}

/** The program that Orca looks through files with, where one that is not packaged looks for it. Its package has one for every system. */
function stageSearch(outdir: string): void {
  const platform = `${process.platform}-${process.arch}`, name = process.platform === 'win32' ? 'rg.exe' : 'rg', to = join(outdir, 'node_modules', '@vscode', 'ripgrep-universal', 'bin', platform)
  mkdirSync(to, { recursive: true })
  copyFileSync(join(dirname(createRequire(join(orca.deps, 'package.json')).resolve('@vscode/ripgrep-universal')), '..', 'bin', platform, name), join(to, name))
  cpSync(join(orca.dir, 'resources', 'licenses', 'ripgrep'), join(outdir, 'licenses', 'ripgrep'), { recursive: true })
}

/** What an agent is told of drawing a page into its answer, where Orca looks for that. */
const DRAWING = 'native-chat-visuals'

export type Built = { files: number; bytes: number; packages: string[] }

/** Bundles `entries` into `outdir`, each under its name, with every worker Orca's recipe names, where its code looks for them, and both licences. */
export async function buildWithRefs({ entries, outdir }: { entries: Record<string, string>; outdir: string }): Promise<Built> {
  assertReady()
  const recipe: OrcaRecipe = await import(pathToFileURL(RECIPE).href)
  mkdirSync(join(outdir, 'licenses'), { recursive: true })
  const workers = Object.values(recipe.ORCAD_CHILD_ENTRY_POINTS).map((file) => ({
    in: join(orca.dir, file),
    out: recipe.orcadChildOutputFilename(file).replace(/\.js$/, '')
  }))
  const missing = new Set<string>(), instead = insteadOfTheirs(orca.dir)
  const { metafile } = await build({
    ...recipe.ORCAD_COMMONJS_MODULE_OPTIONS,
    entryPoints: [...Object.entries(entries).map(([out, file]) => ({ in: file, out })), ...workers, { in: join(orca.dir, COMMAND), out: 'out/cli/index' }],
    outdir,
    bundle: true,
    platform: 'node',
    target: 'node26',
    format: 'cjs',
    conditions: ['orca-source'],
    define: { ...recipe.ORCAD_COMMONJS_MODULE_OPTIONS.define, 'process.env.NODE_ENV': '"production"' },
    plugins: [instead.plugin, namedOurs(orca.dir), refs(missing), jsoncParser, ...recipe.ORCAD_BUNDLE_PLUGINS],
    legalComments: 'eof',
    metafile: true,
    logLevel: 'error'
  })
  if (missing.size) throw new Error(`packages/refs/deps does not follow refs/:\n${[...missing].join('\n')}`)
  await instead.mustStand()
  await tryOut(join(outdir, 'tried.cjs'), { ...recipe.ORCAD_COMMONJS_MODULE_OPTIONS, plugins: [refs(missing), jsoncParser, ...recipe.ORCAD_BUNDLE_PLUGINS] })
  // The bundle is CommonJS, as Orca builds its own server; the packages around it are not.
  const typed = { private: true, type: 'commonjs' }
  writeFileSync(join(outdir, 'package.json'), `${JSON.stringify(typed)}\n`)
  writeFileSync(join(outdir, 'out', 'package.json'), `${JSON.stringify({ ...typed, version: readManifest(orca.dir).version })}\n`)
  for (const { name, dir } of REPOS) copyFileSync(join(dir, 'LICENSE'), join(outdir, 'licenses', `${name}.txt`))
  await stageNativeAddons(outdir)
  stageSearch(outdir)
  cpSync(join(orca.dir, 'resources', DRAWING), join(outdir, 'resources', DRAWING), { recursive: true })

  const inputs = Object.keys(metafile.inputs)
  return {
    files: inputs.length,
    bytes: Object.values(metafile.outputs).reduce((sum, { bytes }) => sum + bytes, 0),
    packages: [...new Set(inputs.flatMap((file) => /.*node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(file)?.[1] ?? []))].sort()
  }
}
