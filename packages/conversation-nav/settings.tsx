import { ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useId, useState } from "react";
import backgroundStyles from "./background.module.css";
import { useDesktopBackground } from "./background-device.ts";
import { BackgroundEditor } from "./background-editor.tsx";
import { messages } from "./messages.ts";
import styles from "./navigator.module.css";
import { PromptHistoryPreference } from "./preferences.ts";
import { ShortcutSettings } from "./shortcut-settings.tsx";

function GeneralSettings() {
	const { t } = useMessages(messages);
	const [recall, setRecall] = usePreference(PromptHistoryPreference);
	const action = useAction();
	const id = useId();
	return (
		<div className={styles.settings}>
			<div className={styles.historySetting}>
				<label htmlFor={`${id}-recall`}>
					<span>{t("historyToggle")}</span>
					<small>{t("historyToggleHint")}</small>
				</label>
				<input
					id={`${id}-recall`}
					type="checkbox"
					role="switch"
					aria-checked={recall}
					checked={recall}
					disabled={action.pending}
					onChange={(e) => {
						const value = e.target.checked;
						void action.run((ctx) => setRecall(value, ctx));
					}}
				/>
			</div>

			<ErrorLine text={action.error} />
			<ShortcutSettings />
		</div>
	);
}

export function SettingsEditor({ active = true }: { active?: boolean }) {
	const { t } = useMessages(messages);
	const desktop = useDesktopBackground();
	const [tab, setTab] = useState<"general" | "background">("general");
	const [visited, setVisited] = useState(false);
	const id = useId();
	const select = (value: "general" | "background") => {
		setTab(value);
		if (value === "background") setVisited(true);
	};
	return (
		<div className={backgroundStyles.settingsPage}>
			{desktop && (
				<div
					className={backgroundStyles.tabs}
					role="tablist"
					aria-label={t("settings")}
					onKeyDown={(event) => {
						if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
						event.preventDefault();
						const next =
							event.key === "Home"
								? "general"
								: event.key === "End"
									? "background"
									: tab === "general"
										? "background"
										: "general";
						select(next);
						event.currentTarget.querySelector<HTMLButtonElement>(`[data-bg-tab="${next}"]`)?.focus();
					}}
				>
					{(["general", "background"] as const).map((value) => (
						<button
							type="button"
							role="tab"
							key={value}
							data-bg-tab={value}
							id={`${id}-tab-${value}`}
							aria-selected={tab === value}
							aria-controls={`${id}-panel-${value}`}
							tabIndex={tab === value ? 0 : -1}
							onClick={() => select(value)}
						>
							{value === "general" ? t("settingsGeneral") : t("backgroundTitle")}
						</button>
					))}
				</div>
			)}
			<section
				role={desktop ? "tabpanel" : undefined}
				id={`${id}-panel-general`}
				aria-labelledby={desktop ? `${id}-tab-general` : undefined}
				hidden={desktop && tab !== "general"}
				className={backgroundStyles.settingsPanel}
			>
				<GeneralSettings />
			</section>
			{desktop && (
				<div
					role="tabpanel"
					id={`${id}-panel-background`}
					aria-labelledby={`${id}-tab-background`}
					hidden={tab !== "background"}
					className={backgroundStyles.settingsPanel}
				>
					{visited && <BackgroundEditor active={active && tab === "background"} />}
				</div>
			)}
		</div>
	);
}

export function NavigationPreferences() {
	return (
		<div className={styles.scope}>
			<SettingsEditor />
		</div>
	);
}
