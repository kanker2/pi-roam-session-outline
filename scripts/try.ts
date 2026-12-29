// The screens of session.outline, for a throwaway Pi: the lines, the message of a line and, on a phone, the sidebar
// over them.
// What it uses of the try tool's page.
type Try = {
	b: {
		wait(expression: string): Promise<void>;
		evaluate(expression: string): Promise<unknown>;
		click(selector: string): Promise<void>;
		settled(selector: string): Promise<void>;
	};
	phone: boolean;
	step(name: string, work: () => Promise<void>): Promise<void>;
	shot(name: string): Promise<void>;
	say(text: string): Promise<void>;
};

export default async ({ b, phone, step, shot, say }: Try) => {
	const lines = "[data-session-outline] nav a";
	await step("draw the lines", async () => {
		// The desktop run writes the messages (on a phone, Enter does not send); the phone run finds them.
		if (!phone) {
			await say("Plan a three-day trip to a small coastal town.");
			await say("Add a rainy-day option for day two.");
		}
		await b.wait(`document.querySelectorAll('${lines}').length >= 2`);
		await shot("lines");
	});
	// Only with session.tree beside it: the last question asked again forks the session just before it.
	const again = `[...document.querySelectorAll('[data-tree-actions="prompt"] button[aria-label="Continue from here"]')].at(-1)`;
	if (await b.evaluate(`!!document.querySelector('[data-tree-actions]')`)) {
		await step("colour the line of a fork", async () => {
			if (!phone) {
				await b.evaluate(`${again}.click()`);
				await b.wait(`document.querySelectorAll('${lines}').length === 2`);
				await say("");
			}
			await b.wait(`document.querySelector('${lines}:nth-last-of-type(2)[data-fork]')`);
			await shot("fork");
		});
	}
	await step("show the message of a line", async () => {
		const events = phone ? ["pointerover", "pointerdown", "pointerup"] : ["pointerover", "pointerenter"];
		await b.evaluate(
			`(()=>{const a=document.querySelector('${lines}');for(const type of ${JSON.stringify(events)})a.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'${phone ? "touch" : "mouse"}'}));${phone ? "a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}))" : ""}})()`,
		);
		await b.wait(`document.querySelector('[data-session-outline] section')`);
		await shot("preview");
	});
	if (!phone) return;
	await step("open the sidebar over the lines", async () => {
		await b.click('[aria-label="Projects and sessions"]');
		await b.settled('[role="dialog"]');
		await shot("sidebar");
	});
};
