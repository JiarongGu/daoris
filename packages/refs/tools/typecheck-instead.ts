// Type checks the files of ../instead against the ones of Orca's they stand in for, each by itself and then in its place: whatever Orca gives to it
// it has to take, and to give back what Orca would have. Those of Orca's are read as they are, in TypeScript, and nothing is said of what is wrong
// in them: they are held to Orca's own settings, by Orca.
import { join, resolve } from 'node:path'
import ts from 'typescript'
import { assertReady, REPOS } from './repos.ts'
import { INSTEAD as IN_HOST, INSTEAD_IN_PAGES } from '../instead/list.ts'

assertReady()
const INSTEAD = [...IN_HOST, ...INSTEAD_IN_PAGES]
const orca = REPOS[0]!, folder = join(import.meta.dirname, '..', 'instead'), files = INSTEAD.map(({ ours }) => join(folder, ours))
/** A file that is nowhere, in which each of ours is put where Orca's was. */
const held = join(folder, 'in-place.ts'), from = (theirs: string) => (theirs.startsWith('node:') ? theirs : join(orca.dir, theirs.replace(/\.tsx?$/, '')))
const text = 'type Like<Module> = { [Name in keyof Module]: Module[Name] extends number ? number : Module[Name] extends string ? string : Module[Name] }\n' + INSTEAD.map(({ theirs, ours }, at) => `import * as ours${at} from ${JSON.stringify(join(folder, ours))}\nimport type * as theirs${at} from ${JSON.stringify(from(theirs))}\nexport const it${at}: Like<typeof theirs${at}> = ours${at}`).join('\n')
const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2024, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.Preserve,
  strict: true, noEmit: true, skipLibCheck: true, allowImportingTsExtensions: true, resolveJsonModule: true, types: ['node'],
  // Orca's third-party packages are in deps/orca, and its code is where none are.
  paths: { '*': [join(orca.deps, 'node_modules', '*'), join(import.meta.dirname, '..', '..', '..', 'node_modules', '*'), join(import.meta.dirname, '..', '..', '..', 'node_modules', '@types', '*')] }
}
const host = ts.createCompilerHost(options), { getSourceFile, fileExists, readFile } = host, isHeld = (name: string) => resolve(name) === held
host.fileExists = (name) => isHeld(name) || fileExists.call(host, name)
host.readFile = (name) => (isHeld(name) ? text : readFile.call(host, name))
host.getSourceFile = (name, ...how) => (isHeld(name) ? ts.createSourceFile(name, text, how[0]) : getSourceFile.call(host, name, ...how))
const program = ts.createProgram([...files, held], options, host)
const wrong = [...files, held].flatMap((file) => { const source = program.getSourceFile(file)!; return [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)] })
if (wrong.length) {
  console.error(ts.formatDiagnostics(wrong, { getCanonicalFileName: (name) => name, getCurrentDirectory: () => folder, getNewLine: () => '\n' }))
  process.exit(1)
}
console.log(`${files.length} files that stand in for Orca's hold to its types`)
