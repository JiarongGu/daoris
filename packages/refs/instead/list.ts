// Every file of Orca's that one of ours takes the place of while the host is bundled, and why. This is the whole list: to put
// another in, write the file beside this one and add its line here. A file of ours begins with `export *` from the one it stands
// in for, so that all it does not name stays Orca's.
//
// The build fails where a line stands in for nothing any more, where somebody of Orca's still has its own, and where Orca no longer has a name that
// ours takes over: Orca has moved it then, and this line, or that name, is what has to follow. `npm run typecheck` fails where ours takes or gives
// something else than Orca's does.

export type Instead = {
  /** The file of Orca's, from `refs/orca`, or a module of Node's own as `node:…`. */
  theirs: string
  /** Ours, in this folder. */
  ours: string
  /** Why nothing less would do. */
  why: string
  /** Only where the file that asks for it matches. Left out, everywhere but in ours. */
  only?: RegExp
  /** Names of ours that Orca never had. */
  adds?: readonly string[]
  /** The one of these that finds out whether what it looks for in Orca's words is still there, and throws where it is not. Run at every build. */
  tries?: string
}

/** Files of Orca's whose words come up on the person's phone, and say there to go on in Orca. The person has never heard of it: all that is changed in them is that
 *  name. The build fails where one of them does not have it any more. */
export const NAMED: readonly string[] = [
  'src/main/telegram/telegram-prompt-format.ts',
  'src/main/lark/lark-card-word-table.json',
  'src/main/lark/lark-prompt-delivery.ts',
  'src/main/connector-cloud/connector-reply-outcome-sentence.ts',
  'src/shared/connectors/connector-failure-copy.ts'
]

/** The same while Orca's browser is bundled for the window, which has nothing else of Orca's backend. */
export const INSTEAD_IN_PAGES: readonly Instead[] = [
  {
    theirs: 'src/main/browser/backends/offscreen-page-window-lifecycle.ts',
    ours: 'page-in-view.ts',
    why: 'without a window of its own Orca draws a page where nobody sees it, and here the person looks on and takes it over',
    adds: ['setPageViews', 'pageViews']
  },
  {
    theirs: 'src/main/browser/guest-lifecycle/prompts/browser-page-prompts.ts',
    ours: 'page-questions.ts',
    why: 'the pages and their popups have a window to ask, even though the offscreen backend has none'
  },
  {
    theirs: 'src/main/browser/guest-lifecycle/manager/downloads/browser-page-downloads.ts',
    ours: 'page-downloads.ts',
    why: 'only a window receives progress for downloads, and an agent is told the name of one and not where it goes'
  },
  {
    theirs: 'src/main/browser/guest-lifecycle/page-activity/browser-agent-activity.ts',
    ours: 'page-activity.ts',
    why: 'the session behind a resolved page command is otherwise published only in an Orca pane'
  },
  {
    theirs: 'src/main/browser/agent-browser/helper-process/agent-browser-binary.ts',
    ours: 'page-program.ts',
    why: 'Orca looks for the program it works a page with in its own application'
  },
  {
    theirs: 'src/main/browser/identity/browser-process-user-agent.ts',
    ours: 'page-user-agent.ts',
    why: 'Orca says what sites are told it is only before Electron is ready, and here its browser is loaded once somebody wants a page'
  }
]

export const INSTEAD: readonly Instead[] = [
  // Where the kernel is asked: who does something, and when.
  {
    theirs: 'src/shared/bots/groups/bot-group-post-reach.ts',
    ours: 'who-answers.ts',
    why: 'the kernel says who answers in a room, and Orca has no way in for that'
  },
  {
    theirs: 'src/shared/bots/groups/bot-group-mentions.ts',
    ours: 'who-is-handed-it.ts',
    why: 'the kernel says to whom a member of a room hands on, and Orca goes by the names in its words alone',
    only: /\/bot-group-mention-handoffs\.ts$/
  },
  {
    theirs: 'src/main/runtime/rpc/methods/orchestration/messaging/bot-chat-address.ts',
    ours: 'who-gets-the-mail.ts',
    why: 'the kernel says to which companion a question or a handoff goes, before Orca looks for their conversation',
    only: /\/messaging\/send-methods\.ts$/
  },
  {
    theirs: 'src/main/runtime/rpc/methods/orchestration/worker/worker-start-method.ts',
    ours: 'who-does-the-work.ts',
    why: 'the kernel says whose agent a helper is',
    adds: ['setHelpers']
  },
  {
    theirs: 'src/main/runtime/orchestration/db/worker-dispatch/worker-dispatch-outcome.ts',
    ours: 'helper-begins.ts',
    why: 'whoever listens is to hear of a helper once it is at work, and one that is slow to start is so only after Orca has answered',
    only: /\/orchestration-db\.ts$/,
    adds: ['onceItBegins']
  },
  {
    theirs: 'src/main/runtime/orchestration/turn-delivery/send-agent-turn.ts',
    ours: 'when-a-turn-begins.ts',
    why: 'the kernel says when a turn begins, and this is the one way in which any but the person begins one'
  },
  {
    theirs: 'src/main/runtime/orchestration/db/messages/message-insert.ts',
    ours: 'message-insert.ts',
    why: 'every word from one agent to another is written down there, and whoever listens is to hear it',
    only: /\/orchestration-db\.ts$/
  },
  // A companion's words and memory.
  {
    theirs: 'src/main/bots/turns/bot-preamble.ts',
    ours: 'bot-preamble.ts',
    why: 'a bot is told that it is a bot in Orca that hands on code, with GitHub and Linear on most lines, and to offer connecting them, which leads nowhere here. A companion does anything',
    adds: ['mustFit'],
    tries: 'mustFit'
  },
  {
    theirs: 'src/main/runtime/orchestration/mailbox/structured-mail/structured-mail-source.ts',
    ours: 'item-mail.ts',
    why: 'a companion that is woken with what the person chose is told to answer on the item, which the person sees only once they open it',
    adds: ['mustFit'],
    tries: 'mustFit'
  },
  {
    theirs: 'src/cli/skills/bundled-skill-guides.ts',
    ours: 'item-guide.ts',
    why: 'the guide to items says that as well, and the CLI must not direct a companion to a closed plugin',
    adds: ['mustFit'],
    tries: 'mustFit'
  },
  {
    theirs: 'src/shared/bots/create/bot-proposal.ts',
    ours: 'bot-proposal.ts',
    why: 'saying what a new one is for forbade it to change anything, with pull requests for an example',
    adds: ['mustFit', 'isProposalSoul'],
    tries: 'mustFit'
  },
  {
    theirs: 'src/main/bots/soul-memory/bot-memory-record.ts',
    ours: 'memory-record.ts',
    why: 'what is remembered is lyntai\'s to keep, and MEMORY.md is only the page of it that a companion has with her',
    only: /\/bots\/core\/bot-controller\.ts$/,
    adds: ['setMemoryHears']
  },
  {
    theirs: 'src/main/bots/soul-memory/bot-memory-tidy-up-format.ts',
    ours: 'tidy-up.ts',
    why: 'a night has the bot write its page anew, for that is all it remembers. Here all of it is kept as it comes up, and a night is lyntai\'s dream over it',
    adds: ['setNight']
  },
  {
    theirs: 'src/shared/bots/turns/bot-memory-source.ts',
    ours: 'memory-source.ts',
    why: 'what the person says on their phone is marked on the page as somebody else\'s, with their own name'
  },
  {
    theirs: 'src/main/bots/soul-memory/bot-turn-end-memory.ts',
    ours: 'whose-word.ts',
    why: 'where somebody else speaks to a companion at the same time, what the person said is marked on the page as that one\'s'
  },
  {
    theirs: 'src/main/telegram/telegram-router.ts',
    ours: 'telegram-router.ts',
    why: 'two whom the person let in can have one name in Telegram, and all that either of them says is marked with that alone'
  },
  {
    theirs: 'src/main/bots/soul-memory/bot-memory-tidy-up-reply.ts',
    ours: 'tidy-up-reply.ts',
    why: 'a night is asked once, and of the bot itself. The person says who goes over it, and what was made of it is held against its sources in a question of its own',
    adds: ['askOn', 'NOTHING_TO_ASK']
  },
  {
    theirs: 'src/main/bots/soul-memory/bot-memory-tidy-up.ts',
    ours: 'tidy-up-day.ts',
    why: 'after a day on which all was said on a phone there would be no night',
    only: /\/bot-memory-tidy-up-runtime\.ts$/
  },
  {
    theirs: 'src/main/bots/soul-memory/bot-memory-tidy-up-home-reads.ts',
    ours: 'tidy-up-reads.ts',
    why: 'a night\'s question is made without a word of whose night it is',
    adds: ['WHOSE']
  },
  {
    theirs: 'src/main/claude/structured/permissions/claude-attachment-folder-grant.ts',
    ours: 'folder-at-hand.ts',
    why: 'a companion works from their own home, and nobody tells Claude of the folder the person chose for the work: it would ask before it looks at each file there'
  },
  {
    theirs: 'src/main/external-conversations/external-conversation-chat-prompts.ts',
    ours: 'who-answered.ts',
    why: 'somebody else whom the person let in can give leave and answer a question on their phone, and nothing is written down of who it was',
    only: /\/external-conversation-answer\.ts$/
  },
  // What sleeps until a plugin wants it.
  {
    theirs: 'src/main/telegram/telegram-switch.ts',
    ours: 'telegram-switch.ts',
    why: 'Orca has Telegram on for everybody, and here it is a plugin that the person opens: closed, nothing of it runs'
  },
  {
    theirs: 'src/main/lark/lark-switch.ts',
    ours: 'lark-switch.ts',
    why: 'the same for Feishu and Lark'
  },
  {
    theirs: 'node:fs',
    ours: 'picture-folder.ts',
    only: /\/cli-screenshot-temp-file\.ts$/,
    why: 'a late CLI reply must not recreate a retired screenshot directory'
  },
  {
    theirs: 'src/main/computer/sidecar-transport/computer-sidecar-launch.ts',
    ours: 'computer-start.ts',
    only: /\/computer-sidecar-process\.ts$/,
    why: 'Orca can finish starting a sidecar after shutdown has already invalidated its queue'
  },
  {
    theirs: 'src/main/computer/sidecar-transport/computer-sidecar-process.ts',
    ours: 'computer-hands.ts',
    why: 'the same for working other programs on this computer, and the person is to see which one somebody is at',
    only: /\/sidecar-client\.ts$/
  },
  {
    theirs: 'src/cli/orchestration/identity/orchestration-compatibility-envelope.ts',
    ours: 'who-asks.ts',
    why: 'nothing says which conversation somebody works another program out of, and the person is to see it there'
  },
  {
    theirs: 'src/main/orcad/browser-providers/orcad-browser-startup.ts',
    ours: 'browser-elsewhere.ts',
    why: 'the same for the pages of the web, which are in the window here. Orca would start an Orca that is installed on this computer to have them'
  },
  // What Orca does with the person's own folders, and what it starts.
  {
    theirs: 'node:os',
    ours: 'codex-home.ts',
    why: 'Orca keeps what all accounts of Codex share in `.codex` in the home folder, counts what Claude took from `.claude` there, and keeps the key its secrets are sealed with in `.orca`, all fixed in its code: it would write into the person\'s own folders, and count what they do outside Daoris',
    only: /^src\/main\/((codex|codex-accounts|claude-usage|rate-limits\/providers\/codex)\/|credentials\/orca-user-directory\.ts$)/
  },
  {
    theirs: 'src/main/git/source-control/mutations/staged-commit-context.ts',
    ours: 'commit-context.ts',
    why: 'an agent is only ever given what is staged to put into words, and staging everything for that undoes what the person picked out by hand'
  },
  {
    theirs: 'src/main/codex-accounts/login/codex-login-session.ts',
    ours: 'codex-login.ts',
    why: 'on Windows it signs in to Codex in a console window, where alone the page and the code are to be seen, and holds on to Codex\'s accounts until the person is back from that page',
    adds: ['CODEX_SIGN_IN_MS', 'signInToCodex', 'handOver', 'undoHandOver']
  },
  {
    theirs: 'src/main/runtime/agent-session/installation/structured-agent-session-runtime.ts',
    ours: 'chat-host.ts',
    why: 'the environment of an agent, what goes ahead of the words to it and how a conversation is named are Orca\'s runtime\'s to say, which has no way in for them',
    only: /\/runtime-structured-agent-session-bootstrap\.ts$/,
    adds: ['setHostNeeds']
  },
  {
    theirs: 'src/main/bots/workspaces/bot-project-session-context.ts',
    ours: 'tools-by-project.ts',
    why: 'a bot has the tools there are for everybody by its own home, also where the conversation is about a project that the person has turned them off for'
  },
  {
    theirs: 'src/main/mcp-servers/mcp-server-connection.ts',
    ours: 'tool-connection.ts',
    why: 'whether an agent may connect to such a tool is told by the bot alone, and not by the conversation it is in'
  },
  {
    theirs: 'src/shared/app-lifecycle/app-environment.ts',
    ours: 'command-name.ts',
    why: 'an application that is not packaged has its agents told to run `orca-dev`, and being packaged would have Orca fetch rules and updates of its own',
    only: /\/orchestration-cli-command\.ts$/
  },
  {
    theirs: 'src/main/orcad/daemon/orcad-daemon-supervision.ts',
    ours: 'no-daemon.ts',
    why: 'Orca starts a program that keeps its terminals after it was closed, and nothing of Daoris\'s is to go on then'
  }
]
