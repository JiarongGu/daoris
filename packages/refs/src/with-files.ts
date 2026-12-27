/** The person reads that line before they let a command run, and Claude writes it in English for whoever reads commands. */
export const IN_THEIR_WORDS =
  "The description you give with a command is what the person reads before they let it run, and most of them cannot read the command. Write it in the language they speak with you: one short plain sentence of what it does for them, such as what is looked at or changed, without the names of programs. Leave out nothing that changes or deletes something."
/** How anybody here treats the person's files. Where there is no git nothing brings back what was written over, so that is left to the person. */
export const WITH_FILES =
  "Where a folder is not a git repository, nothing brings back a file that was written over: put a changed picture or document beside the one it came from, under a name of its own, and leave the original as it is. Write over it, move it or delete it only once they have said so. Say at the end which files you made and where they are."
