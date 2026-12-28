// What the page and the main process say to each other. All the page can reach of the machine is here, by name.
import type { Actions, Notices } from "../../host/src/actions.ts";

export type { Actions, Notices };
export type Params<Name extends keyof Actions> = Parameters<Actions[Name]> extends [infer Given, ...unknown[]] ? [params: Given] : [];
export type Result<Name extends keyof Actions> = Awaited<ReturnType<Actions[Name]>>;

/** `gone` says why in the host's own last words, and whether all was `kept`: it closed in order then, or was only held up as it left. */
export type HostState = { phase: "starting" | "ready" } | { phase: "gone"; why: string; kept: boolean };

export interface Standing {
  /** Somebody is at work, and the computer is not to go to sleep over it. */
  awake: boolean;
  /** On the window's button in the taskbar: a small picture, and what it says. */
  badge?: { picture: string; words: string } | undefined;
  /** Closed, the window stays beside the clock and all goes on. These are what is written there. */
  stays?: { name: string; open: string; leave: string } | undefined;
}

/** A page of the web that somebody at work has open, or the person. */
export interface Page {
  id: string;
  /** Whose it is, by the workspace it was opened from. */
  workspace: string | undefined;
  url: string; title: string; isLoading: boolean; canGoBack: boolean; canGoForward: boolean;
  /** An agent is at it, or was until a moment ago. */
  isAgentAt: boolean;
  session?: string | undefined;
  security?: "secure" | "insecure" | "local" | undefined;
  /** Why it could not be had. */
  failed?: string;
  questions?: readonly Question[];
  downloads?: readonly Download[];
  /** Small windows that it has opened. */
  popups: readonly { id: string; url: string }[];
}
export type Question = { browserPageId: string; requestId: string } & (
  | { kind: "javascript-dialog"; details: { type: "alert" | "confirm" | "prompt"; origin: string | null; message: string; defaultPromptText: string } }
  | { kind: "site-permission"; details: { origin: string; permissions: string[] } }
  | { kind: "http-auth"; details: { origin: string; retry: boolean } }
  | { kind: "external-app"; details: { origin: string | null; appName: string | null; scheme: string; rememberSite: string | null } }
  | { kind: "cookie-import"; details: { sourceLabel: string; sites: string[]; moreSiteCount?: number } }
);
/** `savePath` is where it goes, and `error` why nothing came of it, in Orca's words. */
export type Download = { browserPageId: string; downloadId: string; filename: string; receivedBytes?: number; totalBytes: number | null; status: "downloading" | "completed" | "canceled" | "failed"; savePath: string | null; error?: string | null };
export type PageDoes = { is: "back" | "forward" | "reload" | "stop" | "close" } | { is: "go"; to: string } | { is: "answer"; requestId: string; answer: unknown } | { is: "popup" | "cancelDownload" | "dismissDownload"; id: string };
/** Where in the page of the window, as that counts. */
export interface Place { x: number; y: number; width: number; height: number }

export type Edit = "undo" | "redo" | "cut" | "copy" | "paste" | "selectAll";

/** A command line, and VS Code. */
export type Program = "terminal" | "code";

/** What is only looked at, and may be opened in its own program. Agents write files too, and whatever is not known to be one of these
 *  could be run by the system: that is only pointed out in its folder. */
export const canOpen = (path: string) => /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|txt|md|markdown|csv|tsv|png|jpe?g|gif|webp|bmp|tiff?|heic)$/i.test(path);

export interface Bridge {
  platform: NodeJS.Platform;
  host: {
    /** Waits for a host that is only starting. */
    call<Name extends keyof Actions>(name: Name, ...params: Params<Name>): Promise<Result<Name>>;
    onNotice(hear: <Name extends keyof Notices>(name: Name, params: Notices[Name]) => void): () => void;
    state(): Promise<HostState>;
    onState(hear: (state: HostState) => void): () => void;
    restart(): Promise<void>;
  };
  window: {
    /** The caption buttons are the system's, drawn over the page in its colours. */
    paint(colours: { ground: string; ink: string }): void;
    /** To the front, from wherever it is. */
    show(): void;
    /** What the system does about it all while the person looks elsewhere. */
    stands(how: Standing): void;
    /** All of the page a step larger or smaller, or as it is by itself. The keys for it do the same without the page. */
    zoom(by: 1 | -1 | 0): void;
    /** As the keys for it do, where the person is writing. */
    edit(what: Edit): void;
  };
  /** The pages of the web there are. They are drawn over the window's own page, by the main process. */
  pages: {
    list(): Promise<readonly Page[]>;
    onChanged(hear: (pages: readonly Page[]) => void): () => void;
    /** Opens one, and says which it is. */
    open(workspace: string, to: string): Promise<string>;
    act(page: string, does: PageDoes): void;
    /** The one that is to be seen, and where. Without one none is. */
    show(page?: string, at?: Place): void;
    /** As it looks now, to stand there while something else lies over it. */
    picture(page: string): Promise<string | undefined>;
  };
  /** Undefined where nobody chose one. */
  chooseFolder(): Promise<string | undefined>;
  /** Where a file is that the person gave the page. Empty for one that is nowhere, such as a picture that was copied. */
  pathOf(file: File): string;
  /** A folder, or a file that `canOpen`. Any other file is pointed out in its folder. */
  open(path: string): Promise<void>;
  reveal(path: string): void;
  /** Which programs there are to go on with in a folder, and opening one of them there. */
  programs(): Promise<readonly Program[]>;
  openWith(program: Program, folder: string): Promise<void>;
  /** A command line in which a maker's program is installed, signed in to or brought up to date. What is run there the host says, and not the page. */
  runFor(agent: string, what: "install" | "signIn" | "update"): Promise<void>;
}
