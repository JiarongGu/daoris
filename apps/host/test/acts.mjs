// What a stand-in does in ./talk.test.ts, ./rooms.test.ts and ./companions.test.ts, whichever maker's it is. It goes by the last line it is told, and
// writes down all that it hears: RUN[a command], WRITE[a file: a text], HAND[somebody: what they are to do], ASK[a command], SLOWLY. At night it says NIGHT.
import { execFile } from 'node:child_process'
import { appendFileSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const did = (what) => appendFileSync(process.env.STAND_IN_LOG, `${JSON.stringify(what)}\n`)
const run = (command) => new Promise((done) => execFile(command, { shell: true, windowsHide: true }, (error, out, err) => done(`${error ? `exit ${error.code} ` : ''}${out}${err}`)))

/** `told` is what it was started with, where its maker takes that apart from the words. */
export default async function act({ agent, heard, told, write, mayRun }) {
  did({ agent, pid: process.pid, session: process.env.ORCA_AGENT_SESSION_ID, cwd: process.cwd(), heard, told })
  if (heard.startsWith('It is night')) return write(process.env.STAND_IN_NIGHT)
  const last = heard.split(/\r?\n/).filter((line) => line.trim()).at(-1) ?? '', order = (name) => new RegExp(`${name}\\[(.*?)\\]`).exec(last)?.[1]
  const command = order('RUN'), file = order('WRITE'), handed = order('HAND'), asked = order('ASK')
  if (command) {
    const out = await run(command)
    did({ agent, command, out })
    return write(`It ran: ${out.trim().slice(0, 300)}`)
  }
  if (asked) return write((await mayRun(asked)) ? 'I may.' : 'I may not.')
  if (file) {
    const [name, text] = file.split(': ')
    writeFileSync(name, text)
    return write(`Wrote ${name}.`)
  }
  if (last.includes('SLOWLY')) {
    write('I am at it.')
    return delay(60_000, undefined, { ref: false })
  }
  if (/mentioned you/.test(heard)) return write(`${agent} did what it was handed.`)
  if (handed) return write(`@${handed.replace(': ', ' ')}`)
  return write(`${agent} heard: ${last.slice(0, 80)}`)
}
