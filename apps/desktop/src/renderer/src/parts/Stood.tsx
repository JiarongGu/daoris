// How a conversation stands and since when, at the end of its line. As the list on the left marks it: what has not been seen, and what is otherwise than done.
import { ConversationStateMark, type ConversationListItem } from "@daoris/ui/conversation";
import { Row, StatusDot, Timestamp } from "@daoris/ui/foundation";

export const Stood = ({ item: { unread, state = "idle", at } }: { item: ConversationListItem }) => <Row gap={2}>
  {unread ? <StatusDot tone="accent" /> : state !== "idle" && <ConversationStateMark state={state} />}
  {at !== undefined && <Timestamp at={at} />}
</Row>;
