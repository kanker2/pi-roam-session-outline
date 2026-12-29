import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { type Row, Turns } from "./contract.ts";
import type { Turn } from "./model.ts";

const VIEW = ["turns"] as const;
const NONE: readonly Row[] = [];

export function useHistory(session: SessionId, conversation: ConversationKey) {
	const hold = useHeld(Turns, { session, conversation }, VIEW);
	const rows = hold.kind === "ready" ? hold.held.data.turns : undefined;
	const turns = useMemo<Turn[]>(() => (rows ?? NONE).map((row, i) => ({ ...row, number: i + 1 })), [rows]);
	return { turns, available: rows !== undefined };
}
