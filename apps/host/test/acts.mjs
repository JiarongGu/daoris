// What a stand-in does in ./talk.test.ts, ./rooms.test.ts, ./companions.test.ts and ./phones.test.ts, whichever maker's it is. It goes by the last line it is
// told, and writes down all that it hears: RUN[a command], WRITE[a file: a text], HAND[somebody: what they are to do], ASK[a command], KEEP[what is to be known in
// the project], USE[a tool of Daoris's, and what it is given], SAY[an answer], NOTE[what is new on its page], SLOWLY, and sent off by another agent DONE and a file it is to name as its own. Asked to dream it says what is in STAND_IN_NIGHT,
// where `@some words` stands for the number of the record that has them, and it finds nothing wrong with what was made of a night.
import { execFile } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const did = (what) => appendFileSync(process.env.STAND_IN_LOG, `${JSON.stringify(what)}\n`)
const run = (command) => new Promise((done) => execFile(command, { shell: true, windowsHide: true }, (error, out, err) => done(`${error ? `exit ${error.code} ` : ''}${out}${err}`)))
function night(heard) {
  const records = heard.split('\n').filter((line) => line.startsWith('{"source"')).map((line) => JSON.parse(line))
  return JSON.stringify(JSON.parse(process.env.STAND_IN_NIGHT, (_, value) => (typeof value === 'string' && value.startsWith('@') ? records.find(({ text }) => text.includes(value.slice(1)))?.source : value)))
}
const audit = (heard) => JSON.stringify({ checks: JSON.parse(heard.slice(heard.lastIndexOf('\n\n['))).map(({ id, statements, sources }) => ({ id, support: statements.map(() => sources.map((_, at) => at + 1)), contradicts: false, misattributed: false, kept: [] })) })

/** `told` is what it was started with, where its maker takes that apart from the words, and `folders` those that it may look in beside its own. */
export default async function act({ agent, heard, told, tools, folders, write, edit, mayRun, tool }) {
  did({ agent, pid: process.pid, session: process.env.ORCA_AGENT_SESSION_ID, cwd: process.cwd(), heard, told, tools, folders })
  if (heard.startsWith('Refine memory')) return write(night(heard))
  if (heard.startsWith('Independently audit')) return write(audit(heard))
  // Around words from a phone Orca says who wrote them.
  const last = (/\[Orca: their message\]\n<{3,}\n([^]*?)\n>{3,}/.exec(heard)?.[1] ?? heard).split(/\r?\n/).filter((line) => line.trim()).at(-1) ?? '', order = (name) => new RegExp(`${name}\\[(.*?)\\]`).exec(last)?.[1]
  const command = order('RUN'), file = order('WRITE'), handed = order('HAND'), asked = order('ASK'), kept = order('KEEP'), used = order('USE'), said = order('SAY'), noted = order('NOTE')
  if (command) {
    const out = await run(command)
    did({ agent, command, out })
    return write(`It ran: ${out.trim().slice(0, 300)}`)
  }
  if (kept) return write(tools.includes('daoris') ? await tool('project_remember', { content: kept, always: true }) : 'I have no tool for that.')
  if (used) {
    const [, name, given = '{}'] = /^(\w+)\s*(.*)$/.exec(used)
    const answer = await tool(name, JSON.parse(given || '{}'))
    did({ agent, session: process.env.ORCA_AGENT_SESSION_ID, used: name, answer })
    return write(answer)
  }
  if (said) return write(said)
  if (asked) return write((await mayRun(asked)) ? 'I may.' : 'I may not.')
  if (file) {
    const [name, text] = file.split(': ')
    writeFileSync(name, text)
    return write(`Wrote ${name}.`)
  }
  if (noted) {
    const line = readFileSync('MEMORY.md', 'utf8').trimEnd().split(/\r?\n/).at(-1)
    edit(resolve('MEMORY.md'), line, `${line}\n- 2026-12-28 ${noted}`)
  }
  const made = /DONE (\S+)/.exec(last)?.[1], done = made && /send --from (\S+) --type worker_done [^]*?--task-id (\S+) --dispatch-id (\S+)/.exec(heard)
  if (done) {
    const [, from, task, dispatch] = done
    did({ agent, reported: made, out: await run(`orca orchestration send --from ${from} --type worker_done --subject "It is there" --body "Wrote it all down." --task-id ${task} --dispatch-id ${dispatch} --outcome succeeded --files-modified ${made}`) })
    return write('It is reported.')
  }
  if (last.includes('SLOWLY')) {
    write('I am at it.')
    return delay(60_000, undefined, { ref: false })
  }
  if (/mentioned you/.test(heard)) return write(`${agent} did what it was handed.`)
  if (handed) return write(`@${handed.replace(': ', ' ')}`)
  return write(`${agent} heard: ${last.slice(0, 80)}`)
}
