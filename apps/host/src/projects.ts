// The projects, as far as Orca has no name for it: what the person wants of all work in one, and what is known there. That is the project's and not any
// companion's: whoever works there is told of it, and whoever never did has nothing of it. Where it is kept is the person's to say, each time for one
// project: by Daoris on this computer, by the agents in the project's own documents, or nowhere.
import type { Memories, Remembered } from '@daoris/character'
import { tuiAgentDisplayName } from '@daoris/refs/orca'
import { resolve } from 'node:path'
import { companionIn, conversation, roomOf, type Orca } from './orca.ts'
import type { openSettings } from './settings.ts'

export type ProjectSays = {
  /** Left out, by Daoris. */
  memory?: 'daoris' | 'documents' | 'none' | undefined
  /** What holds for all work there, in the person's words. */
  rules?: string | undefined
}
/** A companion works from their own home, so it is said which project they are at. With `alone` they go without what is known there. */
export type About = { project: string; alone?: true | undefined }

/** A folder by the name that what is said of it is kept under. It is the same one after it was taken out of the list and put back. */
export const folderKey = (folder: string): string => (process.platform === 'win32' ? resolve(folder).toLowerCase() : resolve(folder))

const IN_DOCUMENTS = "What has been learned here is in this folder's own AGENTS.md and docs. Read them before you begin. Write down there what others who work here will need, and correct there what no longer holds."
const BY_TOOL = 'What will help whoever works in this project next, keep with the tool `remember` of `daoris`: a convention you were told, a decision and why, what you learned here that cannot be read in the files. What is about the person, or your own way of working, is not the project\'s.'

type Parts = { data: string; orca(): Orca; settings: ReturnType<typeof openSettings>; memories: Memories }
/** Before Orca is started: an agent can go to work right away. */
export function openProjects({ data, orca, settings, memories }: Parts) {
  /** What the agent of each conversation has been told of its project, until this process ends. After that it is told once more. */
  const told = new Map<string, { standing: string; known: ReadonlySet<number> }>()
  const saysOf = (folder: string): ProjectSays => settings.now.projects[folderKey(folder)] ?? {}
  /** Orca has a project for what belongs to none, in Daoris's own folder. One there that the person had by a name is a project all the same. */
  const isHome = (folder: string): boolean => folder.startsWith(data) && !Object.hasOwn(settings.now.projects, folderKey(folder))
  const ownerOf = (folder: string) => `project/${folderKey(folder)}` as const
  const folderOf = (project: string): string => {
    const { path } = orca().store.getRepo(project) ?? {}
    if (path === undefined) throw new Error('that project is not there any more')
    return path
  }

  /** The project a conversation is about, and whether what is known there is brought along. */
  async function aboutOf(sessionId: string): Promise<(About & { folder: string }) | undefined> {
    const { about } = settings.now, room = await roomOf(orca(), [sessionId]).catch(() => undefined)
    const said = about[sessionId] ?? (room === undefined ? undefined : about[room]) ?? { project: conversation(sessionId)?.location.workspaceId.split('::')[0] ?? '' }
    const folder = orca().store.getRepo(said.project)?.path
    return folder === undefined || isHome(folder) ? undefined : { ...said, folder }
  }
  /** The project whose memory whoever is at work there reads and adds to. */
  async function keepsIn(sessionId: string): Promise<string | undefined> {
    const about = await aboutOf(sessionId)
    return about && !about.alone && (saysOf(about.folder).memory ?? 'daoris') === 'daoris' ? about.folder : undefined
  }
  const listed = (all: readonly Remembered[]) => all.map(({ id, text }) => `[${id}] ${text}`).join('\n')

  return {
    saysOf, isHome, folderOf, keepsIn,
    say(folder: string, what: ProjectSays): void {
      const { memory, rules } = { ...saysOf(folder), ...what }
      settings.change({ projects: { ...settings.now.projects, [folderKey(folder)]: { ...(memory && memory !== 'daoris' ? { memory } : {}), ...(rules?.trim() ? { rules: rules.trim() } : {}) } } })
    },
    /** That conversation or room is about this project from now on, or about none. Orca gives back one that was begun and never spoken in. */
    about({ id, project, alone }: Partial<About> & { id: string }): void {
      const { [id]: _, ...others } = settings.now.about
      settings.change({ about: project === undefined ? others : { ...others, [id]: { project, ...(alone ? { alone } : {}) } } })
    },
    /** What an agent is told of the project it works in, ahead of these words: all that it has not been told, and what does not hold any more. `given` is
     *  called once it has it. */
    async tells(sessionId: string, words: string): Promise<{ text: string; given(): void } | undefined> {
      const about = await aboutOf(sessionId)
      if (!about) return
      const { memory = 'daoris', rules } = saysOf(about.folder), was = told.get(sessionId) ?? { standing: '', known: new Set<number>() }, isKept = memory === 'daoris' && !about.alone
      const { always, comes, holds } = isKept ? await memories.knows(ownerOf(about.folder), words) : { always: [], comes: [], holds: was.known }
      const standing = [rules && `This holds for all work here, in the person's words:\n${rules}`, !about.alone && memory === 'documents' && IN_DOCUMENTS, isKept && BY_TOOL].filter(Boolean).join('\n\n')
      const fresh = [...always, ...comes].filter(({ id }) => !was.known.has(id)), gone = [...was.known].filter((id) => !holds.has(id))
      const text = [standing !== was.standing && standing, fresh.length > 0 && `Known here, each by its number:\n${listed(fresh)}`, gone.length > 0 && `This does not hold here any more: ${gone.map((id) => `[${id}]`).join(', ')}`].filter(Boolean).join('\n\n')
      if (!text) return
      const name = orca().store.getRepos().find(({ id }) => id === about.project)?.displayName ?? about.folder
      return { text: `## The project: ${name}\n\n${text}`, given: () => void told.set(sessionId, { standing, known: new Set([...[...was.known].filter((id) => holds.has(id)), ...fresh.map(({ id }) => id)]) }) }
    },
    /** An agent has something kept in the project it works in. */
    async learn(sessionId: string, { text, always, replaces }: { text: string; always?: boolean | undefined; replaces?: readonly number[] | undefined }) {
      const folder = await keepsIn(sessionId)
      if (folder === undefined) throw new Error('nothing is kept here for a project. Tell the person what you would have kept')
      const by = companionIn(orca(), sessionId)?.name ?? tuiAgentDisplayName(conversation(sessionId)?.provider ?? '') ?? 'an agent'
      return memories.learn(ownerOf(folder), { text, always, replaces, by, date: new Date().toLocaleDateString('sv') })
    },
    /** All that is and was known in a project. */
    remembers: async ({ project }: { project: string }) => ({ memories: await memories.history(ownerOf(folderOf(project))) }),
    /** The person has something kept there, in place of what they name. */
    keep: async ({ project, text, why, replaces = [] }: { project: string; text: string; why?: string; replaces?: readonly number[] }): Promise<void> =>
      void (await memories.learn(ownerOf(folderOf(project)), { text, why, always: true, by: 'the person', date: new Date().toLocaleDateString('sv'), replaces })),
    takeBack: async ({ project, id }: { project: string; id: number }): Promise<void> => {
      if (!(await memories.end(ownerOf(folderOf(project)), id, 'the person'))) throw new Error('that does not hold any more')
    }
  }
}
export type Projects = ReturnType<typeof openProjects>
