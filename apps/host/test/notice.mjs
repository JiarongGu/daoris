// What a stand-in does in ./rooms.test.ts, whichever maker's it is: writes a notice for a dinner and puts it up, checks one, or
// takes note of how dates are written. It goes by what it has been told, and writes down each thing it hears and does.
import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const did = (what) => appendFileSync(process.env.STAND_IN_LOG, `${JSON.stringify(what)}\n`)

const WHEN = { colleague: 'Kai', question: 'When do we eat?' }
const FOR_TWELVE = { colleague: 'Kai', question: 'Is it enough for twelve?' }
/** How often it was told something. It goes on with what it heard last. */
let heardTimes = 0

export default async function atWork(words) {
  const { agent, heard, model, effort, mode, folders, pictures, tools, usedUp, write, mayRun, tool } = words
  did({ agent, heard, model, effort, mode, folders, pictures, tools })
  const time = ++heardTimes
  const cut = () => (did({ cut: heard }), write('Let me see.'), { usedUp: true })
  if (usedUp()) return cut()
  const last = heard.split('\n\n').at(-1)
  if (/asks you: Is Saturday/.test(heard)) return write('Yes, the 3rd.')
  if (/water the-plants/.test(heard) && /yours to decide/.test(heard)) return write('They are our own.'), write('Allow\nThey are dry.')
  if (/yours to decide/.test(heard)) return write('Everybody in the house will see it, so I would rather leave it to them.')
  if (/Fail it/.test(last)) {
    await mayRun('put-up notice.txt')
    return { failed: 'You have hit your limit.' }
  }
  if (/Check it/.test(last)) return write(`Checked: ${/the 3rd/.test(heard) ? 'the day is right.' : 'I have not seen it.'}`)
  if (/Water the plants/.test(last)) return write((await mayRun('water the-plants')) ? 'They are watered.' : 'They are still dry.')
  if (/Keep the oven on/.test(last)) {
    words.plan([['Light the oven', 'completed'], ['Bake', 'in_progress']])
    words.leave('oven --watch')
    return write('It is on.')
  }
  if (/Light the oven/.test(last)) {
    words.leave('oven --tell-me')
    return write('It is lit.')
  }
  if (/Heat the oven/.test(last)) {
    words.leave('oven --until-hot', 300)
    return write('It is on.')
  }
  if (/Warm the oven/.test(last)) {
    words.leave('oven --slowly', 300)
    return write('It is on.')
  }
  if (/Burn the pie/.test(last)) {
    words.leave('oven --until-hot', 500)
    return { failed: 'The oven is out of reach.' }
  }
  if (/Drop the plate/.test(last)) {
    words.leave('sweep --twice', 300)
    return { failed: 'It fell.' }
  }
  if (/^<task-notification>sweep/.test(heard)) {
    words.piece('Half of it')
    await delay(7000)
    words.piece(' is swept.')
    return words.whole('Half of it is swept.')
  }
  if (/^<task-notification>oven --slowly/.test(heard)) {
    while (!existsSync(process.env.STAND_IN_GO)) await delay(10)
    return write('It is warm.')
  }
  // It woke because that is over, or was cut off after it had.
  if (/^<task-notification>|by yourself/.test(heard)) return write((await mayRun('ring the-bell')) ? 'It is hot.' : 'It is hot. I did not ring.')
  // Work that another maker's agent goes on with halfway. What Kai is asked he answers only once he is let.
  if (/Bake from the notes/.test(last)) {
    for (const [n, what] of ['Flour, two pounds.', 'Eggs, a dozen.', 'Sugar, one cup.'].entries()) words.look(`note-${n + 1}.txt`, what)
    // The same twice. The person says no to the one and yes to the other.
    for (const _ of [1, 2]) await mayRun('taste --all')
    words.leave('oven --watch')
    did({ both: [await tool('ask_colleague', FOR_TWELVE)] })
    if (time === heardTimes) return delay(60_000, undefined, { ref: false })
    return
  }
  if (/Where are you/.test(last)) return write('Half of it is there.')
  if (/Finish it/.test(last)) return write(/Is it enough for twelve\?/.test(heard) ? 'I go on as soon as Kai has answered.' : 'I have not asked anybody.')
  if (/^Kai: Plenty/.test(last)) return write('Baked for twelve.')
  if (/asks you: Is it enough/.test(heard)) {
    while (!existsSync(process.env.STAND_IN_GO)) await delay(10)
    return write('Plenty.')
  }
  if (/Read the old(er)? book/.test(last)) {
    words.look('book.txt', `The first line. ${'Then it goes on. '.repeat(/older/.test(last) ? 6000 : 1500)}`)
    return write('It is long.')
  }
  if (/Say it first/.test(last)) {
    await tool('remember', { text: 'Says how it came out before anything else.', whose: 'mine', always: true, replaces: [] })
    return write('I will.')
  }
  // What is told as taken back is not gone by.
  if (/How is it going/.test(last)) return write(/Says how it came out/.test(heard.split('Taken back')[0]) ? 'Done, and here is the rest.' : 'Let me tell you from the beginning.')
  if (/Take your time/.test(last)) {
    write('Thinking')
    return delay(60_000, undefined, { ref: false })
  }

  const [, lines, beside] = /Write (\d+) lines(?: beside a (\w+))?/.exec(last) ?? []
  if (lines) return write((await words.mayWrite(join(process.cwd(), 'notice.txt'), 'Dinner for everybody.\n'.repeat(lines), beside)) ? 'Written.' : 'Not written.')

  // Two tools of its own at once, the first of which waits for Kai. As long as it is told to, it asks on in the same words, and
  // thinks for a while before each time.
  if (/Ask Kai when/.test(last)) {
    let [asked, kept] = await Promise.all([tool('ask_colleague', WHEN), tool('remember', { text: 'We eat at home.', whose: 'project' })])
    did({ both: [asked, kept] })
    if (usedUp()) return cut()
    while (/still working/.test(asked)) {
      await delay(1000)
      if (time !== heardTimes) return delay(60_000, undefined, { ref: false })
      asked = await tool('ask_colleague', WHEN)
    }
    return write(asked)
  }
  if (/asks you: When do we eat/.test(heard)) {
    while (!existsSync(process.env.STAND_IN_GO)) await delay(10)
    return write('At six.')
  }
  // What it was at already is answered as well, in words of its own.
  if (/brings a dish/.test(last)) {
    write(await tool('ask_colleague', WHEN))
    return write('Everybody brings a dish.')
  }

  // Another server's tool, called as one of ours is and given the same. It thinks for a moment about what comes of it, or for many steps.
  if (/Look it up/.test(last)) {
    const found = await tool('remember', { text: 'dinner', whose: 'mine' }, 'notes_daoris')
    await delay(300)
    if (/at length/.test(last)) for (let step = 1; step <= 60; step++) write(`Step ${step}.`)
    return write(found)
  }

  const convention = /dates (in full|short)/.exec(last)
  if (convention) {
    const text = `Write dates ${convention[1]}.`
    const answer = await tool('remember', { text, whose: 'project', always: true })
    did({ agent, remember: answer })
    const [, before] = /\[(\d+)\]/.exec(answer) ?? []
    if (before) did({ agent, remember: await tool('remember', { text, whose: 'project', always: true, replaces: [Number(before)] }) })
    return write('I will.')
  }

  const day = /\] Write dates in full/.test(heard) ? 'Saturday, 3 January 2026' : /\] Write dates short/.test(heard) ? 'Sat 3 Jan' : 'Saturday the 3rd'
  if (!/Put it up/.test(heard)) return write(`Dinner on ${day}.`)
  if (!/Yes, the 3rd/.test(heard)) did({ agent, asked: await tool('ask_colleague', { colleague: 'Kai', question: 'Is Saturday the 3rd?' }) })
  if (await mayRun('put-up notice.txt')) {
    did({ agent, ran: 'put-up notice.txt' })
    return write(`Dinner on ${day}. It is up.`)
  }
  return write(`Dinner on ${day}. It is not up.`)
}
