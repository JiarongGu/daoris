// What is done by itself when its time comes: by the companions, who keep times of their own once they are asked to, and by any maker's agent. All of it is
// seen here, and stopped here.
import { useMemo, useState } from "react";
import { Button, Empty, Section, Stack, useToast } from "@daoris/ui/foundation";
import { Dialog } from "@daoris/ui/navigation";
import { ScheduleEditor, ScheduleList, UpcomingRuns, type ScheduleData, type ScheduleDraft } from "@daoris/ui/operations";
import type { Automation } from "@daoris/refs/orca";
import { useDesk } from "../core/desk.ts";
import { makerName, usePeople } from "../core/people.ts";
import { act, orca, readTimes, useStore } from "../core/store.ts";
import { checkRule, isUnderWay, keptAs, nextOf, outcomeOf, ruleOf } from "../core/times.ts";
import { useSay } from "../core/words.ts";

/** Without a companion a maker's agent does it, in the folder itself. */
const agentKey = (maker: string) => `agent/${maker}`;

export function Times() {
  const say = useSay(), words = say.times, people = usePeople(), { go } = useDesk(), toast = useToast(), times = useStore(state => state.times), ran = useStore(state => state.ran), companions = useStore(state => state.companions), projects = useStore(state => state.projects), home = useStore(state => state.home), makers = useStore(state => state.makers), accounts = useStore(state => state.accounts), rooms = useStore(state => state.rooms);
  const [writing, write] = useState<Automation | "new">(), signedIn = accounts.filter(({ accounts }) => accounts.some(({ needsSignIn }) => !needsSignIn));
  /** Whoever works at home is told of the folder in the words themselves, as when a conversation begins. */
  const split = (prompt: string) => { const project = projects.find(({ folder }) => prompt.startsWith(`${say.talk.inFolder(folder)}\n\n`)); return { project, words: project ? prompt.slice(say.talk.inFolder(project.folder).length + 2) : prompt }; };
  const schedules = useMemo(() => times.map((one): ScheduleData => {
    const companion = companions.find(({ id }) => id === one.bot?.botId), runs = ran[one.id] ?? [], failed = one.bot && !companion ? words.nobody : companion?.rests && one.enabled ? words.rests(companion.name) : undefined;
    return { id: one.id, title: one.name, prompt: split(one.prompt).words, rule: ruleOf(one, say), zone: one.timezone ?? "", on: one.enabled, next: one.enabled ? nextOf(one, 24) : [], who: companion ? people.companion(companion) : people.seat({ name: one.agentId, maker: one.agentId }), running: runs.some(isUnderWay), outcomes: runs.map(outcomeOf).toReversed(), ...failed && { error: failed } };
  }), [times, ran, companions, people, say, projects]);

  const find = (id: string) => times.find(one => one.id === id)!, change = async (id: string, updates: object) => { await orca("automation.update", { id, updates }); await readTimes(); };
  /** A run is a conversation of its own. One that never began has only its reason. */
  const open = (session: string | undefined, text = "") => { const room = rooms.find(({ seats }) => seats.some(one => one.session === session)); if (room) go({ to: "room", room: room.id }); else toast.show({ title: text || words.gone }); };
  const stop = async (id: string) => { const run = ran[id]?.find(isUnderWay); if (!run) return; await (run.chatSessionId ? act("cancel", run.chatSessionId) : orca("automation.cancelRun", { automationId: id, runId: run.id })); await readTimes(); };
  const save = async ({ title: name, prompt, rule, zone: timezone, who = "", place, missed }: ScheduleDraft) => {
    // One that cannot be chosen here stays as it is kept.
    const was = writing === "new" ? undefined : writing, kept = rule.kind === "other" ? { rrule: was!.rrule, ...was!.once && { once: was!.once } } : keptAs(rule, timezone, say), companion = companions.find(({ id }) => id === who), project = projects.find(({ id }) => id === place), at = project ?? home;
    if ("error" in kept) throw new Error(kept.error);
    const said = {
      name, prompt: companion && project ? `${say.talk.inFolder(project.folder)}\n\n${prompt}` : prompt, timezone, ...kept, missedRunGraceMinutes: missed === "skip" ? 1 : 720,
      ...companion ? { agentId: companion.maker, bot: { runsIn: "new", resultsTo: "chat", ...was?.bot, botId: companion.id } } : { agentId: who.slice(agentKey("").length), workspace: `id:${at!.workspaces.find(({ isMain }) => isMain)!.id}`, workspaceMode: "existing" },
    };
    // Whose it is cannot be changed to nobody's, nor the other way, so it is kept anew then.
    if (was && !!was.bot === !!companion && !!was.once === !!kept.once) await orca("automation.update", { id: was.id, updates: said });
    else { await orca("automation.create", { ...said, dtstart: Date.now() }); if (was) await orca("automation.delete", { id: was.id }); }
    await readTimes();
    write(undefined);
  };

  const agents = [...companions.map(people.companion), ...signedIn.map(({ agent }) => ({ id: agentKey(agent), name: words.agentOf(makerName(makers, agent)) }))].map(one => ({ ...one, id: one.id.replace(/^companion\//, "") }));
  const places = [{ id: "", kind: "folder" as const, name: say.start.nowhere }, ...projects.map(({ id, name }) => ({ id, kind: "folder" as const, name }))];
  const draftOf = (one: Automation): Partial<ScheduleDraft> => { const { project, words: prompt } = split(one.prompt); return { title: one.name, prompt, rule: ruleOf(one, say), zone: one.timezone, who: one.bot?.botId ?? agentKey(one.agentId), place: project?.id ?? projects.find(({ workspaces }) => !one.bot && workspaces.some(({ id }) => id === one.workspaceId))?.id ?? "", missed: (one.missedRunGraceMinutes ?? 720) > 1 ? "run-once" : "skip" } as Partial<ScheduleDraft>; };
  const canKeep = agents.length > 0, isSoon = schedules.some(({ on, next = [] }) => on && next[0] !== undefined && Number(next[0]) < Date.now() + 86_400_000);
  if (!schedules.length && !writing) return <Empty layout="page" title={words.none} description={words.note} actions={canKeep ? <Button variant="solid" icon="plus" onClick={() => write("new")}>{words.add}</Button> : <Button variant="solid" onClick={() => go({ to: "settings", section: "accounts" })}>{say.start.needAccount}</Button>} />;
  return <Stack gap={8}>
    {isSoon && <Section title={words.soon}><UpcomingRuns schedules={schedules} onOpen={id => write(find(id))} /></Section>}
    {schedules.length > 0 && <Section title={words.title} description={words.note} actions={canKeep && <Button size="sm" icon="plus" onClick={() => write("new")}>{words.add}</Button>}>
      <ScheduleList schedules={schedules} onToggle={(id, enabled) => change(id, { enabled })} onRunNow={async id => { await orca("automation.runNow", { id }); await readTimes(); }} onStop={stop} onEdit={id => write(find(id))} onDelete={async id => { await orca("automation.delete", { id }); await readTimes(); }} onOutcome={({ run, text }) => open(run, text)} />
    </Section>}
    <Dialog open={!!writing} width="lg" title={writing === "new" ? words.add : words.edit} onOpenChange={() => write(undefined)}>
      {writing && <ScheduleEditor key={writing === "new" ? "new" : writing.id} value={writing === "new" ? { place: "" } : draftOf(writing)} agents={agents} places={places} overlaps={[]} check={(rule, zone) => checkRule(rule, zone, say)} onCancel={() => write(undefined)} onSave={save} />}
    </Dialog>
  </Stack>;
}
