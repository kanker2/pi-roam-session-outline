import { formatTime } from "@earendil-works/pi-roam/v1";
import { outlinePlugin } from "./plugin.ts";

const DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" };
const time = (at: number) => (at ? formatTime(at, DATE) : "");
export const messages = outlinePlugin.messages({
	en: {
		navigation: "Conversation navigation",
		turnLabel: (n: number, text: string) => `Turn ${n}: ${text}`,
		preview: "Turn preview",
		turn: (n: number) => `Turn ${n}`,
		noReply: "No text reply yet",
		time,
	},
	"zh-Hans": {
		navigation: "会话导航",
		turnLabel: (n: number, text: string) => `第 ${n} 轮：${text}`,
		preview: "轮次预览",
		turn: (n: number) => `第 ${n} 轮`,
		noReply: "暂无文字回复",
		time,
	},
	de: {
		navigation: "Gesprächsnavigation",
		turnLabel: (n: number, text: string) => `Beitrag ${n}: ${text}`,
		preview: "Beitragsvorschau",
		turn: (n: number) => `Beitrag ${n}`,
		noReply: "Noch keine Textantwort",
		time,
	},
});
