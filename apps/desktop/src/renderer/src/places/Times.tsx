// What is done by itself when its time comes: by the companions, who keep times of their own once they are asked to, and by any maker's agent. All of it is
// seen here, and stopped here.
import { useMemo, useState } from "react";
import { Button, Empty, Section, Stack, useToast } from "@daoris/ui/foundation";
import { Dialog, PageHead, useConfirm } from "@daoris/ui/navigation";
import { ScheduleEditor, ScheduleList, UpcomingRuns, type ScheduleData, type ScheduleDraft } from "@daoris/ui/operations";
import type { Automation } from "@daoris/refs/orca";
import { branchName } from "../core/copies.ts";
import { inFolder, useDesk } from "../core/desk.ts";
import { useUnsaid } from "../core/kept.ts";
import { makerName, readyMakers, usePeople } from "../core/people.ts";
import { call, now, orca, readTimes, useStore, type Project } from "../core/store.ts";
import { agentKey, AS_IT_IS, checkRule, draftOf, isUnderWay, nextOf, outcomeOf, ruleOf, tellsOf, toldOf } from "../core/times.ts";
import { useSay, type Say } from "../core/words.ts";
import { useSignIn } from "../parts/Directory.tsx";

/** Whoever works at home is told of the folder in the words themselves, as when a conversation begins. */
const told = (prompt: string, project: Project | undefined, say: Say) => project ? `${inFolder(project.folder, say)}\n\n${prompt}` : prompt;
const split = (prompt: string, projects: readonly Project[], say: Say) => { const project = projects.find(({ folder }) => prompt.startsWith(`${inFolder(folder, say)}\n\n`)); return { project, prompt: project ? prompt.slice(inFolder(project.folder, say).length + 2) : prompt }; };

const blank: Partial<ScheduleDraft> = { place: "" };
/** One that is new, or one as it is. What was written and not saved is there again the next time, unless the one it was about has changed since. */
function Editing({ one, onDone }: { one: Automation | undefined; onDone: () => void }) {
  const say = useSay(), words = say.times, people = usePeople(), projects = useStore(state => state.projects), home = useStore(state => state.home), companions = useStore(state => state.companions), plugins = useStore(state => state.plugins), makers = useStore(state => state.makers), accounts = useStore(state => state.accounts), installed = useStore(state => state.installed);
  const [draft] = useState(() => one && draftOf(one, { projects, ...split(one.prompt, projects, say) }, say)), [half, keep] = useUnsaid<Partial<ScheduleDraft>>(`time/${one?.id ?? "new"}`, draft ?? blank), [begun] = useState(half);
  // It is Orca's that one of a companion stays one of theirs, and that one that comes round does not become one that is done once, nor the other way.
  const by = [...one && !one.bot ? [] : companions.map(one => ({ ...people.companion(one), id: one.id })), ...one?.bot ? [] : [...new Set([...one ? [one.agentId] : [], ...readyMakers({ makers, accounts, installed }).map(({ agent }) => agent)])].map(agent => ({ id: agentKey(agent), name: words.agentOf(makerName(makers, agent)) }))];
  const copy = projects.flatMap(({ workspaces }) => workspaces).find(({ id }) => id === one?.workspaceId);
  const places = [...draft?.place === AS_IT_IS ? [{ id: AS_IT_IS, kind: "folder" as const, name: one!.workspaceMode === "new_per_run" ? words.ownCopy : words.inCopy(branchName(copy?.branch)) }] : [], { id: "", kind: "folder" as const, name: say.start.nowhere }, ...projects.map(({ id, name }) => ({ id, kind: "folder" as const, name }))];
  const save = async (next: ScheduleDraft) => {
    const all = toldOf(next, one && draft && { one, draft }, { companions, plugins, projects, home, told: (prompt, project) => told(prompt, project, say) }, say);
    if ("error" in all) throw new Error(all.error);
    if (!one) await orca("automation.create", all.updates);
    else if (Object.keys(all.updates).length) await orca("automation.update", { id: one.id, updates: all.updates });
    keep(undefined);
    await readTimes();
    onDone();
  };
  return <ScheduleEditor value={begun} agents={by} places={places} tells={who => tellsOf(companions.find(({ id }) => id === who), plugins, say)} overlaps={[]} kinds={one && (one.once ? one.once.by ? ["once"] : [] : ["daily", "interval", "monthly"])} check={(rule, zone) => checkRule(rule, zone, say)} onDraftChange={keep} onCancel={() => { keep(undefined); onDone(); }} onSave={save} />;
}

export function Times() {
  const say = useSay(), words = say.times, people = usePeople(), { go } = useDesk(), toast = useToast(), times = useStore(state => state.times), ran = useStore(state => state.ran), companions = useStore(state => state.companions), projects = useStore(state => state.projects), rooms = useStore(state => state.rooms), { ready, needs, toNeeds } = useSignIn();
  const [writing, write] = useState<Automation | "new">(), [ask, asking] = useConfirm();
  const schedules = useMemo(() => times.map((one): ScheduleData => {
    const companion = companions.find(({ id }) => id === one.bot?.botId), runs = ran[one.id] ?? [], failed = one.bot && !companion ? words.nobody : companion?.rests && one.enabled ? words.rests(companion.name) : undefined;
    return { id: one.id, title: one.name, prompt: split(one.prompt, projects, say).prompt, rule: ruleOf(one, say), zone: one.timezone ?? "", on: one.enabled, next: one.enabled ? nextOf(one, 24) : [], who: companion ? people.companion(companion) : people.seat({ name: one.agentId, maker: one.agentId }), running: runs.some(isUnderWay), outcomes: runs.map(outcomeOf).toReversed(), ...failed && { error: failed } };
  }), [times, ran, companions, people, say, projects]);

  /** It is changed as it is now: a companion can have changed it meanwhile. */
  const edit = async (id: string) => { await readTimes(); write(now().times.find(one => one.id === id)); };
  const change = async (id: string, updates: object) => { await orca("automation.update", { id, updates }); await readTimes(); };
  /** A run is a conversation of its own. One that never began has only its reason. */
  const open = (session: string | undefined, text = "") => { const room = rooms.find(({ seats }) => seats.some(one => one.session === session)); if (room) go({ to: "room", room: room.id }); else toast.show({ title: text || words.gone }); };
  const stop = async (id: string) => {
    const run = ran[id]?.find(isUnderWay), how = run && await call("time.stop", { automation: id, run: run.id });
    if (how && how !== "stopped") toast.show({ title: words.unstopped[how] });
    await readTimes();
  };
  const remove = async (id: string) => { const one = times.find(one => one.id === id)!; if (await ask({ tone: "danger", title: words.askDelete(one.name), description: words.noteDelete, confirmLabel: say.remove.talk })) { await orca("automation.delete", { id }); await readTimes(); } };

  const canKeep = companions.length > 0 || ready, isSoon = schedules.some(({ on, next = [] }) => on && next[0] !== undefined && Number(next[0]) < Date.now() + 86_400_000), done = () => write(undefined);
  const editor = <Dialog open={!!writing} width="lg" title={writing === "new" ? words.add : words.edit} onOpenChange={done}>{writing && <Editing key={writing === "new" ? "new" : writing.id} one={writing === "new" ? undefined : writing} onDone={done} />}</Dialog>;
  if (!schedules.length && !writing) return <Empty art="inbox" title={words.none} description={words.note} actions={canKeep ? <Button variant="solid" icon="plus" onClick={() => write("new")}>{words.add}</Button> : <Button variant="solid" onClick={toNeeds}>{needs}</Button>} />;
  return <Stack gap={8}>
    {canKeep && <PageHead><div className="head-acts"><Button size="sm" variant="ghost" icon="plus" onClick={() => write("new")}>{words.add}</Button></div></PageHead>}
    {isSoon && <Section title={words.soon}><UpcomingRuns schedules={schedules} onOpen={id => void edit(id)} /></Section>}
    {schedules.length > 0 && <Section title={words.title} description={words.note}>
      <ScheduleList schedules={schedules} onToggle={(id, enabled) => change(id, { enabled })} onRunNow={async id => { await orca("automation.runNow", { id }); await readTimes(); }} onStop={stop} onEdit={edit} onDelete={remove} onOutcome={({ run, text }) => open(run, text)} />
    </Section>}
    {editor}{asking}
  </Stack>;
}
