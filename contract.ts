// A conversation in short, published by the server's part: one row per message of a person, with the reply's text, not
// the conversation itself. `session.outline.turns` is versioned: other plugins may read it.
import { arr, int, obj, Session, SessionId, type Static, str } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { outlinePlugin as plugin } from "./plugin.ts";

/** A message and its reply are cut to this many characters. */
export const TEXT_MAX = 300;

const Entry = int({ min: 1 });
const Row = obj({
	/** The entry of the message. */
	id: Entry,
	text: str(),
	reply: str(),
	time: int(),
	/** Every entry of the turn on the conversation's path (the first turn: those before it too), ascending. */
	entries: arr(Entry),
	/** The requests raised in the turn (`pi.things.request`). */
	requests: arr(str()),
});
export type Row = Static<typeof Row>;

export const Turns = plugin.remote("turns", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { turns: arr(Row) },
	ticks: { read: { gives: ["turns"] } },
});
