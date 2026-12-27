// Somebody new whom a companion proposes, as a card in the conversation. They are there only once the person takes them, and then the card leads to them.
import { useState } from "react";
import type { Offer } from "@daoris/refs/orca";
import { Button, Card, Facts, InlineMessage, Row, useToast } from "@daoris/ui/foundation";
import { startWith, useDesk } from "../core/desk.ts";
import { makerName } from "../core/people.ts";
import { orca, readCompanions, setCompanion, useStore } from "../core/store.ts";
import { useSay } from "../core/words.ts";
import { NightsFirst } from "./Habits.tsx";

export function Offered({ offer: { botId, offerId, proposal } }: { offer: Offer }) {
  const say = useSay().offer, { go } = useDesk(), toast = useToast(), companions = useStore(state => state.companions), makers = useStore(state => state.makers), [nights, let_] = useState(true), from = companions.find(({ id }) => id === botId);
  const { name, purpose, watches, does, reports, automations = [], templateId, agent = from?.maker, launch } = proposal, made = from?.made.find(one => one.offerId === offerId), here = companions.find(({ id }) => id === made?.botId), isTaken = !made && companions.some(one => one.name.trim().toLowerCase() === name.trim().toLowerCase());
  const take = async () => {
    // Without `takingOver` they would say hello by themselves right away.
    const { bot } = await orca<{ bot: { id: string } }>("bots.create", { name, agent, ...launch && { launch }, seed: { purpose, watches, does, reports, automations, templateId }, fromOffer: { botId, offerId }, takingOver: true });
    if (!nights) await setCompanion(bot.id, { tidyUp: { on: false } });
    await readCompanions();
    toast.show({ title: say.came(name) });
  };
  const facts = [{ term: say.watches, value: watches }, { term: say.does, value: does }, { term: say.reports, value: reports }, { term: say.times, value: automations.join(" · ") }, { term: say.maker, value: agent && makerName(makers, agent) }].filter(({ value }) => value);
  return <Card title={here?.name ?? name} description={purpose} icon="heart" footer={
    here ? <Row><Button size="sm" icon="chat" onClick={() => { startWith({ people: [here.id], place: undefined }); go({ to: "start" }); }}>{say.speak}</Button><Button size="sm" variant="ghost" onClick={() => go({ to: "settings", section: "companions", id: here.id })}>{say.look}</Button></Row>
      : made ? say.gone : from ? <Button size="sm" variant="solid" disabled={isTaken} action={take}>{say.take}</Button> : say.nobody}>
    <Facts items={facts} />
    {!made && from && <NightsFirst on={nights} onChange={let_} />}
    {isTaken && <InlineMessage tone="warning">{say.taken(name)}</InlineMessage>}
  </Card>;
}
