import assert from "node:assert/strict";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/pi-roam/v1";
import { TEST_MODEL_PROVIDER, testHarness, testServer } from "@earendil-works/pi-roam/v1/testing";
import type { EntryDraft, EntryRecord } from "@earendil-works/pi-roam/v1/worker";
import { type Row, TEXT_MAX } from "../contract.ts";
import { observeTurns } from "../observe.ts";
import { addEntry, noRows } from "../rows.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const user = (text: string): EntryDraft => ({
	kind: "pi.user",
	model: [{ role: "user", content: text, timestamp: 1 }],
});
const assistant = (...content: unknown[]) =>
	({ kind: "pi.assistant", model: [{ role: "assistant", content, timestamp: 2 }] }) as unknown as EntryDraft;
const text = (t: string) => ({ type: "text", text: t });
const call = () => assistant({ type: "thinking", thinking: "hidden" }, { type: "toolCall", id: "c", name: "x" });
const result = (): EntryDraft => ({
	kind: "pi.tool-result",
	model: [{ role: "toolResult", toolCallId: "c", toolName: "x", content: [], isError: false, timestamp: 3 }],
});

it("rows keep what the outline shows: no tool output, thinking or compaction, and cut texts", () => {
	const rows = noRows();
	const drafts = [
		{ kind: "pi.things.request", data: { request: "early" } },
		user("u".repeat(5000)),
		call(),
		result(),
		{ kind: "pi.compaction", model: [{ role: "user", content: "summary", timestamp: 1 }] },
		assistant(text("visible reply")),
		{ kind: "pi.things.request", data: { request: "later" } },
	] as EntryDraft[];
	for (const [i, draft] of drafts.entries()) addEntry(rows, { ...draft, id: i + 1 } as unknown as EntryRecord);
	const [row] = rows.turns;
	assert.equal(rows.turns.length, 1);
	assert.equal(row!.text.length, TEXT_MAX);
	assert.equal(row!.reply, "visible reply");
	assert.deepEqual(row!.entries, [1, 2, 3, 4, 5, 6, 7]);
	assert.deepEqual(row!.requests, ["early", "later"]);
});

it("follows a long conversation and a fork of it", { timeout: 120000 }, async (t) => {
	// The plugin folder without its installed packages and tests, as an install has it.
	const copy = await mkdtemp(join(tmpdir(), "outline-"));
	t.after(() => rm(copy, { recursive: true, force: true }));
	await cp(ROOT, copy, {
		recursive: true,
		filter: (path) => !["node_modules", ".git", "test", "assets"].includes(basename(path)),
	});
	const server = await testServer({ plugins: [copy, TEST_MODEL_PROVIDER] }, ctx);
	t.after(() => server.close(ctx));
	const h = await testHarness(server, { plugins: [copy] }, ctx);
	t.after(() => h.close(ctx));
	const { durable } = await h.harness(ctx);
	const root = (await durable.root(ctx)).id;
	const append = (conversation: typeof root, ...drafts: EntryDraft[]) =>
		durable.commit(async (tx) => {
			const added = [];
			for (const draft of drafts) added.push((await tx.appendEntry(conversation, draft)).id);
			return added;
		}, ctx);
	// 60 turns with a tool call each: 240 entries, more than one page.
	const ids: number[] = [];
	for (let i = 1; i <= 60; i++)
		ids.push(...(await append(root, user(`question ${i}`), call(), result(), assistant(text(`reply ${i}`)))));

	const seen = new Map<typeof root, readonly Row[]>();
	const observe = async (conversation: typeof root) => {
		const observation = await observeTurns(
			durable,
			conversation,
			{
				advance: (call) => void seen.set(conversation, (call as { value: { turns: Row[] } }).value.turns),
				end() {},
			},
			ctx,
		);
		seen.set(conversation, observation.value.turns);
		t.after(() => observation.detach());
	};
	await observe(root);
	const first = seen.get(root)!;
	assert.equal(first.length, 60);
	assert.deepEqual([first[0]!.text, first[59]!.reply], ["question 1", "reply 60"]);
	assert.deepEqual(
		first.flatMap((row) => row.entries),
		ids,
	);

	// A new message: only its row is new.
	await append(root, user("question 61"));
	await append(root, assistant(text("reply 61")));
	const after = seen.get(root)!;
	assert.equal(after.length, 61);
	assert.equal(after[60]!.reply, "reply 61");
	assert.ok(first.every((row, i) => row === after[i]));

	// Continue from after turn 2: the fork has the path up to there, and each goes on alone.
	const fork = (
		await durable.commit(
			(tx) => tx.forkConversation(root, ids[7] as EntryRecord["id"], { ownership: { kind: "ownerless" } }),
			ctx,
		)
	).id;
	await observe(fork);
	await append(fork, user("other question"));
	await append(root, user("question 62"));
	assert.deepEqual(
		seen.get(fork)!.map((row) => row.text),
		["question 1", "question 2", "other question"],
	);
	assert.equal(seen.get(root)!.length, 62);
});
