// What the tests of several accounts share: who the person is with each maker, and what the stand-ins are told of them.
import { makerOf, type openHost, type place } from './host.ts'

export const MAKERS = ['claude', 'codex']
export const ONE = 'one@example.invalid'
export const TWO = 'two@example.invalid'
export const HOUR = 3_600_000

export type Host = Awaited<ReturnType<typeof openHost>>
export type At = ReturnType<typeof place>

export const env = (at: At) => ({ STAND_IN_PERSON: at('person.txt'), STAND_IN_LIMITS: at('limits.json'), STAND_IN_REPORT: at('report.json') })
export const accountsOf = async (host: Host, agent: string) =>
  (await makerOf(host, agent)).accounts.map(({ email, name, selected }: any) => [name ?? email, selected])
