import assert from "node:assert/strict";
import test from "node:test";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { forkedTurns, messagesOf, turnIndexAt, turnsOf } from "../model.ts";

const messages = [
	{ id: 1, role: "user" as const, text: "帮我检查 git-push 只提交 git add 的部分", time: 1 },
	{ id: 2, role: "assistant" as const, text: "提交成功，已完成 git-push", time: 2 },
	{ id: 5, role: "user" as const, text: "导航插件需要 search icon 和自动联想搜索", time: 3 },
];
test("turn previews collect replies and preserve entry identities", () => {
	const turns = turnsOf(messages);
	assert.equal(turns.length, 2);
	assert.equal(turns[0]?.reply, messages[1]?.text);
	assert.equal(turns[1]?.id, 5);
});
test("index excludes tool results, compaction, system prompts and thinking", () => {
	const entries = [
		{ id: 1, kind: "pi.user", model: [{ role: "user", content: "实际用户消息", timestamp: 1 }] },
		{ id: 2, kind: "pi.compaction", model: [{ role: "user", content: "内部摘要" }] },
		{
			id: 3,
			kind: "pi.assistant",
			model: [
				{
					role: "assistant",
					content: [
						{ type: "thinking", thinking: "内部推理" },
						{ type: "text", text: "可见回复" },
					],
					timestamp: 2,
				},
			],
		},
		{ id: 4, kind: "pi.tool-result", model: [{ role: "toolResult", content: [{ type: "text", text: "工具输出" }] }] },
	] as unknown as EntryRecord[];
	const out = messagesOf(entries);
	assert.deepEqual(
		out.map((m) => m.text),
		["实际用户消息", "可见回复"],
	);
});
test("the line of an entry is the last turn at or before it", () => {
	const turns = [3, 7, 12].map((id, i) => ({ id, number: i + 1, text: "", reply: "", time: 0 }));
	assert.deepEqual(
		[1, 3, 8, 99].map((entry) => turnIndexAt(turns, entry)),
		[0, 0, 1, 2],
	);
});
test("a turn forks when an entry of it on the current path does", () => {
	const turns = [3, 7, 12].map((id, i) => ({ id, number: i + 1, text: "", reply: "", time: 0 }));
	// 5, 8 and 10 are of other branches.
	const path = [1, 3, 4, 7, 9, 12, 13].map((id) => ({ id }));
	const forked = (forks: number[]) => [...forkedTurns(turns, path, forks)];
	assert.deepEqual(forked([3]), [3]);
	assert.deepEqual(forked([4, 9, 13]), [3, 7, 12]);
	assert.deepEqual(forked([0, 1, 5, 8, 10, 99]), []);
	assert.deepEqual([...forkedTurns([], path, [3])], []);
});
