// The projects, as far as Orca has no name for it: what the person wants of all work in one, and what is known there. That is the project's and not any
// companion's: whoever works there is told of it, and whoever never did has nothing of it. Where it is kept is the person's to say, each time for one
// project: by Daoris on this computer, by the agents in the project's own documents, or nowhere.
import type { Memories, Tool } from '@daoris/character'
import { setDay, setFolderAtHand, setProjectOf, tuiAgentDisplayName } from '@daoris/refs/orca'
import { resolve } from 'node:path'
import { companionIn, conversation, isInRoom, roomOf, type Orca } from './orca.ts'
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
const NOWHERE = 'The person wants nothing kept of what is said and learned in the work here. Make no note of it for later, neither in this folder nor on a page of your own.'
const BY_TOOL = 'What will help whoever works in this project next, keep with the tool `project_remember` of `daoris`: a convention you were told, a decision and why, what you learned here that cannot be read in the files. What is about the person, or your own way of working, is not the project\'s. `project_lookup` finds more than you are told by yourself.'

type Parts = { data: string; orca(): Orca; settings: ReturnType<typeof openSettings>; memories: Memories }
/** Before Orca is started: an agent can go to work right away. */
export function openProjects({ data, orca, settings, memories }: Parts) {
  /** What the agent of each conversation has been told of its project in the context it is in, until this process ends. In another one it is told once more.
   *  `known` is missing where nobody can say what it knows of what is kept there. */
  const told = new Map<string, { context: string; standing: string; known?: ReadonlySet<number> | undefined }>()
  const saysOf = (folder: string): ProjectSays => settings.now.projects[folderKey(folder)] ?? {}
  /** Orca has a project for what belongs to none, in Daoris's own folder. One there that the person had by a name is a project all the same. */
  const isHome = (folder: string): boolean => folder.startsWith(data) && !Object.hasOwn(settings.now.projects, folderKey(folder))
  const ownerOf = (folder: string) => `project/${folderKey(folder)}` as const
  const folderOf = (project: string): string => {
    const { path } = orca().store.getRepo(project) ?? {}
    if (path === undefined) throw new Error('that project is not there any more')
    return path
  }

  /** What was said of a companion's conversation, or of the room it is in. */
  function saidOf(sessionId: string): About | undefined {
    const { about } = settings.now, room = roomOf(orca(), sessionId)
    return about[sessionId] ?? (room === undefined ? undefined : about[room])
  }
  /** The project a conversation is about, and whether what is known there is brought along. */
  function aboutOf(sessionId: string): (About & { folder: string }) | undefined {
    const said = saidOf(sessionId) ?? { project: conversation(sessionId)?.location.workspaceId.split('::')[0] ?? '' }
    const folder = orca().store.getRepo(said.project)?.path
    return folder === undefined || isHome(folder) ? undefined : { ...said, folder }
  }
  /** The project whose memory whoever is at work there reads and adds to. */
  function keepsIn(sessionId: string): string | undefined {
    const about = aboutOf(sessionId)
    return about && !about.alone && (saysOf(about.folder).memory ?? 'daoris') === 'daoris' ? about.folder : undefined
  }
  const nameOf = ({ project, folder }: About & { folder: string }): string => orca().store.getRepos().find(({ id }) => id === project)?.displayName ?? folder

  // A companion goes over all their conversations at night. Of work where nothing is to be kept they hear nothing then either, nor of work in a room or a
  // project that is gone: nobody can say any more what the person wanted of it. Of any other they are told whose what was learned there is.
  setDay((sessionId, title) => {
    const about = aboutOf(sessionId), isGone = !about && (!!saidOf(sessionId) || (isInRoom(sessionId) && !roomOf(orca(), sessionId)))
    if (isGone || (about && saysOf(about.folder).memory === 'none')) return undefined
    return about ? `${title ?? 'A conversation'}, at work on the project "${nameOf(about)}"` : title
  })

  // What the person has turned off for a project is off for whoever works on it, though a companion works from their own home.
  setProjectOf((sessionId) => aboutOf(sessionId)?.project)
  // The folder that the person chose is hers to look at as her own home is. What she may change there goes by what she may do.
  setFolderAtHand((sessionId) => (companionIn(orca(), sessionId) ? aboutOf(sessionId)?.folder : undefined))

  return {
    saysOf, isHome, folderOf,
    say(folder: string, what: ProjectSays): void {
      const { memory, rules } = { ...saysOf(folder), ...what }
      settings.change({ projects: { ...settings.now.projects, [folderKey(folder)]: { ...(memory && memory !== 'daoris' ? { memory } : {}), ...(rules?.trim() ? { rules: rules.trim() } : {}) } } })
    },
    /** That conversation or room is about this project from now on, or about none. Orca gives back one that was begun and never spoken in. */
    about({ id, project, alone }: Partial<About> & { id: string }): void {
      const { [id]: _, ...others } = settings.now.about
      settings.change({ about: project === undefined ? others : { ...others, [id]: { project, ...(alone ? { alone } : {}) } } })
    },
    /** What an agent is told of the project it works in, ahead of these words: all that it has not been told in this context, and what does not hold any more.
     *  A companion works from their own home, and so is told where that is.
     *  `began` is when the conversation did: something of the contexts before can have come along. `given` is called once it has it. */
    async tells(sessionId: string, words: string, { context, began }: { context: string; began: Date }): Promise<{ text: string; given(): void } | undefined> {
      const about = aboutOf(sessionId)
      if (!about) return
      const { memory = 'daoris', rules } = saysOf(about.folder), last = told.get(sessionId), was = last?.context === context ? last : undefined, isKept = memory === 'daoris' && !about.alone, isAway = !!companionIn(orca(), sessionId)
      const { text: known, gone, ...now } = isKept ? await memories.tells(ownerOf(about.folder), words, was?.known ?? { since: began }) : { text: '', gone: [], known: was?.known }
      const standing = [isAway && `What you are asked here is to be done in this folder, and not in your own: ${about.folder.replaceAll('\\', '/')}`, rules && `This holds for all work here, in the person's words:\n${rules}`, !about.alone && memory === 'documents' && IN_DOCUMENTS, memory === 'none' && NOWHERE, isKept && BY_TOOL].filter(Boolean).join('\n\n')
      const text = [standing !== (was?.standing ?? '') && standing, known, gone.length > 0 && `This does not hold here any more: ${gone.map((id) => `[${id}]`).join(', ')}`].filter(Boolean).join('\n\n')
      if (!text) return
      return { text: `## The project: ${nameOf(about)}\n\n${text}`, given: () => void told.set(sessionId, { context, standing, known: now.known }) }
    },
    /** With which the agent of that conversation goes through what is known in its project, and adds to it. None where nothing is kept here for one. */
    toolsIn(sessionId: string): Tool[] {
      const folder = keepsIn(sessionId)
      return folder === undefined ? [] : memories.tools(ownerOf(folder), companionIn(orca(), sessionId)?.name ?? tuiAgentDisplayName(conversation(sessionId)?.provider ?? '') ?? 'an agent')
    },
    /** All that is and was known in a project. */
    remembers: async ({ project }: { project: string }) => ({ memories: await memories.history(ownerOf(folderOf(project))) }),
    /** The person has something kept there, in place of what they name. */
    keep: ({ project, text, why, replaces }: { project: string; text: string; why?: string; replaces?: number }): Promise<void> =>
      memories.learn(ownerOf(folderOf(project)), { text, why, always: true, by: 'the person', replaces: replaces === undefined ? [] : [replaces] }),
    takeBack: async ({ project, id, why }: { project: string; id: number; why?: string }): Promise<void> => {
      if (!(await memories.end(ownerOf(folderOf(project)), id, why || 'the person'))) throw new Error('that does not hold any more')
    }
  }
}
export type Projects = ReturnType<typeof openProjects>
