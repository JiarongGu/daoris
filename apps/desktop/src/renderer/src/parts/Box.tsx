// The box to speak in, on the page where work begins and in every conversation: the words, what goes with them, and what whoever
// they are for runs on. All of that is changed here and holds for this conversation alone.
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ContextGauge, type ContextUsage } from "@daoris/ui/context";
import { ModelCatalogue, PromptChip, PromptComposer, RunSwitch, type ModelOption, type PermissionMode, type PromptComposerProps, type PromptDraft, type PromptQuote, type SendHow } from "@daoris/ui/prompt";
import { useLimitLines } from "@daoris/ui/operations";
import { modelName } from "@daoris/refs/orca-tools";
import { nameOf as accountName, unread, windowsOf } from "../core/accounts.ts";
import { setDraft } from "../core/desk.ts";
import { LARGEST, useFiles } from "../core/files.ts";
import { useKept } from "../core/kept.ts";
import { makerName } from "../core/people.ts";
import { fromKey, levelOf, mayOf, modelKey, modesOf, unsaidOf, useModels, type Runs } from "../core/running.ts";
import { bridge, readLevels, readModels, useStore, type Choice } from "../core/store.ts";
import { useSay } from "../core/words.ts";

const none: readonly PromptQuote[] = [];
export interface BoxProps extends Omit<PromptComposerProps, "draft" | "onDraftChange" | "attachments" | "onFiles" | "attach" | "quotes" | "quote" | "run" | "permission" | "sendKey" | "footEnd" | "onSubmit" | "ref"> {
  /** The words and files that were not sent yet are kept under this. */
  draftId: string;
  /** What the one the words are for runs on. Left out where they are for several in a conversation, or for nobody yet. */
  run?: Runs | undefined;
  /** What it runs on until its turn is over, where something else was chosen meanwhile. */
  still?: Runs | undefined;
  /** Whose agent is at work there until another maker's takes over. `filling` is of that one. Left out where none has begun. */
  now?: string | undefined;
  /** What was chosen for it here so far. */
  choice?: Choice | undefined;
  who?: string | undefined;
  filling?: ContextUsage | undefined;
  /** Puts what was said in short, where its maker can do that. */
  onCompact?: (() => Promise<void>) | undefined;
  onRun: (choice: Choice) => void;
  /** `draft` is the same words with whom and what was picked from a list in them. */
  onSend: (text: string, files: readonly string[], how: SendHow, draft: PromptDraft) => Promise<unknown>;
}

/** What was quoted goes ahead of the words, as an agent and a person both read it. */
const quoted = (quotes: readonly PromptQuote[]) => quotes.map(({ text, note }) => [text.trim().replace(/^/gm, "> "), note].filter(Boolean).join("\n\n"));

export function Box({ draftId, run, still, now: working, choice, who = "", filling, onCompact, onRun, onSend, ...composer }: BoxProps) {
  const [allQuotes, quote] = useKept("quotes"), quotes = allQuotes[draftId], [sendKey] = useKept("sendKey"), setQuotes = (next: readonly PromptQuote[]) => { const { [draftId]: _, ...rest } = allQuotes; quote(next.length ? { ...rest, [draftId]: next } : rest); };
  const now = working ?? run?.maker, all = useSay(), say = all.run, [drafts] = useKept("drafts"), known = useStore(state => state.makers), maker = known.find(({ agent }) => agent === run?.maker), [looking, look] = useState(false), root = useRef<HTMLDivElement>(null);
  /** Once the model is chosen the next thing is to write. */
  const words = useMemo((): RefObject<HTMLElement | null> => ({ get current() { return root.current?.querySelector<HTMLElement>("[contenteditable='true']") ?? null; } }), []);
  const files = useFiles(draftId, { tooLarge: say.tooLarge(LARGEST / 1024 / 1024), blind: maker && !maker.pictures ? say.blind : undefined }), { models, makers, efforts, paces, offered, usual } = useModels(run, all, still), wanted = looking ? offered.join() : run?.maker ?? "";
  useEffect(() => { for (const agent of wanted.split(",").filter(Boolean)) readModels(agent, looking); }, [wanted, looking]);

  const at = run && (run.model ?? usual(run.maker)), option = at === undefined ? undefined : models.find(({ id }) => id === modelKey(run!.maker, at)), effort = levelOf(run, choice, option, working), change = (next: Choice) => onRun({ ...choice, maker: run!.maker, ...next });
  const askLevels = (key: string) => { const { maker, model } = fromKey(key); readLevels(maker, model); }, unsaid = option && !option.efforts ? option.id : undefined;
  useEffect(() => { if (unsaid) askLevels(unsaid); }, [unsaid, models]);
  const standing = (model: ModelOption) => unsaidOf(run, working, fromKey(model.id).maker, model);
  const nameOf = ({ maker, model = usual(maker), pace }: Runs) => ({ model: modelKey(maker, model ?? ""), name: [models.find(({ id }) => id === modelKey(maker, model ?? ""))?.name ?? (model ? modelName(maker, model) : say.usual), pace !== undefined && pace !== paces[0]!.id && paces.find(({ id }) => id === pace)?.name].filter(Boolean).join(" · "), maker: makerName(known, maker) });
  const tier = (runs: Runs) => runs.pace === undefined ? {} : { tier: runs.pace };
  const isNever = !!maker && !maker.permissions.length;
  const nameOfMode = (id: string) => all.cast.permissions[id]?.[0] ?? id, modes = Object.keys(all.cast.permissions).filter(id => modesOf(maker).includes(id)).map((id): PermissionMode => ({ id, name: nameOfMode(id), description: isNever ? all.cast.never : all.cast.permissions[id]?.[1] ?? "", ...id === "full-access" && { tone: "warning" } }));
  // How full the model is and what is left of the account are asked about in one breath.
  const account = useStore(state => state.accounts.find(({ agent }) => agent === now)?.accounts.find(({ selected }) => selected)), lines = useLimitLines(useMemo(() => account ? windowsOf(account, all.accounts) : [], [account, all]));
  const asides = account && [{ id: "account", title: `${all.accounts.left} · ${accountName(account)}`, lines: lines.length ? lines : [{ id: "unread", label: unread(account, all.accounts) }] }];
  const foot = run && <>
    {filling && <ContextGauge usage={filling} asides={asides} {...onCompact && { onCompact }} />}
    <RunSwitch label={say.label(who)} {...nameOf(still ?? run)} next={still && nameOf(run)} open={looking} onOpen={() => look(true)}
      effort={option && (option.efforts ? option.efforts.length : option.reading || effort !== undefined) ? { efforts, model: option, value: effort, busy: option.reading, now: still?.effort, standing: standing(option), description: composer.activity === "running" ? say.next : undefined, onChange: effort => change({ effort }) } : undefined} />
    <ModelCatalogue open={looking} onOpenChange={look} title={say.title(who)} models={models} makers={makers} efforts={efforts} tiers={paces.filter(({ id }) => models.some(({ tiers }) => tiers?.includes(id)))} value={still ? { model: nameOf(still).model, effort: still.effort, ...tier(still) } : { model: option?.id ?? "", effort, ...tier(run) }} wanted={still && { model: option?.id ?? "", effort, ...tier(run) }} note={composer.activity === "running" ? say.next : undefined} returnFocus={words} onLook={askLevels} standing={standing}
      onChange={({ model, effort, tier: pace }) => { const { maker, model: name } = fromKey(model); onRun({ ...choice, maker, model: name, effort, ...pace !== undefined && { pace } }); }} />
  </>;
  return <PromptComposer {...composer} ref={root} draft={drafts[draftId] ?? []} onDraftChange={draft => setDraft(draftId, draft)}
    attachments={files.items} onFiles={files.add} attach={{ onRemove: files.remove, onRetry: files.retry, onOpen: id => { const path = files.pathOf(id); if (path) void bridge.open(path); } }}
    // Whoever's agent it is, and not only this one's.
    permission={maker ? { modes, value: mayOf(maker, run?.permissions), onChange: permissions => onRun({ ...choice, permissions }) } : undefined} footEnd={foot}
    start={<>{composer.start}{run?.canPlan && <PromptChip icon="list" folds tone={run.plans ? "accent" : "neutral"} aria-pressed={!!run.plans} hint={say.plansNote} onClick={() => onRun({ ...choice, plans: !run.plans })}>{run.plans ? say.plans : say.plan}</PromptChip>}</>}
    sendKey={sendKey} quotes={quotes ?? none} quote={{ onRemove: id => setQuotes(quotes!.filter(one => one.id !== id)), onNote: (id, note) => setQuotes(quotes!.map(one => one.id === id ? { ...one, note } : one)) }}
    onSubmit={async ({ text, how, draft }) => { await onSend([...quoted(quotes ?? none), text].filter(Boolean).join("\n\n"), files.paths, how, draft); setDraft(draftId, []); setQuotes(none); files.clear(); }} />;
}
