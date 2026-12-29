// Where another plugin says the session continues by more than one path. This is session.tree's published read
// contract (`forks-at`, v1), declared again here so that nothing needs session.tree: without it, there are no forks.
import { arr, int, obj, plugin, Session, SessionId } from "@earendil-works/pi-roam/v1";
import { useHeld } from "@earendil-works/pi-roam/v1/web";

const TreeForks = plugin("session.tree").remote("forks-at", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { forks: arr(int({ min: 0 })) },
	ticks: { read: { gives: ["forks"] } },
});

const NONE: readonly number[] = [];
const VIEW = ["forks"] as const;

/** The entries after which the session forks (0: at its start). */
export function useForks(session: SessionId) {
	const hold = useHeld(TreeForks, { session }, VIEW);
	return hold.kind === "ready" ? (hold.held.data.forks ?? NONE) : NONE;
}
