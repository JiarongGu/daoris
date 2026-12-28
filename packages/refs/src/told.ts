// What companions are told beside what Orca tells them and what ../instead/bot-preamble.ts says: whatever is open here and has something to say to them.

/** `chats` are the applications, by Orca's names, in one of which a companion has to be for that. Without them it is for everybody. */
export type Told = { text: string; chats?: readonly string[] | undefined }
let telling: () => readonly Told[] = () => []
export const setTelling = (tells: typeof telling): void => { telling = tells }
export const whatIsTold = (): readonly Told[] => telling()
