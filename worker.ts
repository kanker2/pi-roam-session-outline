// The server's part: it reads the conversation and gives the page one row per message, to those who may read the
// session.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { conversationId } from "@earendil-works/pi-roam/v1/harness";
import { admitBySessionAccess } from "@earendil-works/pi-roam/v1/worker";
import { SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { Turns } from "./contract.ts";
import { observeTurns } from "./observe.ts";

export default defineFacet((host) => {
	host.serve(
		Turns,
		({ conversation }, _principal, _admitted, object) => {
			const harness = object.registry(SessionHarness);
			object.retryOn(harness);
			const rows = object.follow(harness, (h, observer, ctx) =>
				observeTurns(h.durable, conversationId(conversation), observer, ctx),
			);
			const turns = object.derive([rows], ([value]) => value.turns);
			return { turns: () => turns };
		},
		{ admit: admitBySessionAccess(Turns) },
	);
});
