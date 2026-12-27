import assert from 'node:assert/strict'
import test from 'node:test'
import { ARRANGEMENTS, openKernel, type Said } from '../src/index.ts'

const said = (what: Partial<Said> = {}): Said => ({
  kind: 'post', place: 'kitchen', from: 'person', text: 'Dinner?', named: false,
  among: [{ id: 'ann', name: 'Ann', busy: false }, { id: 'kai', name: 'Kai', busy: false }], ...what
})
/** It is asked whom something goes to, and said. */
const pass = (kernel: ReturnType<typeof openKernel>, what: Said, usual: readonly string[]) => {
  const to = kernel.choose(what, usual)
  kernel.tell(what, to)
  return to
}

test('it goes to whom it would go to, until things are arranged another way', () => {
  const kernel = openKernel()
  assert.deepEqual(pass(kernel, said(), ['ann']), ['ann'])
  kernel.arrange(ARRANGEMENTS.turns())
  assert.deepEqual([1, 2, 3].map(() => pass(kernel, said(), ['ann', 'kai'])), [['ann'], ['kai'], ['ann']])
  assert.deepEqual([pass(kernel, said(), ['kai']), pass(kernel, said(), [])], [['kai'], []], 'only those who are to answer there take turns')
  assert.deepEqual(pass(kernel, said({ named: true }), ['ann']), ['ann'], 'whoever is named does it')
  kernel.arrange(ARRANGEMENTS.free())
  assert.deepEqual(pass(kernel, said(), ['ann', 'kai']), ['ann', 'kai'])
  const among = said().among.map((one) => ({ ...one, busy: one.id === 'ann' }))
  assert.deepEqual([pass(kernel, said({ among }), ['ann', 'kai']), pass(kernel, said({ among }), ['ann'])], [['kai'], ['ann']], 'whoever is busy is left at it, unless there is nobody else to answer')
  assert.deepEqual(pass(kernel, said({ kind: 'answer', from: 'kai', among }), []), [], 'an answer that hands on to nobody is the end of it')
  assert.deepEqual(pass(kernel, said({ among: [] }), ['somebody']), ['somebody'], 'what is settled stays so')
})

test('an arrangement that fails, or names somebody who is not there, changes nothing', () => {
  const errors: unknown[] = [], kernel = openKernel((error) => errors.push(error))
  kernel.arrange({ who: () => ['nobody'] })
  assert.deepEqual(pass(kernel, said(), ['ann']), ['ann'])
  kernel.arrange({ who: () => { throw new Error('no') } })
  assert.deepEqual(pass(kernel, said(), ['ann']), ['ann'])
  assert.equal(errors.length, 2)
})

test('whoever listens hears it once, named or not', () => {
  const kernel = openKernel(), all: string[] = [], answers: string[] = []
  kernel.listen(({ text, to }) => all.push(`${text} ${to}`))
  const stop = kernel.listen(({ text }) => answers.push(text), { place: 'kitchen', kinds: ['answer'] })
  pass(kernel, said(), ['ann'])
  pass(kernel, said({ kind: 'answer', from: 'ann', text: 'At six.' }), [])
  pass(kernel, said({ kind: 'answer', from: 'ann', place: 'garden', text: 'Later.' }), [])
  stop()
  pass(kernel, said({ kind: 'answer', from: 'kai', text: 'Yes.' }), [])
  assert.deepEqual(all, ['Dinner? ann', 'At six. ', 'Later. ', 'Yes. '])
  assert.deepEqual(answers, ['At six.'])
})

test('what is asked beforehand is heard only once it was said', () => {
  const kernel = openKernel(), all: string[] = []
  kernel.listen(({ text, to }) => all.push(`${text} ${to}`))
  assert.deepEqual(kernel.choose(said(), ['ann']), ['ann'])
  assert.deepEqual(all, [])
  kernel.tell(said(), ['ann'])
  assert.deepEqual(all, ['Dinner? ann'])
})

test('a turn waits until it may begin, and no longer than the arrangement holds', async () => {
  const kernel = openKernel(), order: string[] = []
  await kernel.begin({ session: 'one', from: 'person' })
  let go = () => {}
  kernel.arrange({ when: () => new Promise((next) => (go = next)) })
  const first = kernel.begin({ session: 'one', from: 'person' }).then(() => order.push('first'))
  await new Promise((next) => setImmediate(next))
  order.push('waited')
  go()
  await first
  const second = kernel.begin({ session: 'two', from: 'person' }).then(() => order.push('second'))
  kernel.arrange({})
  await second
  kernel.arrange({ when: () => new Promise(() => {}) })
  const third = kernel.begin({ session: 'three', from: 'person' })
  kernel.close()
  await third
  assert.deepEqual(order, ['waited', 'first', 'second'])
})
