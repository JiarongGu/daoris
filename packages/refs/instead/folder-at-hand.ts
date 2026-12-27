// Stands in for where Orca lets Claude look at files that are not in the folder it works in: those that came with somebody's words. A companion works from
// their own home, and the folder the person chose for the work is another one to Claude, which asks before it looks at anything there. It is told of that folder
// in the same way. Each time replaces what was said before, so both go together.
import { grantClaudeAttachmentFolders as theirs } from '../../../refs/orca/src/main/claude/structured/permissions/claude-attachment-folder-grant'
import { claudeTakesFlagSettings } from '../../../refs/orca/src/main/claude/structured/launch/claude-structured-options'
import { folderAtHand } from '../src/whose-tools'

export * from '../../../refs/orca/src/main/claude/structured/permissions/claude-attachment-folder-grant'

type Session = Parameters<typeof theirs>[0]
/** The folder that each program of Claude's was told of. */
const told = new WeakMap<Session, string | undefined>()

export const grantClaudeAttachmentFolders: typeof theirs = (session, input) => {
  const folder = folderAtHand(input.sessionId), { connection } = session
  if (folder !== told.get(session)) {
    told.set(session, folder)
    // As if none had been told of yet, so that Orca tells of those that came with the words once more.
    session.attachmentGrant = (session.attachmentGrant ?? Promise.resolve(null)).then(async () => {
      try {
        if ((await claudeTakesFlagSettings(session)) && !connection.closed) await connection.applyFlagSettings({ permissions: { additionalDirectories: folder === undefined ? [] : [folder] } }, { timeoutMs: input.timeoutMs })
      } catch (error) {
        told.delete(session)
        console.error('Claude was not told of the folder the work is in, and will ask', error)
      }
      return null
    })
  }
  if (folder === undefined) return theirs(session, input)
  const both: Session = {
    get attachmentGrant() { return session.attachmentGrant },
    set attachmentGrant(granted) { session.attachmentGrant = granted },
    get cliFlag() { return session.cliFlag },
    get flagSettingsControl() { return session.flagSettingsControl },
    set flagSettingsControl(control) { session.flagSettingsControl = control },
    connection: {
      get closed() { return connection.closed },
      applyFlagSettings: (settings, ...how) => connection.applyFlagSettings({ ...settings, permissions: { ...settings.permissions, additionalDirectories: [folder, ...(settings.permissions?.additionalDirectories ?? [])] } }, ...how)
    }
  }
  return theirs(both, input)
}
