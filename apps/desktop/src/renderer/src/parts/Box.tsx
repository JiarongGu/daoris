// The box to speak in, on the page where work begins and in every conversation: the words, what goes with them, and what whoever
// they are for runs on. All of that is changed here and holds for this conversation alone.
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ContextGauge, type ContextUsage } from "@daoris/ui/context";
import { Text } from "@daoris/ui/foundation";
import { ModelCatalogue, PromptComposer, RunSwitch, type ModelOption, type PermissionMode, type PromptComposerProps, type SendHow } from "@daoris/ui/prompt";
import { useLimitLines } from "@daoris/ui/operations";
import { modelName } from "@daoris/refs/orca-tools";
import { nameOf as accountName, unread, windowsOf } from "../core/accounts.ts";
import { setDraft } from "../core/desk.ts";
import { LARGEST, useFiles } from "../core/files.ts";
import { useKept } from "../core/kept.ts";
import { makerName } from "../core/people.ts";
import { fromKey, levelOf, mayOf, modelKey, modesOf, useModels, type Runs } from "../core/running.ts";
import { bridge, readLevels, readModels, useStore, type Choice } from "../core/store.ts";
import { useSay } from "../core/words.ts";

export interface BoxProps extends Omit<PromptComposerProps, "draft" | "onDraftChange" | "attachments" | "onFiles" | "attach" | "run" | "permission" | "footEnd" | "onSubmit" | "ref"> {
  /** The words and files that were not sent yet are kept under this. */
  draftId: string;
  /** What the one the words are for runs on. Left out where they are for several in a conversation, or for nobody yet. */
  run?: Runs | undefined;
  /** What each of several runs on that begin together. `run` is the first one's and says whose it is, and what is let them do goes for all. */
  team?: readonly Runs[] | undefined;
  /** What it runs on until its turn is over, where something else was chosen meanwhile. */
  still?: Runs | undefined;
  /** Whose agent is at work there until another maker's takes over. `filling` is of that one. Left out where none has begun. */
  now?: string | undefined;
  /** What was chosen for it here so far. */
  choice?: Choice | undefined;
  who?: string | undefined;
  filling?: ContextUsage | undefined;
  onRun: (choice: Choice) => void;
  onSend: (text: string, files: readonly string[], how: SendHow) => Promise<unknown>;
}

export function Box({ draftId, run, team, still, now: working, choice, who = "", filling, onRun, onSend, ...composer }: BoxProps) {
  const now = working ?? run?.maker, all = useSay(), say = all.run, [drafts] = useKept("drafts"), known = useStore(state => state.makers), maker = known.find(({ agent }) => agent === run?.maker), [looking, look] = useState(false), root = useRef<HTMLDivElement>(null);
  /** Once the model is chosen the next thing is to write. */
  const words = useMemo((): RefObject<HTMLElement | null> => ({ get current() { return root.current?.querySelector<HTMLElement>("[contenteditable='true']") ?? null; } }), []);
  const files = useFiles(draftId, { tooLarge: say.tooLarge(LARGEST / 1024 / 1024), blind: maker && !maker.pictures ? say.blind : undefined }), { models, makers, efforts, offered, usual } = useModels(run, all), wanted = looking ? offered.join() : run?.maker ?? "";
  useEffect(() => { for (const agent of wanted.split(",").filter(Boolean)) readModels(agent, looking); }, [wanted, looking]);

  const at = run && (run.model ?? usual(run.maker)), option = at === undefined ? undefined : models.find(({ id }) => id === modelKey(run!.maker, at)), effort = levelOf(run, choice, option), change = (next: Choice) => onRun({ ...choice, maker: run!.maker, ...next });
  const askLevels = (key: string) => { const { maker, model } = fromKey(key); readLevels(maker, model); }, unsaid = option && !option.efforts ? option.id : undefined;
  useEffect(() => { if (unsaid) askLevels(unsaid); }, [unsaid, models]);
  // An agent goes on thinking as hard as before where nothing is said. So to have it think as hard as a model does by itself that level is named,
  // and where nobody knows which that is there is no going back once the agent is at work: the level it is at stands in for it. As with Orca.
  const levelFor = (key: string, effort: string | undefined) => { const { maker } = fromKey(key); return effort ?? ((maker === run?.maker ? run.effort !== undefined : maker === working) ? models.find(({ id }) => id === key)?.defaultEffort : undefined); };
  const standing = ({ id, defaultEffort }: ModelOption) => defaultEffort !== undefined || fromKey(id).maker !== working ? undefined : run?.standing ?? (run?.maker === working ? effort : undefined);
  const nameOf = ({ maker, model = usual(maker) }: Runs) => ({ model: modelKey(maker, model ?? ""), name: models.find(({ id }) => id === modelKey(maker, model ?? ""))?.name ?? (model ? modelName(maker, model) : say.usual), maker: makerName(known, maker) });
  const each = (team ?? (run ? [run] : [])).map(one => ({ ...one, maker: known.find(({ agent }) => agent === one.maker) })), isNever = !!maker && !maker.permissions.length && !team, may = new Set(each.map(one => mayOf(one.maker, one.permissions)));
  const nameOfMode = (id: string) => all.cast.permissions[id]?.[0] ?? id, modes = Object.keys(all.cast.permissions).filter(id => each.some(one => modesOf(one.maker).includes(id))).map((id): PermissionMode => ({ id, name: nameOfMode(id), description: isNever ? all.cast.never : all.cast.permissions[id]?.[1] ?? "", ...id === "full-access" && { tone: "warning" } }));
  // How full the model is and what is left of the account are asked about in one breath.
  const account = useStore(state => state.accounts.find(({ agent }) => agent === now)?.accounts.find(({ selected }) => selected)), lines = useLimitLines(useMemo(() => account ? windowsOf(account, all.accounts) : [], [account, all]));
  const asides = account && [{ id: "account", title: `${all.accounts.left} · ${accountName(account)}`, lines: lines.length ? lines : [{ id: "unread", label: unread(account, all.accounts) }] }];
  const foot = run && <>
    {filling && <ContextGauge usage={filling} asides={asides} />}
    <RunSwitch start={team && <Text className="run-who" size="sm" tone="subtle">{who}</Text>} label={say.label(who)} {...nameOf(still ?? run)} next={still && nameOf(run)} open={looking} onOpen={() => look(true)}
      effort={option && (option.efforts ? option.efforts.length : option.reading || effort !== undefined) ? { efforts, model: option, value: effort, busy: option.reading, now: still?.effort, resettable: standing(option) === undefined, description: composer.activity === "running" ? say.next : undefined, onChange: effort => change({ effort: levelFor(option.id, effort) }) } : undefined} />
    <ModelCatalogue open={looking} onOpenChange={look} title={say.title(who)} models={models} makers={makers} efforts={efforts} value={{ model: option?.id ?? "", effort }} note={composer.activity === "running" ? say.next : undefined} returnFocus={words} onLook={askLevels} standing={standing}
      onChange={({ model, effort }) => { const { maker, model: name } = fromKey(model); onRun({ ...choice, maker, model: name, effort: levelFor(model, effort) }); }} />
  </>;
  return <PromptComposer {...composer} ref={root} draft={drafts[draftId] ?? []} onDraftChange={draft => setDraft(draftId, draft)}
    attachments={files.items} onFiles={files.add} attach={{ onRemove: files.remove, onRetry: files.retry, onOpen: id => { const path = files.pathOf(id); if (path) void bridge.open(path); } }}
    // Whoever's agent it is, and not only this one's. Where it comes to something else with each of several, all of that is named.
    permission={maker ? { modes, value: may.size > 1 ? [...may].map(nameOfMode).join(" · ") : [...may][0]!, onChange: permissions => onRun({ ...choice, permissions }) } : undefined} footEnd={foot}
    onSubmit={async ({ text, how }) => { await onSend(text, files.paths, how); setDraft(draftId, []); files.clear(); }} />;
}
