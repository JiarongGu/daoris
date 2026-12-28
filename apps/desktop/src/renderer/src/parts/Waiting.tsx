// What waits for the person, as a card they can answer where it stands: over the box of its conversation, or in the inbox.
import { Fragment, useMemo, useState, type ReactNode } from "react";
import type { Approval, Choice, Item, Question } from "@daoris/refs/orca";
import { MessageDiff, type PermissionData } from "@daoris/ui/conversation";
import { Facts, Stack, Text } from "@daoris/ui/foundation";
import { PermissionRequest, QuestionRequest, RequestCard, RequestChoices, useChoiceKeys, type QuestionAnswer } from "@daoris/ui/prompt";
import { cutAt, givenTo, isReadable, leaveIn, leaveOf } from "../core/calls.ts";
import { keep, kept, useKept } from "../core/kept.ts";
import { usePeople } from "../core/people.ts";
import { askedAbout, type Asked } from "../core/questions.ts";
import { act, call, orca, readCuts, readHalves, readItems, useStore, type Cut, type Half, type Waiting } from "../core/store.ts";
import type { Question as PageAsks } from "../../../bridge.ts";
import { aroundAsked, botItemAnswersText } from "@daoris/refs/orca-tools";
import { useSay, type Say } from "../core/words.ts";
import { Changing, useWouldChange, whyNot } from "./GoBack.tsx";
import { askedBy, useToPages } from "./Pages.tsx";

/** What is longer is told by its beginning on the card, and whole below it. */
const brief = 240;
const nameOf = (name: string, say: Say) => say.waiting.given[name] ?? (name || say.waiting.all);

function Whole({ asked: { calls, certain }, folder }: { asked: Asked; folder: string }) {
  const say = useSay();
  return <Stack gap={3}>
    {!certain && <Text tone="warning">{say.waiting.unsure}</Text>}
    {calls.map(({ name, input }, at) => {
      const { changes, rest } = givenTo(name, input, folder);
      if (!certain && !changes.length) return <Text key={at} as="pre" size="sm" mono>{`${name}\n${typeof input === "string" ? input : JSON.stringify(input, null, 2)}`}</Text>;
      return <Fragment key={at}>{changes.map((change, n) => <MessageDiff key={`${n}/${change.path}`} diff={change} />)}{rest.filter(({ value }) => !certain || value.length > brief).map(({ name, value }) => <Text key={name} as="pre" size="sm" mono>{`${nameOf(name, say)}\n${value}`}</Text>)}</Fragment>;
    })}
  </Stack>;
}

/** Why it has to ask, in the person's language as far as that is known. What they may not be able to read is `raw`, and stands with what is folded away. */
function whyOf(text: string | undefined, say: Say): { told?: string | undefined; raw?: string | undefined } {
  const known = text && say.leave.reasons.find(([says]) => says.test(text))?.[1];
  return !text || known ? { told: known } : isReadable(text) ? { told: text } : { raw: text };
}

/** An answer that was begun is kept as a draft is, until nothing waits for it. */
function useReply(id: string) {
  const [replies] = useKept("replies"), reply = (of: string) => replies[`${id}/${of}`];
  return { reply, write: (of: string, next: QuestionAnswer | undefined) => { const { [`${id}/${of}`]: _, ...rest } = kept("replies"); keep("replies", next ? { ...rest, [`${id}/${of}`]: next } : rest); } };
}
const none: readonly Item[] = [];

interface CardProps { wait: Waiting; more?: number; about?: ReactNode; overComposer?: boolean; drafted?: boolean }
export const WaitingCard = (props: CardProps) => props.wait.cut ? <CutOff {...props} cut={props.wait.cut} /> : props.wait.half ? <HalfBack {...props} half={props.wait.half} /> : props.wait.asked ? <OnPage {...props} asked={props.wait.asked} /> : props.wait.item.body.kind === "question" ? <Asks {...props} body={props.wait.item.body} /> : <Leave {...props} item={props.wait.item as Item & { body: Approval }} />;

/** A turn that ended as Daoris was closed. What it asked then is gone with it: told to go on, it asks again. */
function CutOff({ wait: { id, seat }, cut, more, about }: CardProps & { cut: Cut }) {
  const say = useSay().cut, from = usePeople().seat(seat), { sessionId, latestPrompt, reason } = cut, said = latestPrompt.trim().split("\n")[0]!.slice(0, 120), title = say.titles[cutAt(cut)], [busy, begin] = useState(false);
  const answer = async (choice: string) => { begin(true); try { await orca(choice === "on" ? "agentSession.restartContinue" : "agentSession.restartResumableDismiss", { sessionIds: [sessionId] }); await readCuts(); } finally { begin(false); } };
  return <RequestCard from={from} title={title} waiting={more} about={about} onKeyDown={useChoiceKeys(id)}>
    {(said || reason) && <p>{[said && say.said(said), reason && say.failed(reason)].filter(Boolean).join(" ")}</p>}
    <RequestChoices label={title} choices={[{ id: "on", label: say.on }, { id: "drop", label: say.drop }]} disabled={busy} onSelect={choice => void answer(choice)} />
  </RequestCard>;
}

/** It went back, and its files did not. They still can, once the person has seen what that would change. */
function HalfBack({ wait: { id, seat }, half: { sessionId, itemId, partly }, more, about }: CardProps & { half: Half }) {
  const all = useSay(), say = all.back, from = usePeople().seat(seat), { isKnown, isLater, files, seen, again } = useWouldChange(sessionId, itemId), [busy, begin] = useState(false), isUnread = isKnown && !files, title = say.half.title;
  const answer = async (choice: string) => {
    // How they were may be there again in a moment. Only the person lets go of it.
    if (choice === "again") return again();
    begin(true);
    try { await call("talk.finishRewind", { sessionId, ...choice === "on" ? { seen } : { stay: true } }); await readHalves(); } catch (why) { again(); throw whyNot(why as Error, all); } finally { begin(false); }
  };
  return <RequestCard from={from} title={title} waiting={more} about={about} onKeyDown={useChoiceKeys(id)}>
    {partly && <p>{say.half.partly(partly.folder, partly.backupDir)}</p>}
    <Text as="p" size="sm" tone="subtle">{!isKnown ? say.looking : isLater ? say.half.later : isUnread ? say.half.unread : files!.length ? say.filesNote : say.same}</Text>
    {!!files?.length && <Changing files={files} />}
    <RequestChoices label={title} choices={[isUnread ? { id: "again", label: say.again } : { id: "on", label: say.half.on, disabled: !isKnown }, { id: "drop", label: say.half.drop }]} disabled={busy} onSelect={choice => void answer(choice)} />
  </RequestCard>;
}

/** A page of the web waits for the person, and is answered on it: what is written there goes to that site and to nobody here. */
function OnPage({ wait: { id, seat, room }, asked, more, about }: CardProps & { asked: PageAsks }) {
  const say = useSay(), from = usePeople().seat(seat), toPages = useToPages(), title = say.pages.wants[asked.kind] ?? say.pages.waits;
  return <RequestCard from={from} title={title} waiting={more} about={about} onKeyDown={useChoiceKeys(id)}>
    <p>{askedBy(asked, say)}</p>
    <RequestChoices label={title} choices={[{ id: "there", label: say.pages.there }]} onSelect={() => toPages(room.id)} />
  </RequestCard>;
}

const answer = ({ item, seat }: Waiting, kind: "Approval" | "Question", fields: object) => act(`respondTo${kind}`, seat.session, { itemId: item.itemId, expectedRevision: item.revision, ...fields });

/** On something a companion has under way it goes there, and Orca has them go on with it. */
async function answerItem({ of }: Waiting, given: Readonly<Record<string, QuestionAnswer>>) {
  const { uid, owner: { botId }, question } = of!, { decisions = [], eventId: questionId } = question!, said = (at: number) => { const { options = [], text } = given[at] ?? {}; return [...options, ...text?.trim() ? [text.trim()] : []].join(", ") || null; };
  await orca("bots.items.owner.comment", { botId, item: uid, questionId, requestId: crypto.randomUUID(), text: decisions.length ? botItemAnswersText({ body: "", decisions }, decisions.map((_, at) => said(at))) : said(0) ?? "" });
  await readItems();
}
/** What is said around the decisions, which stand on the card themselves. */
const aroundIn = ({ title, question }: NonNullable<Waiting["of"]>) => [title, aroundAsked(question!)].filter(Boolean).join("\n\n");

function Asks({ wait, overComposer, body: { question, questions, options, freeTextQuestionId } }: CardProps & { body: Question }) {
  const from = usePeople().seat(wait.seat), { reply, write } = useReply(wait.id), asked: readonly Choice[] = questions ?? [{ id: "q1", question, options, ...freeTextQuestionId && { freeTextQuestionId } }], { of } = wait, repliesOf = (at: number) => of?.question?.decisions?.[at];
  return <QuestionRequest overComposer={overComposer} questions={asked.map((one, at) => ({ id: one.id, from, title: one.question, topic: one.header, state: "waiting", multiple: one.multiSelect ?? repliesOf(at)?.multi, ...of && { description: aroundIn(of) }, options: one.options.map(({ id, label, description, preview }, n) => ({ id, label, preview, description: description ?? repliesOf(at)?.replies[n]?.detail, recommended: repliesOf(at)?.replies[n]?.recommended })), open: !one.options.length || !!one.freeTextQuestionId }))}
    answers={Object.fromEntries(asked.flatMap(({ id }) => { const given = reply(id); return given ? [[id, given]] : []; }))} onAnswersChange={given => { for (const { id } of asked) write(id, given[id]); }}
    onSubmit={given => of ? answerItem(wait, given) : answer(wait, "Question", { answers: asked.map(({ id, multiSelect }) => { const { options = [], text } = given[id] ?? {}; return { questionId: id, optionIds: [...options], ...(multiSelect || !options.length) && text && { other: text } }; }) })} />;
}

function Leave({ wait, more, about, overComposer, drafted, item }: CardProps & { item: Item & { body: Approval } }) {
  const say = useSay(), { seat, room } = wait, { body } = item, from = usePeople().seat(seat), rows = useStore(state => state.sessions[seat.session]) ?? none, { reply, write } = useReply(wait.id), folder = room.folder || seat.folder, asked = useMemo(() => askedAbout(item, rows), [item, rows]);
  // A plan and a page say all there is themselves, and what the tool was given is the same once more.
  const { subject } = body, shown = subject ? undefined : asked.shown, [only] = asked.calls, one = !subject && shown === undefined && only && asked.calls.length === 1 ? givenTo(only.name, only.input, folder) : undefined, leave = leaveOf({ ...leaveIn(body), ...asked.command !== undefined && { command: asked.command } }, folder);
  const opensPage = (id: string | undefined) => subject?.kind === "url" && id === "open", why = whyOf(body.decisionReason, say);
  // A sentence that whoever runs a command has for it can be another thing than what it does. It stands as theirs, and the command below it.
  const says = asked.certain ? leave?.says : undefined, rest = (one?.rest ?? []).filter(({ name }) => !says || name !== "description");
  const facts = rest.length > 0 && <Facts items={rest.map(({ name, value }) => ({ term: nameOf(name, say), key: name, value: <Text as="pre" size="sm" mono>{value.length > brief ? `${value.slice(0, brief)}…` : value}</Text> }))} />;
  const permission: PermissionData = {
    id: wait.id, from, title: one?.kind === "tool" ? say.leave.may.tool : leave ? say.leave.may[leave.kind] : body.title.split("\n")[0]!, reason: subject?.kind === "url" ? body.description : says ? say.leave.byThem(says) : why.told, state: "waiting", call: subject?.kind === "url" ? { kind: "web", target: subject.url } : shown !== undefined ? { kind: asked.command === undefined ? "tool" : "command", target: shown } : one?.target !== undefined ? { kind: one.kind, target: one.target } : asked.command ? { kind: "command", target: asked.command } : leave && leave.kind !== "plan" && leave.kind !== "page" ? { kind: leave.kind, target: leave.what } : undefined,
    choices: body.options.map(({ id, label, intent }) => ({ id, label: say.leave.answers[label] ?? label, effect: intent?.startsWith("allow") || opensPage(id) ? "allow" : "refuse" })),
  };
  // All that is asked for stands on the card, but for what a file would hold and what is long. That is opened on it.
  const opens = !subject && (!asked.certain || !!one?.changes.length || rest.some(({ value }) => value.length > brief)) && asked.calls.length > 0, once = body.options.find(({ intent }) => intent === "reject_once")?.id;
  return <PermissionRequest permission={permission} waiting={more} about={about} overComposer={overComposer} drafted={drafted} reading={subject?.kind === "plan" ? subject.text : undefined} note={reply("")?.text ?? ""} onNoteChange={text => write("", text ? { options: [], text } : undefined)} details={why.raw ? <Stack gap={3} className="folded"><Text as="p" size="sm" tone="subtle">{why.raw}</Text>{opens && <Whole asked={asked} folder={folder} />}</Stack> : opens && <Whole asked={asked} folder={folder} />}
    // Words in place of a choice are no permission.
    onAnswer={({ choice = once, note }) => { if (subject?.kind === "url" && opensPage(choice)) window.open(subject.url); return answer(wait, "Approval", { optionId: choice, ...note && body.declineFeedback && choice === once && { feedback: note } }); }}>
    {says && why.told && <Text as="p" size="sm" tone="subtle">{why.told}</Text>}
    {facts}
    {one?.cut !== undefined && <Text as="p" size="sm" tone="warning">{say.waiting.cut(one.cut)}</Text>}
  </PermissionRequest>;
}
