// The projects, as far as Orca has no name for it: what the person wants of all work in one, and what is known there. That is the project's and not any
// companion's: whoever works there is told of it, and whoever never did has nothing of it. Where it is kept is the person's to say, each time for one
// project: by Daoris on this computer, by the agents in the project's own documents, or nowhere.
import type { Known, Memories, Paper, Tool } from '@daoris/character'
import { setDay, setFolderAtHand, setProjectOf, tuiAgentDisplayName } from '@daoris/refs/orca'
import { glob, readFile, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { companionIn, conversation, isInRoom, roomOf, type Orca } from './orca.ts'
import type { Work } from './hearing.ts'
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
const NOWHERE = 'The person wants nothing kept of this project: not what is said, decided or learned of it, neither in this folder nor anywhere else.'
/** For a companion, who has a page of their own and keeps most things there. */
const THEIRS = 'That holds for your own memory as well: that you worked here is noted, with the days, and nothing more. Put nothing of it in MEMORY.md, also not what you promise here or how they want you to work. It would be taken off again.'
const BY_TOOL = 'What will help whoever works in this project next, keep with the tool `project_remember` of `daoris`: a convention you were told, a decision and why, what you learned here that cannot be read in the files. What is about the person, or your own way of working, is not the project\'s. `project_lookup` finds more than you are told by yourself, and `projects_ask` what the other projects here have settled already.'

/** So much of a project's own documents is looked through. */
const PAPERS = { files: 200, bytes: 200_000 }
/** What a project says of itself in its folder. */
async function papersIn(folder: string): Promise<Paper[]> {
  const papers: Paper[] = []
  for (const pattern of ['*.md', 'docs/**/*.md']) for await (const path of glob(pattern, { cwd: folder, exclude: (path) => String(path).includes('node_modules') })) {
    if (papers.length >= PAPERS.files) return papers
    const { size, mtime } = await stat(join(folder, path))
    if (size <= PAPERS.bytes) papers.push({ path: path.replaceAll('\\', '/'), text: await readFile(join(folder, path), 'utf8'), at: mtime })
  }
  return papers
}

type Parts = { data: string; orca(): Orca; settings: ReturnType<typeof openSettings>; memories: Memories }
/** Before Orca is started: an agent can go to work right away. */
export function openProjects({ data, orca, settings, memories }: Parts) {
  /** What the agent of each conversation has been told of its project in the context it is in, until this process ends. In another one it is told once more.
   *  `known` is missing where nobody can say what it knows of what is kept there. */
  const told = new Map<string, { context: string; standing: string; known?: ReadonlySet<number> | undefined; elsewhere?: ReadonlySet<string> | undefined }>()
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
  /** Where the person wants nothing kept, by the name what is said of a project goes under. */
  const shut = (): string[] => Object.entries(settings.now.projects).flatMap(([folder, { memory }]) => (memory === 'none' ? folder : []))
  const nameOf = ({ project, folder }: Pick<About, 'project'> & { folder: string }): string => orca().store.getRepos().find(({ id }) => id === project)?.displayName ?? folder

  /** What was said in a room or of a project that is gone is of none that can be named: nobody can say any more what the person wanted of it. */
  function workOf(sessionId: string): Work | undefined {
    const about = aboutOf(sessionId)
    if (!about) return saidOf(sessionId) || (isInRoom(sessionId) && !roomOf(orca(), sessionId)) ? undefined : { isKept: true }
    return workIn(about)
  }
  const workIn = (at: Pick<About, 'project'> & { folder: string }): Work => ({ project: nameOf(at), folder: folderKey(at.folder), isKept: saysOf(at.folder).memory !== 'none' })
  /** The same of a workspace, which has the project's id ahead of its folder. */
  function workAt(workspace: string): Work | undefined {
    const project = workspace.split('::')[0]!, folder = orca().store.getRepo(project)?.path
    return folder === undefined || isHome(folder) ? undefined : workIn({ project, folder })
  }
  // Where nothing was said but in work of which nothing is to be kept, there is nothing for a night to go over.
  setDay((sessionId, title) => (workOf(sessionId)?.isKept ? title : undefined))

  // What the person has turned off for a project is off for whoever works on it, though a companion works from their own home.
  setProjectOf((sessionId) => aboutOf(sessionId)?.project)
  // The folder that the person chose is hers to look at as her own home is. What she may change there goes by what she may do.
  setFolderAtHand((sessionId) => (companionIn(orca(), sessionId) ? aboutOf(sessionId)?.folder : undefined))

  /** The other projects that can be asked, each where it has what is known there. One where nothing is kept has nothing to say. */
  const others = (sessionId: string): { name: string; path: string; inPapers: boolean }[] => {
    const here = aboutOf(sessionId)?.folder
    return orca().store.getRepos().flatMap(({ path, displayName: name }) => { const { memory = 'daoris' } = saysOf(path); return isHome(path) || path === here || memory === 'none' ? [] : [{ name, path, inPapers: memory === 'documents' }] })
  }
  const ask = (sessionId: string): Known[] => others(sessionId).map(({ name, path, inPapers }) => (inPapers ? { name, papers: () => papersIn(path) } : { name, owner: ownerOf(path) }))

  return {
    saysOf, isHome, folderOf, workOf, workAt, shut,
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
      // Not what is known elsewhere, but that something is: whether it fits here is for whoever asks to judge.
      const elsewhere = about.alone ? [] : (await Promise.all(others(sessionId).map(async ({ name, path, inPapers }) => (!inPapers && !was?.elsewhere?.has(name) && (await memories.knowsOf(ownerOf(path), words)) ? [name] : [])))).flat()
      const standing = [isAway && `What you are asked here is to be done in this folder, and not in your own: ${about.folder.replaceAll('\\', '/')}`, rules && `This holds for all work here, in the person's words:\n${rules}`, !about.alone && memory === 'documents' && IN_DOCUMENTS, memory === 'none' && NOWHERE, memory === 'none' && isAway && THEIRS, isKept && BY_TOOL].filter(Boolean).join('\n\n')
      const text = [standing !== (was?.standing ?? '') && standing, known, gone.length > 0 && `This does not hold here any more: ${gone.map((id) => `[${id}]`).join(', ')}`, elsewhere.length > 0 && `Something that may bear on this was settled in another project already: ${elsewhere.join(', ')}. Ask with \`projects_ask\` before you settle it here, and judge whether it fits.`].filter(Boolean).join('\n\n')
      if (!text) return
      return { text: `## The project: ${nameOf(about)}\n\n${text}`, given: () => void told.set(sessionId, { context, standing, known: now.known, elsewhere: new Set([...(was?.elsewhere ?? []), ...elsewhere]) }) }
    },
    /** With which the agent of that conversation goes through what is known in its project, and adds to it, where that is kept here, and asks the others. One
     *  that is to go without what is known has neither. */
    toolsIn(sessionId: string): Tool[] {
      if (saidOf(sessionId)?.alone) return []
      const folder = keepsIn(sessionId)
      return [...(folder === undefined ? [] : memories.tools(ownerOf(folder), companionIn(orca(), sessionId)?.name ?? tuiAgentDisplayName(conversation(sessionId)?.provider ?? '') ?? 'an agent')), memories.asksOthers(() => ask(sessionId))]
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
