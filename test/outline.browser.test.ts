import assert from "node:assert/strict";
import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callsAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	SHOTS,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

const TURNS = [
	[
		"Plan a three-day trip to a small coastal town.",
		"Day one: harbour and old quarter. Day two: cliffs. Day three: market.",
	],
	["Add a rainy-day option for day two.", "Swap the cliffs for the maritime museum and a long lunch."],
	["What should we pack?", "A rain jacket, walking shoes and a warm layer for the evenings."],
	["Make a short checklist from that.", "Jacket, shoes, sweater, charger, tickets."],
] as const;
const ASK = 'return await tools.pi__things__workspace__ask({ question: "Which day?", choices: ["Monday", "Friday"] });';
const NAV = "[data-session-outline] nav";
const CARD = "[data-session-outline] section";

async function run(viewport: Viewport, phone: boolean, after: (f: () => Promise<void>) => void) {
	// The plugin folder without its installed packages and tests, as an install has it.
	const copy = await mkdtemp(join(tmpdir(), "outline-"));
	await cp(join(import.meta.dirname, ".."), copy, {
		recursive: true,
		filter: (path) => !["node_modules", ".git", "test", "assets"].includes(basename(path)),
	});
	const page = await openPage({ plugins: [copy, TEST_MODEL_PROVIDER], as: owner, viewport }, ctx);
	after(() => page.close(ctx));
	const { server, as, browser: b } = page;
	const pi = await server.host.root(async (c) => (await c.get(Things, {})).pi({}, c), ctx);
	// The second turn asks a question with Pi Roam's own tool, then replies.
	const ask = callsAnswer([{ tool: "codemode", args: { code: ASK } }]);
	const script = TURNS.flatMap(([, reply], i) => (i === 1 ? [ask, reply] : [reply]));
	const provider = await testModelProvider(server, { workspace: pi, by: as, script }, ctx);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	const { workspace } = await server.host.root(
		async (c) =>
			makeWorkspace(
				await c.get(Things, {}),
				SessionWorkspace,
				{ workspace: pi, name: "Coast trip", input: { model }, by: { kind: "person", person: as.person } },
				c,
			),
		ctx,
	);
	await page.open(`/w/${pi}/${workspace}?view=pi.transcript.session`);
	await b.wait(`document.querySelector('[data-message]')`);
	for (const [said, reply] of TURNS) {
		await b.type("[data-message]", said);
		await b.click("[data-composer-send]");
		await b.wait(`document.body.innerText.includes(${JSON.stringify(reply)})`);
	}
	await b.wait(`document.querySelectorAll('${NAV} a').length === ${TURNS.length}`);
	await b.wait(`document.querySelector('${NAV} a:nth-of-type(2) [data-mark="waiting"]')`);
	assert.equal(await b.evaluate(`document.querySelectorAll('${NAV} [data-mark]').length`), 1);
	// Its card shows what is asked; answering in the chat turns the dot.
	await b.evaluate(
		`[...document.querySelectorAll('[data-transcript-scroller] button, [data-transcript-scroller] label')].find((e) => e.textContent.trim() === 'Monday').click()`,
	);
	await new Promise((resolve) => setTimeout(resolve, 500));
	await b.evaluate(
		`[...document.querySelectorAll('[data-transcript-scroller] button')].find((e) => /^(Send|Answer|Submit)/.test(e.textContent.trim()))?.click()`,
	);
	await b.wait(`document.querySelector('${NAV} a:nth-of-type(2) [data-mark="answered"]')`);
	const address = "location.pathname + location.search";
	const before = await b.evaluate<string>(address);
	const events = phone ? ["pointerover", "pointerdown", "pointerup"] : ["pointerover", "pointerenter"];
	await b.evaluate(
		`(()=>{const a=document.querySelectorAll('${NAV} a')[1];for(const type of ${JSON.stringify(events)})a.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'${phone ? "touch" : "mouse"}'}));${phone ? "a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}))" : ""}})()`,
	);
	await b.wait(`document.querySelector('${CARD}')`);
	await b.settled(CARD);
	await new Promise((resolve) => setTimeout(resolve, 300));
	// The dot stays clear of the line (magnified here), and on a phone of the text too.
	const gaps = await b.evaluate<number[]>(
		`(()=>{const box=(s)=>document.querySelector(s).getBoundingClientRect();const tick='${NAV} a:nth-of-type(2)';const dot=box(tick+' [data-mark]');const column=document.querySelector('[data-transcript-scroller] [data-selectable]');return [box(tick+' span').left-dot.right, dot.left-(column.getBoundingClientRect().right-parseFloat(getComputedStyle(column).paddingRight))]})()`,
	);
	assert.ok((gaps[0] ?? -1) >= 0, `dot over its line: ${gaps}`);
	if (phone) assert.ok((gaps[1] ?? -1) >= 0, `dot over the text: ${gaps}`);
	// The lines take no room from the chat: else, at some heights, they show and hide in a loop.
	const heights = await b.evaluate<number[]>(
		`(()=>{const list=document.querySelector('[data-transcript-scroller]');const scope=document.querySelector('[data-session-outline]');const shown=list.clientHeight;scope.style.display='none';const hidden=list.clientHeight;scope.style.display='';return [shown,hidden]})()`,
	);
	assert.equal(heights[0], heights[1]);
	// The card ends above the message box.
	const ends = await b.evaluate<number[]>(
		`[document.querySelector('${CARD}').getBoundingClientRect().bottom, document.querySelector('[data-transcript-scroller]').getBoundingClientRect().bottom]`,
	);
	assert.ok((ends[0] ?? 1) <= (ends[1] ?? 0), `card over the message box: ${ends}`);
	assert.equal(await b.evaluate(address), before);
	await b.screenshot(join(SHOTS, `outline-${phone ? "phone" : "desktop"}.png`));
	// The reply, not only the title, takes the second tap; with a mouse the title is the link.
	await b.evaluate(
		`(()=>{const r=document.querySelector('${CARD} ${phone ? "p" : "a"}').getBoundingClientRect();document.elementFromPoint(r.left+r.width/2,r.top+r.height/2).closest('a').click()})()`,
	);
	await b.wait(`!document.querySelector('${CARD}') && ${address} !== ${JSON.stringify(before)}`);
	if (phone) {
		// With the sidebar open, a tap where a line is goes to the sidebar.
		const onLine = `(()=>{const r=document.querySelector('${NAV} a').getBoundingClientRect();return !!document.elementFromPoint(r.right-16,r.top+r.height/2)?.closest('[data-session-outline]')})()`;
		assert.equal(await b.evaluate(onLine), true);
		await b.click('[aria-label="Projects and sessions"]');
		await b.wait(`document.querySelector('[role="dialog"]')`);
		await b.settled('[role="dialog"]');
		assert.equal(await b.evaluate(onLine), false);
		await b.screenshot(join(SHOTS, "outline-sidebar.png"));
	}
	assert.deepEqual(b.errors, []);
}

it("desktop: hover shows the message, a click goes to it", { skip: BROWSER_SKIP, timeout: 300000 }, async (t) => {
	await run(DESKTOP, false, (f) => t.after(f));
});
it(
	"phone: the first tap shows the message, a tap on it goes to it",
	{ skip: BROWSER_SKIP, timeout: 300000 },
	async (t) => {
		await run(PHONE, true, (f) => t.after(f));
	},
);
