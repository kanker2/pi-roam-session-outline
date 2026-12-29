import { inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { ChatEntry } from "@earendil-works/pi-roam/v1/sessions";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/web";

export type Message = { id: number; role: "user" | "assistant"; text: string; time: number; person?: string };
export type Turn = { id: number; number: number; text: string; reply: string; time: number };

type Part = { type: string; text?: string };
function textOf(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return (content as Part[])
		.filter((p) => p.type === "text" && typeof p.text === "string")
		.map((p) => p.text)
		.join("\n");
}

/** Keep only what the transcript presents as messages, never tool output or hidden thinking. */
export function messagesOf(entries: readonly EntryRecord[]): Message[] {
	const out: Message[] = [];
	for (const entry of entries) {
		if (ChatEntry.is(entry)) {
			out.push({
				id: entry.id,
				role: "user",
				text: textOf(entry.data.said),
				time: entry.data.sentAt,
			});
			continue;
		}
		const author = inputAuthor(entry);
		if (author !== undefined && author.kind !== "person") continue;
		const message = entry.model?.[0];
		if (!message || (message.role !== "user" && message.role !== "assistant")) continue;
		if (author === undefined && entry.kind !== "pi.user" && entry.kind !== "pi.assistant") continue;
		let content: unknown = message.content;
		if (author !== undefined && Array.isArray(content)) content = saidParts(content, entry);
		const text = textOf(content).trim();
		if (text)
			out.push({
				id: entry.id,
				role: message.role,
				text,
				time: message.timestamp ?? 0,
			});
	}
	return out.sort((a, b) => a.id - b.id);
}

export function turnsOf(messages: readonly Message[]): Turn[] {
	const turns: Turn[] = [];
	for (const m of messages) {
		if (m.role === "user") turns.push({ id: m.id, number: turns.length + 1, text: m.text, reply: "", time: m.time });
		else if (turns.length) {
			const last = turns[turns.length - 1]!;
			last.reply += `${last.reply ? "\n" : ""}${m.text}`;
		}
	}
	return turns;
}

/** Last turn at or before an entry, using sorted identities rather than DOM position. */
export function turnIndexAt(turns: readonly Turn[], entry: number): number {
	let lo = 0,
		hi = turns.length;
	while (lo < hi) {
		const mid = (lo + hi) >>> 1;
		if (turns[mid]!.id <= entry) lo = mid + 1;
		else hi = mid;
	}
	return Math.max(0, lo - 1);
}

/**
 * The turns with a fork: an entry of theirs, of the current path, is one. `path` is that path's entries: the ids of
 * other branches lie between them. An entry before the first turn, and 0, belong to none.
 */
export function forkedTurns(
	turns: readonly Turn[],
	path: readonly { id: number }[],
	forks: readonly number[],
): Set<number> {
	const out = new Set<number>();
	if (!forks.length || !turns.length) return out;
	const at = new Set(forks);
	for (const { id } of path) if (at.has(id) && id >= turns[0]!.id) out.add(turns[turnIndexAt(turns, id)]!.id);
	return out;
}
