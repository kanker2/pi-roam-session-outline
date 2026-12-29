import { type SessionId, withAbortSignal } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { type ConversationView, type EntryRecord, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { messagesOf, turnsOf } from "./model.ts";

const VIEW = ["view"] as const;
/** Older messages wait this long, so reading them does not compete with opening the session. */
const BACKFILL_DELAY = 1500;

export function useHistory(session: SessionId, conversation: ConversationKey) {
	const hold = useHeld(AgentConversation, { session, conversation }, VIEW);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const read = held?.can.read;
	const { overlap } = useAction(held);
	const run = useEffectEvent(overlap);
	const [entries, setEntries] = useState<readonly EntryRecord[]>([]);
	const merge = useEffectEvent((incoming: readonly EntryRecord[]) => {
		setEntries((old) => {
			const all = new Map(old.map((e) => [e.id, e]));
			for (const e of incoming) if (e && Number.isSafeInteger(e.id)) all.set(e.id, e);
			return all.size === old.length ? old : [...all.values()].sort((a, b) => a.id - b.id);
		});
	});
	const view = held?.data.view as ConversationView | undefined;
	const windowEntries = view?.entries;
	useEffect(() => {
		if (windowEntries) merge(windowEntries);
	}, [windowEntries]);
	useEffect(() => {
		if (!read) return;
		const abort = new AbortController();
		let timer: ReturnType<typeof setTimeout> | undefined;
		let maximum: EntryRecord["id"] | undefined;
		const page = async () => {
			const result = await run((ctx) =>
				read.entries(
					{ limit: 100, order: "descending", ...(maximum === undefined ? {} : { maxEntry: maximum }) },
					withAbortSignal(abort.signal, ctx),
				),
			);
			if (abort.signal.aborted) return;
			if (result.kind === "failed") return;
			const data = result.value;
			const items = data.items as EntryRecord[];
			merge(items);
			const oldest = items.reduce<number>((min, e) => Math.min(min, e.id), Infinity);
			if (data.more && oldest > 1 && oldest !== Infinity && (maximum === undefined || oldest <= maximum)) {
				maximum = (oldest - 1) as EntryRecord["id"];
				timer = setTimeout(() => {
					void page();
				}, 100);
			}
		};
		timer = setTimeout(() => {
			void page();
		}, BACKFILL_DELAY);
		return () => {
			abort.abort();
			clearTimeout(timer);
		};
	}, [read]);
	const turns = useMemo(() => turnsOf(messagesOf(entries)), [entries]);
	const available = hold.kind === "ready" && read !== undefined;
	return { entries, turns, available };
}
