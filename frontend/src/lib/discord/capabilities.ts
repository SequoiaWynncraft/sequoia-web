import type { ManagedMessage } from "./types";

export function capabilities(message: ManagedMessage | null) {
  const inPlace = message?.source?.webhook_edit === true;
  const bound = !!message?.message_id;
  return {
    inPlace,
    controls: !inPlace,
    deletable: !inPlace || !bound,
    publishable: !inPlace || bound,
  };
}
