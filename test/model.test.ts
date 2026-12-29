import assert from "node:assert/strict";
import test from "node:test";
import { forkedTurns, turnIndexAt } from "../model.ts";

const turnsAt = (entries: number[][]) =>
	entries.map((ids, i) => ({
		id: ids.find((id) => [3, 7, 12].includes(id))!,
		number: i + 1,
		text: "",
		reply: "",
		time: 0,
		entries: ids,
		requests: [],
	}));
// 5, 8 and 10 are of other branches; 1 is before the first message.
const turns = turnsAt([
	[1, 3, 4],
	[7, 9],
	[12, 13],
]);
test("the line of an entry is the last turn at or before it", () => {
	assert.deepEqual(
		[1, 3, 8, 99].map((entry) => turnIndexAt(turns, entry)),
		[0, 0, 1, 2],
	);
});
test("a turn forks when an entry of it on the current path does", () => {
	const forked = (forks: number[]) => [...forkedTurns(turns, forks)];
	assert.deepEqual(forked([3]), [3]);
	assert.deepEqual(forked([4, 9, 13]), [3, 7, 12]);
	assert.deepEqual(forked([0, 1, 5, 8, 10, 99]), []);
	assert.deepEqual([...forkedTurns([], [3])], []);
});
