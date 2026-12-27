// Loaded into the host, its workers and the stand-ins it starts, all of which Node itself keeps from the network and
// from writing outside the test's folder (see ./host.ts). Writes down what Node refused, what was started, and keeps
// programs to this Node, git, Windows's own and the one that the host brings along to look through files, so a test never reaches the agents installed
// here, signed in as the person.
import childProcess, { ChildProcess } from 'node:child_process'
import { subscribe } from 'node:diagnostics_channel'
import fs, { appendFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { Socket } from 'node:net'
import { dirname, join, resolve, sep } from 'node:path'
import { isMainThread } from 'node:worker_threads'

// Asked before anything is written down: Node counts the question as a try.
const online = process.permission?.has('net')
const write = (what) => appendFileSync(process.env.WATCH, `${JSON.stringify({ pid: process.pid, ...what })}\n`)
for (const kind of ['fs', 'net']) subscribe(`node:permission-model:${kind}`, (refused) => write({ refused }))
if (!isMainThread) write({ thread: process.argv[1] })

// Where a test lets it on the network, that is the loopback address, where the host serves its tools.
if (online) {
  const connect = Socket.prototype.connect
  Socket.prototype.connect = function (...args) {
    const { host, path } = args.flat()[0] ?? {}
    if (path === undefined && host !== '127.0.0.1') {
      write({ refused: { permission: 'Net', resource: host } })
      throw Object.assign(new Error(`watch: connecting to ${host} was refused`), { code: 'ECONNREFUSED' })
    }
    return connect.apply(this, args)
  }
}

// Feishu makes an application where a code is scanned, and Orca has that address fixed. In a test it is the one that ./phone.ts says.
if (process.env.STAND_IN_ACCOUNTS) {
  const ask = globalThis.fetch
  globalThis.fetch = (url, how) => ask(typeof url === 'string' ? url.replace('https://accounts.feishu.cn', process.env.STAND_IN_ACCOUNTS) : url, how)
}

const windows = (process.env.SystemRoot ?? 'C:\\Windows').toLowerCase(), brought = join(import.meta.dirname, '../dist/node_modules/@vscode/ripgrep-universal/bin').toLowerCase()
function admit(file, args) {
  const program = String(file).toLowerCase()
  const allowed =
    program === process.execPath.toLowerCase() ||
    program.startsWith(`${windows}\\`) ||
    program.startsWith(`${brought}${sep}`) ||
    /(^|[\\/])(cmd|powershell|pwsh|git)(\.exe)?$/.test(program)
  write(allowed ? { started: file, args } : { refused: { permission: 'Program', resource: file } })
  if (!allowed) throw Object.assign(new Error(`watch: starting ${file} was refused`), { code: 'ENOENT' })
}
/** Asked for its PATH, PowerShell runs the person's own profile first. Here it runs the one of the test, and where that has none there is no
 *  PowerShell. */
function profiled(options) {
  const asked = options.args?.findIndex((one) => one.includes('__ORCA_SHELL_PATH__')) ?? -1
  if (asked < 0) return
  const profile = join(dirname(process.env.WATCH), 'person', 'profile.ps1')
  if (!fs.existsSync(profile)) throw Object.assign(new Error('watch: no PowerShell here'), { code: 'ENOENT' })
  options.args = [options.args[0], '-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `. '${profile}'; ${options.args[asked]}`]
}
const start = ChildProcess.prototype.spawn
ChildProcess.prototype.spawn = function (options) {
  profiled(options)
  // `start` opens a window of its own, before whoever works at this computer. Nothing the host does needs one.
  admit(options.args?.includes('start') ? 'a window of its own' : options.file, options.args)
  return start.call(this, options)
}
for (const name of ['spawnSync', 'execFileSync', 'execSync']) {
  const original = childProcess[name]
  childProcess[name] = (file, ...rest) => {
    admit(name === 'execSync' ? 'cmd' : file, rest[0])
    return original(file, ...rest)
  }
}

// The accounts of one maker share their conversations through links between folders, and Node, kept as it is here, makes
// none at all. Windows makes them, within the test's folder.
const within = (path) => resolve(path).toLowerCase().startsWith(dirname(process.env.WATCH).toLowerCase() + sep)
function link(original, target, path, type) {
  if (type !== 'junction' || !within(target) || !within(path)) return original(target, path, type)
  childProcess.execFileSync('cmd', ['/d', '/c', 'mklink', '/J', path, target], { stdio: 'ignore', windowsHide: true })
}
const { symlinkSync } = fs
const { symlink } = fs.promises
fs.symlinkSync = (...about) => link(symlinkSync, ...about)
fs.promises.symlink = async (...about) => link(symlink, ...about)
// It has no fsync either, and Orca wants one before it takes a file for written. Nothing is cut off here so hard that it would matter.
const file = await fs.promises.open(process.env.WATCH, 'a')
for (const name of ['sync', 'datasync']) Object.getPrototypeOf(file)[name] = async () => {}
await file.close()
for (const name of ['fsync', 'fdatasync']) {
  fs[name] = (_, done) => process.nextTick(done, null)
  fs[`${name}Sync`] = () => {}
}
syncBuiltinESMExports()
