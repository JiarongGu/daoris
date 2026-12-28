// What Daoris itself is set to, in one file in its folder. All else is Orca's to keep.
import { ARRANGEMENTS, type ArrangementName } from '@daoris/kernel'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import type { Place } from '@daoris/character'
import type { Before } from './before.ts'
import type { Nights } from './companions.ts'
import type { About, ProjectSays } from './projects.ts'

export type Settings = {
  /** The program of an agent that is not simply on PATH, by maker. */
  commands: Readonly<Record<string, string>>
  /** What the person has it started with besides, as they would write it in a command line, and the variables it is given, by maker. */
  args: Readonly<Record<string, string>>
  env: Readonly<Record<string, Readonly<Record<string, string>>>>
  /** The makers of one account whose own sign-in on this computer may be used. */
  computerSignIn: readonly string[]
  /** How it is said who does something, and when. */
  arrangement: ArrangementName
  /** Which companions hear what is said where they are not, and where. */
  listens: Readonly<Record<string, 'all' | readonly string[]>>
  /** What the person said of a project, by its folder: see folderKey in ./projects.ts. */
  projects: Readonly<Record<string, ProjectSays>>
  /** Which project a conversation or a room is about that does not work in its folder, by its id. */
  about: Readonly<Record<string, About>>
  /** The companions that were given what everybody begins with here, where that is not what Orca begins with: see `welcome` in ./companions.ts. */
  welcomed: readonly string[]
  /** The plugins the person has open. */
  plugins: readonly string[]
  /** What companions want decided that got to the person outside the window, by the question, and in which application. Only as long as it waits. */
  brought: Readonly<Record<string, string>>
  /** Who goes over the nights of a companion, by companion. Whoever is not in it does so themselves. */
  nights: Readonly<Record<string, Nights>>
  /** The companions whose memory is in a file that was there before they came. */
  memories: Readonly<Record<string, Place>>
  /** How far a folder from before all of Orca ran here has been brought along, and what of it was not. */
  before: Before
}
const UNSAID: Settings = { commands: {}, args: {}, env: {}, computerSignIn: [], arrangement: 'usual', listens: {}, projects: {}, about: {}, welcomed: [], plugins: [], brought: {}, nights: {}, memories: {}, before: { companions: {}, projects: {} } }

export function openSettings(file: string) {
  const said = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}, unknown = Object.keys(said).filter((name) => !Object.hasOwn(UNSAID, name))
  // Left out in silence, it would look as if it had been done.
  if (unknown.length) throw new Error(`host.json says ${unknown.join(', ')}, which the host does not know`)
  let now: Settings = { ...UNSAID, ...said }
  if (!Object.hasOwn(ARRANGEMENTS, now.arrangement)) throw new Error(`host.json wants the arrangement ${now.arrangement}, and there is none of that name`)
  return {
    get now(): Settings {
      return now
    },
    change(what: Partial<Settings>): void {
      const next = { ...now, ...what }
      writeFileSync(`${file}.new`, `${JSON.stringify(next, null, 2)}\n`)
      renameSync(`${file}.new`, file)
      // Where it could not be written down it is as it was, here too.
      now = next
    }
  }
}
