// The labels another plugin keeps on entries. This is session.tree's published read contract (`TreeLabels`, v1),
// declared again here so that nothing needs session.tree: without it, there are no labels.
import { arr, int, obj, plugin, Session, SessionId, str } from "@earendil-works/pi-roam/v1";
import { useHeld } from "@earendil-works/pi-roam/v1/web";

const TreeLabels = plugin("session.tree").remote("labels", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { labels: arr(obj({ entry: int({ min: 1 }), label: str({ max: 80 }) })) },
	ticks: { read: { gives: ["labels"] } },
});

const NONE: readonly { entry: number; label: string }[] = [];
const VIEW = ["labels"] as const;

export function useLabels(session: SessionId) {
	const hold = useHeld(TreeLabels, { session }, VIEW);
	return hold.kind === "ready" ? (hold.held.data.labels ?? NONE) : NONE;
}
