// Follows one conversation's rows: it reads the conversation once, then adds each entry a commit appends to it.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ConversationId, Cursor, EntryRecord, Harness, Observer } from "@earendil-works/pi-roam/v1/worker";
import type { Row } from "./contract.ts";
import { addEntry, noRows } from "./rows.ts";

export async function observeTurns(
	harness: Harness,
	id: ConversationId,
	observer: Observer<Readonly<{ turns: Row[] }>>,
	ctx: Context,
) {
	const conversation = await harness.conversation(id, ctx);
	if (!conversation) return { value: { turns: [] }, detach: () => {} };
	const rows = noRows();
	let tip = 0;
	const add = (entry: EntryRecord) => {
		if (entry.id <= tip) return false;
		tip = entry.id;
		addEntry(rows, entry);
		return true;
	};
	// The entries committed while the conversation is read; `undefined` once it is.
	let waiting: EntryRecord[] | undefined = [];
	// Attached before the first read, so no entry is missed. An entry appended to this conversation is the next of its
	// path: a fork is another conversation, and a compaction appends one too.
	const commits = harness.observeCommits({
		advance: ({ changes }, context) => {
			const added: EntryRecord[] = [];
			for (const change of changes)
				if (change.type === "entry" && change.value.conversationId === id) added.push(change.value);
			// The changes of a commit have no order.
			added.sort((a, b) => a.id - b.id);
			if (waiting) return void waiting.push(...added);
			let changed = false;
			for (const entry of added) changed = add(entry) || changed;
			if (!changed) return;
			const value = { turns: [...rows.turns] };
			observer.advance({ kind: "value", value, ops: [["r", value]], retired: false }, context);
		},
		end: (end) => observer.end(end),
	});
	try {
		let cursor: Cursor | undefined;
		do {
			const page = await conversation.entries({ order: "ascending" }, 256, cursor, ctx);
			for (const entry of page.items) add(entry);
			cursor = page.next;
		} while (cursor);
	} catch (error) {
		commits.detach();
		throw error;
	}
	for (const entry of waiting.sort((a, b) => a.id - b.id)) add(entry);
	waiting = undefined;
	return { value: { turns: [...rows.turns] }, detach: () => commits.detach() };
}
