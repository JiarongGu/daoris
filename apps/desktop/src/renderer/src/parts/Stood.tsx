// How a conversation stands, before its line, and since when and with whom, at the end of it. As the list on the left marks it, and what is done with has the mark of
// that, so that no line begins with nothing.
import { ConversationStateMark, ParticipantMark, ParticipantStack, type ConversationListItem } from "@daoris/ui/conversation";
import { Row, StatusDot, Timestamp } from "@daoris/ui/foundation";

export const stoodOf = ({ unread, state = "idle", at, participants: people = [] }: ConversationListItem, withWhom = false) => ({
  start: unread ? <StatusDot tone="accent" /> : <ConversationStateMark state={state === "idle" ? "done" : state} />,
  meta: <Row gap={2}>{at !== undefined && <Timestamp at={at} />}{withWhom && people.length > 0 && (people[1] ? <ParticipantStack people={people} most={2} size="xs" /> : <ParticipantMark who={people[0]!} size="xs" />)}</Row>,
});
