import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useComponent, useMessages } from "@earendil-works/pi-roam/v1/web";
import { TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	type CSSProperties,
	type MouseEvent,
	type ReactNode,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { useDestinationFlash } from "./destination.ts";
import { placePreview, RAIL_GUTTER, RAIL_INSET, RAIL_WIDTH } from "./geometry.ts";
import { useHistory } from "./history.ts";
import { Icon } from "./icons.tsx";
import { SentImages } from "./image-strip.tsx";
import { messages as texts } from "./messages.ts";
import { type Turn, turnIndexAt } from "./model.ts";
import styles from "./navigator.module.css";

type Props = { session: SessionId; conversation: ConversationKey; root: HTMLElement };
export function Navigator({ session, conversation, root }: Props) {
	const { t } = useMessages(texts);
	const history = useHistory(session, conversation);
	const link = useComponent(TranscriptEntryLink);
	const [scroller, setScroller] = useState<HTMLElement | null>(null);
	const [position, setPosition] = useState({ left: 0, top: 0, height: 0, width: 0 });
	const [active, setActive] = useState(0);
	const [hovered, setHovered] = useState<number | undefined>();
	const flash = useDestinationFlash(root);
	const [preview, setPreview] = useState<Turn | undefined>();
	const previewAnchor = useRef<HTMLAnchorElement | null>(null);
	const previewElement = useRef<HTMLElement | null>(null);
	const [previewPlacement, setPreviewPlacement] = useState({ top: 0, left: 0 });
	const [roomy, setRoomy] = useState(false);
	const [bookmarks, setBookmarks] = useState<Set<number>>(() => {
		try {
			const value: unknown = JSON.parse(localStorage.getItem(`conversation-nav:${session}:${conversation}`) ?? "[]");
			return new Set(Array.isArray(value) ? value.filter((id): id is number => Number.isSafeInteger(id)) : []);
		} catch {
			return new Set();
		}
	});
	const [storageError, setStorageError] = useState(false);
	const ticks = useRef<HTMLDivElement>(null);
	// A finger has no hover: its first tap on a line shows the message, the second goes to it.
	const touching = useRef(false);
	const tapped = useRef<number | undefined>(undefined);
	const previewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

	useEffect(() => {
		const find = () => setScroller(root.querySelector<HTMLElement>("[data-transcript-scroller]"));
		find();
		const observer = new MutationObserver(find);
		observer.observe(root, { childList: true, subtree: true });
		return () => observer.disconnect();
	}, [root]);
	useEffect(() => {
		if (!scroller) return;
		let frame = 0;
		const measure = () => {
			frame = 0;
			const r = scroller.getBoundingClientRect();
			const content = scroller.querySelector<HTMLElement>("[data-selectable]");
			// The rail never moves the chat: without room right of the text, its lines sit at the very edge.
			const column = content?.getBoundingClientRect();
			const textRight = column && column.right - (Number.parseFloat(getComputedStyle(content!).paddingRight) || 0);
			setRoomy(textRight !== undefined && r.left + scroller.clientWidth - textRight >= RAIL_GUTTER);
			setPosition((old) => {
				const next = { left: r.left, top: Math.max(8, r.top), height: r.height, width: scroller.clientWidth };
				return Object.keys(next).every((k) => next[k as keyof typeof next] === old[k as keyof typeof old])
					? old
					: next;
			});
			const anchors = [...scroller.querySelectorAll<HTMLElement>("[data-scroll-anchor^='entry:']")];
			let entry = 0;
			let distance = Infinity;
			for (const el of anchors) {
				const rect = el.getBoundingClientRect();
				if (rect.bottom < r.top || rect.top > r.bottom) continue;
				const d = Math.abs(rect.top - (r.top + Math.min(r.height * 0.3, 160)));
				if (d < distance) {
					distance = d;
					entry = Number(el.dataset.scrollAnchor?.slice(6));
				}
			}
			if (entry && history.turns.length) {
				setActive(history.turns[turnIndexAt(history.turns, entry)]!.id);
			}
		};
		const queue = () => {
			if (!frame) frame = requestAnimationFrame(measure);
		};
		const resize = new ResizeObserver(queue);
		resize.observe(scroller);
		resize.observe(root);
		const mutation = new MutationObserver(queue);
		mutation.observe(scroller, { childList: true, subtree: true });
		scroller.addEventListener("scroll", queue, { passive: true });
		window.addEventListener("resize", queue);
		window.addEventListener("scroll", queue, true);
		measure();
		return () => {
			resize.disconnect();
			mutation.disconnect();
			scroller.removeEventListener("scroll", queue);
			window.removeEventListener("resize", queue);
			window.removeEventListener("scroll", queue, true);
			cancelAnimationFrame(frame);
		};
	}, [scroller, root, history.turns]);

	// A tap anywhere else closes what a tap opened.
	useEffect(() => {
		if (!preview) {
			tapped.current = undefined;
			return;
		}
		const away = (event: PointerEvent) => {
			if (event.target instanceof Element && event.target.closest("[data-conversation-navigator]")) return;
			setPreview(undefined);
		};
		document.addEventListener("pointerdown", away);
		return () => document.removeEventListener("pointerdown", away);
	}, [preview]);
	useEffect(() => () => clearTimeout(previewTimer.current), []);

	function toggleBookmark(entry: number) {
		setBookmarks((old) => {
			const next = new Set(old);
			if (next.has(entry)) next.delete(entry);
			else next.add(entry);
			try {
				localStorage.setItem(`conversation-nav:${session}:${conversation}`, JSON.stringify([...next]));
				setStorageError(false);
			} catch {
				setStorageError(true);
			}
			return next;
		});
	}
	// Keep the line of the message on screen in view.
	// biome-ignore lint/correctness/useExhaustiveDependencies: run again when the active line or the layout changes
	useEffect(() => {
		const list = ticks.current;
		const tick = list?.querySelector<HTMLElement>("[data-active]");
		if (!list || !tick) return;
		const top = tick.offsetTop - list.offsetTop;
		if (top < list.scrollTop || top + tick.offsetHeight > list.scrollTop + list.clientHeight)
			list.scrollTop = top - list.clientHeight / 2;
	}, [active, history.turns, position]);
	useLayoutEffect(() => {
		const anchor = previewAnchor.current;
		const card = previewElement.current;
		if (!preview || !anchor || !card) return;
		if (position.height <= 0 || !history.turns.some((turn) => turn.id === preview.id)) {
			setPreview(undefined);
			return;
		}
		const place = () => {
			if (!anchor.isConnected) {
				setPreview(undefined);
				return;
			}
			const box = card.getBoundingClientRect();
			const next = placePreview(anchor.getBoundingClientRect(), box.width, box.height, {
				width: window.innerWidth,
				height: window.visualViewport?.height ?? window.innerHeight,
				top: window.visualViewport?.offsetTop ?? 0,
			});
			setPreviewPlacement((old) => (old.top === next.top && old.left === next.left ? old : next));
		};
		const observer = new ResizeObserver(place);
		observer.observe(card);
		observer.observe(anchor);
		observer.observe(root);
		window.addEventListener("resize", place);
		place();
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", place);
		};
	}, [preview, position, history.turns, root]);
	// Links retain Coding's native reveal behavior, including entries not mounted in its window.
	function entryLink(entry: number, children: (href: string) => ReactNode) {
		return (
			<TranscriptEntryLink
				key={entry}
				session={session}
				conversation={conversation}
				entry={entry as Parameters<typeof TranscriptEntryLink>[0]["entry"]}
			>
				{children}
			</TranscriptEntryLink>
		);
	}
	function jump(event: MouseEvent<HTMLAnchorElement>, entry: number) {
		if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) flash(entry);
	}
	function showPreview(turn: Turn, anchor: HTMLAnchorElement) {
		clearTimeout(previewTimer.current);
		previewAnchor.current = anchor;
		setPreview(turn);
	}
	function hidePreview() {
		// Lifting a finger "leaves" the line: what the tap showed stays.
		if (touching.current) return;
		previewTimer.current = setTimeout(() => setPreview(undefined), 160);
	}
	const visible =
		history.available &&
		Boolean(link) &&
		position.width > 0 &&
		position.height > 160 &&
		root.getClientRects().length > 0;
	const style = {
		"--nav-left": `${position.left + position.width - RAIL_WIDTH - (roomy ? RAIL_INSET : -11)}px`,
		"--nav-top": `${position.top + 8}px`,
		"--nav-height": `${Math.min(560, position.height - 48)}px`,
	} as CSSProperties;
	const pictures =
		history.available && scroller ? (
			<SentImages workspace={session} entries={history.entries} scroller={scroller} />
		) : null;
	if (!visible) return pictures;
	return (
		<div className={styles.scope} style={style} data-conversation-navigator="">
			{pictures}
			<nav
				className={styles.rail}
				aria-label={t("navigation")}
				onPointerOver={(event) => {
					touching.current = event.pointerType === "touch";
				}}
				onPointerLeave={() => {
					setHovered(undefined);
					hidePreview();
				}}
			>
				<div
					ref={ticks}
					className={styles.ticks}
					onScroll={() => setPreview(undefined)}
					onPointerLeave={() => {
						setHovered(undefined);
						hidePreview();
					}}
				>
					{history.turns.map((turn, index) =>
						entryLink(turn.id, (href) => (
							<a
								key={turn.id}
								href={href}
								className={styles.tick}
								data-active={turn.id === active ? "" : undefined}
								data-saved={bookmarks.has(turn.id) ? "" : undefined}
								aria-label={t("turnLabel", turn.number, turn.text.slice(0, 80))}
								aria-current={turn.id === active ? "step" : undefined}
								onFocus={(event) => {
									showPreview(turn, event.currentTarget);
									setHovered(index);
								}}
								onBlur={() => {
									hidePreview();
									setHovered(undefined);
								}}
								onPointerEnter={(event) => {
									showPreview(turn, event.currentTarget);
									setHovered(index);
								}}
								onClick={(event) => {
									// A click from the keyboard has no detail: it jumps at once.
									if (touching.current && event.detail > 0 && tapped.current !== turn.id) {
										event.preventDefault();
										tapped.current = turn.id;
										showPreview(turn, event.currentTarget);
										return;
									}
									jump(event, turn.id);
									setActive(turn.id);
									setPreview(undefined);
								}}
							>
								<span
									style={{
										transform: `scaleX(${hovered === undefined ? 1 : 1 + 1.1 * Math.exp(-((index - hovered) ** 2) / 2.88)})`,
									}}
								/>
							</a>
						)),
					)}
				</div>
			</nav>
			{preview && (
				<section
					ref={previewElement}
					className={styles.preview}
					data-touch={touching.current ? "" : undefined}
					style={previewPlacement}
					onPointerEnter={(event) => {
						touching.current = event.pointerType === "touch";
						clearTimeout(previewTimer.current);
					}}
					onPointerLeave={hidePreview}
					aria-label={t("preview")}
				>
					<div className={styles.previewMeta}>
						<span>{t("turn", preview.number)}</span>
						<time>{t("time", preview.time)}</time>
						<button
							type="button"
							className={styles.iconButton}
							data-saved={bookmarks.has(preview.id) ? "" : undefined}
							aria-label={bookmarks.has(preview.id) ? t("removeBookmark") : t("addBookmark")}
							aria-pressed={bookmarks.has(preview.id)}
							onClick={() => toggleBookmark(preview.id)}
						>
							<Icon name="bookmark" />
						</button>
					</div>
					{entryLink(preview.id, (href) => (
						<a
							className={styles.previewTitle}
							href={href}
							onClick={(event) => {
								jump(event, preview.id);
								setPreview(undefined);
							}}
						>
							{preview.text}
						</a>
					))}
					<p className={styles.previewReply}>{preview.reply || t("noReply")}</p>
					{storageError && <output>{t("bookmarkError")}</output>}
				</section>
			)}
		</div>
	);
}
