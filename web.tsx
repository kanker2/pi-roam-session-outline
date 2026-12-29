import { defineFacet, sessionOf, Translations, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { createPortal, pageHold } from "@earendil-works/pi-roam/v1/web";
import { MainConversationOf, type MainConversationTold, NOT_TOLD } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useState } from "react";
import { messages } from "./messages.ts";
import { Navigator } from "./navigator.tsx";

export default defineFacet((_host, self) => {
	pageHold(self, NavigationMount);
	self.contribute(Translations, messages.translations);
});

type Mount = { element: HTMLElement; id: string };
/** The host has no transcript-adornment slot. Read its stable session/scroller marks, without replacing any native component. */
function NavigationMount() {
	const [mounts, setMounts] = useState<Mount[]>([]);
	useEffect(() => {
		let frame = 0;
		const scan = () => {
			frame = 0;
			const next = [...document.querySelectorAll<HTMLElement>("[data-coding-session], [data-transcript-session]")]
				.filter((el) => el.querySelector("[data-transcript-scroller]"))
				.map((element) => ({
					element,
					id: element.dataset.codingSession ?? element.dataset.transcriptSession ?? "",
				}));
			setMounts((previous) =>
				previous.length === next.length &&
				previous.every((m, i) => m.element === next[i]?.element && m.id === next[i]?.id)
					? previous
					: next,
			);
		};
		const observer = new MutationObserver(() => {
			if (!frame) frame = requestAnimationFrame(scan);
		});
		observer.observe(document.body, { childList: true, subtree: true });
		scan();
		return () => {
			observer.disconnect();
			cancelAnimationFrame(frame);
		};
	}, []);
	return (
		<>
			{mounts.map((mount) => (
				<SessionNavigation key={mount.id} mount={mount} />
			))}
		</>
	);
}
function SessionNavigation({ mount }: { mount: Mount }) {
	const session = sessionOf(mount.id as WorkspaceId);
	const [told, setTold] = useState<MainConversationTold>(NOT_TOLD);
	return (
		<>
			<MainConversationOf session={session} onTold={setTold} />
			{told.main !== undefined &&
				createPortal(
					<Navigator key={told.main} session={session} conversation={told.main} root={mount.element} />,
					// Inside the session, not the body: what the page lays over the chat (a sidebar) covers the lines too.
					mount.element,
				)}
		</>
	);
}
