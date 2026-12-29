// Marks for the requests an agent raised in a turn (a form, a question, an approval). Pi Roam writes one
// `pi.things.request` entry per request, whatever plugin asked, so nothing here knows any asking plugin.
import type { RequestId } from "@earendil-works/pi-roam/v1";
import { type EntryRecord, useMessages, useRequest } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { type Turn, turnIndexAt } from "./model.ts";
import styles from "./navigator.module.css";

/** The requests of each turn, by the turn's entry. */
export function requestsByTurn(entries: readonly EntryRecord[], turns: readonly Turn[]): Map<number, RequestId[]> {
	const out = new Map<number, RequestId[]>();
	for (const entry of entries) {
		if (entry.kind !== "pi.things.request" || !turns.length) continue;
		const request = (entry.data as { request?: unknown } | null)?.request;
		if (typeof request !== "string") continue;
		const turn = turns[turnIndexAt(turns, entry.id)]!.id;
		out.set(turn, [...(out.get(turn) ?? []), request as RequestId]);
	}
	return out;
}

/** Waiting for the reader, answered, or neither (someone else's to answer, declined, expired, unreadable). */
function useMark(request: RequestId) {
	const { shown, settled } = useRequest(request);
	const view = shown?.available ? shown : undefined;
	const waiting = view && !view.outcome && view.canAnswer && !view.youAnswered && !view.youDeclined;
	const state = waiting ? "waiting" : settled?.kind === "resolved" ? "answered" : undefined;
	const answer = settled?.answer?.kind === "text" ? settled.answer.text : settled?.answer?.label;
	return { state, description: view?.description, answer: typeof answer === "string" ? answer : undefined };
}

export function MarkDot({ request }: { request: RequestId }) {
	const { state } = useMark(request);
	return state ? <i className={styles.dot} data-mark={state} /> : null;
}

export function MarkLine({ request }: { request: RequestId }) {
	const { t } = useMessages(messages);
	const { state, description, answer } = useMark(request);
	if (!state) return null;
	return (
		<p className={styles.mark} data-mark={state}>
			<strong>{t(state === "waiting" ? "waiting" : "answered")}</strong>
			{description ? ` · ${description}` : ""}
			{answer ? `: ${answer}` : ""}
		</p>
	);
}
