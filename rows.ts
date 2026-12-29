// A conversation's entries folded into the outline's rows, one entry at a time. A row that does not change stays the
// same object, so only what changed is sent to the page.
import { inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { ChatEntry } from "@earendil-works/pi-roam/v1/sessions";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/worker";
import { type Row, TEXT_MAX } from "./contract.ts";

type Part = { type: string; text?: string };
function textOf(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return (content as Part[])
		.filter((p) => p.type === "text" && typeof p.text === "string")
		.map((p) => p.text)
		.join("\n");
}
const cut = (text: string) => text.slice(0, TEXT_MAX).toWellFormed();

/** Only what the transcript presents as a message, never tool output or hidden thinking. */
function messageOf(entry: EntryRecord): { user: boolean; text: string; time: number } | undefined {
	if (ChatEntry.is(entry)) return { user: true, text: textOf(entry.data.said), time: entry.data.sentAt };
	const author = inputAuthor(entry);
	if (author !== undefined && author.kind !== "person") return;
	const message = entry.model?.[0];
	if (!message || (message.role !== "user" && message.role !== "assistant")) return;
	if (author === undefined && entry.kind !== "pi.user" && entry.kind !== "pi.assistant") return;
	let content: unknown = message.content;
	if (author !== undefined && Array.isArray(content)) content = saidParts(content, entry);
	const text = textOf(content).trim();
	if (text) return { user: message.role === "user", text, time: message.timestamp ?? 0 };
}

export type Rows = {
	turns: Row[];
	/** What came before the first message: the first turn takes it. */
	before: { entries: number[]; requests: string[] };
};
export const noRows = (): Rows => ({ turns: [], before: { entries: [], requests: [] } });

/** Adds the next entry of the path, in place in `rows`: a row that changes is replaced. */
export function addEntry(rows: Rows, entry: EntryRecord) {
	const message = messageOf(entry);
	const request =
		entry.kind === "pi.things.request" ? (entry.data as { request?: unknown } | null)?.request : undefined;
	const requests = typeof request === "string" ? [request] : [];
	const last = rows.turns.at(-1);
	if (message?.user) {
		const first = last ? { entries: [], requests: [] } : rows.before;
		rows.turns.push({
			id: entry.id,
			text: cut(message.text),
			reply: "",
			time: message.time,
			entries: [...first.entries, entry.id],
			requests: first.requests,
		});
	} else if (!last) {
		rows.before.entries.push(entry.id);
		rows.before.requests.push(...requests);
	} else {
		const reply =
			message && last.reply.length < TEXT_MAX
				? cut(`${last.reply}${last.reply ? "\n" : ""}${message.text}`)
				: last.reply;
		rows.turns[rows.turns.length - 1] = {
			...last,
			reply,
			entries: [...last.entries, entry.id],
			requests: requests.length ? [...last.requests, ...requests] : last.requests,
		};
	}
}
