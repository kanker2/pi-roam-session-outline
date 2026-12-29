import type { Row } from "./contract.ts";

export type Turn = Row & { number: number };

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

/** The turns with a fork: an entry of theirs, from the message on, is one. 0 and earlier entries belong to none. */
export function forkedTurns(turns: readonly Turn[], forks: readonly number[]): Set<number> {
	const at = new Set(forks);
	return new Set(
		turns.filter((turn) => at.size && turn.entries.some((id) => id >= turn.id && at.has(id))).map((turn) => turn.id),
	);
}
