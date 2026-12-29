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
import { useForks } from "./forks.ts";
import { placePreview, RAIL_GUTTER, RAIL_INSET, RAIL_WIDTH } from "./geometry.ts";
import { useHistory } from "./history.ts";
import { useLabels } from "./labels.ts";
import { MarkDot, MarkLine, requestsByTurn } from "./marks.tsx";
import { messages as texts } from "./messages.ts";
import { forkedTurns, type Turn, turnIndexAt } from "./model.ts";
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
				// Only what shows of the chat's list: below the header, above the message box and a phone's keyboard.
				const seen = window.visualViewport;
				const top = Math.max(8, r.top, seen?.offsetTop ?? 0);
				const bottom = Math.min(r.bottom, seen ? seen.offsetTop + seen.height : window.innerHeight);
				const next = { left: r.left, top, height: Math.max(0, bottom - top), width: scroller.clientWidth };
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
		window.visualViewport?.addEventListener("resize", queue);
		window.visualViewport?.addEventListener("scroll", queue);
		measure();
		return () => {
			resize.disconnect();
			mutation.disconnect();
			scroller.removeEventListener("scroll", queue);
			window.removeEventListener("resize", queue);
			window.removeEventListener("scroll", queue, true);
			window.visualViewport?.removeEventListener("resize", queue);
			window.visualViewport?.removeEventListener("scroll", queue);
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
			if (event.target instanceof Element && event.target.closest("[data-session-outline]")) return;
			setPreview(undefined);
		};
		document.addEventListener("pointerdown", away);
		return () => document.removeEventListener("pointerdown", away);
	}, [preview]);
	useEffect(() => () => clearTimeout(previewTimer.current), []);

	// Keep the line of the message on screen in view.
	// biome-ignore lint/correctness/useExhaustiveDependencies: run again when the active line or the layout changes
	useEffect(() => {
		const list = ticks.current;
		const tick = list?.querySelector<HTMLElement>("[data-active]");
		// Not under an open card: its own scroll would close it.
		if (!list || !tick || preview) return;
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
			// Between the chat's header and its message box, as the lines.
			const next = placePreview(anchor.getBoundingClientRect(), box.width, box.height, {
				width: window.innerWidth,
				height: position.height + 8,
				top: position.top - 8,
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
	const requests = requestsByTurn(history.entries, history.turns);
	// Only the entries of this conversation: a label on another branch belongs to no line here.
	const labels = new Map<number, string[]>();
	const all = useLabels(session);
	if (all.length && history.turns.length) {
		const here = new Set<number>(history.entries.map((entry) => entry.id));
		for (const { entry, label } of all) {
			if (!here.has(entry)) continue;
			const turn = history.turns[turnIndexAt(history.turns, entry)]!.id;
			labels.set(turn, [...(labels.get(turn) ?? []), label]);
		}
	}
	const forked = forkedTurns(history.turns, history.entries, useForks(session));
	const visible =
		history.available &&
		Boolean(link) &&
		position.width > 0 &&
		position.height > 160 &&
		root.getClientRects().length > 0;
	const style = {
		"--nav-left": `${position.left + position.width - RAIL_WIDTH - (roomy ? RAIL_INSET : -5)}px`,
		"--nav-top": `${position.top + 8}px`,
		"--nav-height": `${Math.min(560, position.height - 48)}px`,
		"--nav-room": `${position.height}px`,
	} as CSSProperties;
	if (!visible) return null;
	return (
		<div className={styles.scope} style={style} data-session-outline="">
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
								// The line and its dots grow and move together.
								style={
									{
										"--tick-scale":
											hovered === undefined ? 1 : 1 + 1.1 * Math.exp(-((index - hovered) ** 2) / 2.88),
									} as CSSProperties
								}
								data-active={turn.id === active ? "" : undefined}
								data-fork={forked.has(turn.id) ? "" : undefined}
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
								<span />
								{labels.has(turn.id) && <i className={styles.labelDot} />}
								{requests.get(turn.id)?.map((request) => (
									<MarkDot key={request} request={request} />
								))}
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
					{labels.has(preview.id) && (
						<p className={styles.labels}>
							{labels.get(preview.id)!.map((label, i) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: two entries of a turn may carry one label
								<span key={i}>{label}</span>
							))}
						</p>
					)}
					{requests.get(preview.id)?.map((request) => (
						<MarkLine key={request} request={request} />
					))}
				</section>
			)}
		</div>
	);
}
