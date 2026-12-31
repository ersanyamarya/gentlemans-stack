import { ConsentBanner, openConsentSettings } from "@gentlemans-stack/design-system";
import { Link } from "@tanstack/react-router";
import { applyClarityConsent, CLARITY_ID } from "../lib/clarity";

const STORAGE_KEY = "cookie-consent";
const ANALYTICS = "analytics";
const ITEMS = [
	{
		description: "Microsoft Clarity recognises your browser on your next page and your next visit.",
		id: ANALYTICS,
		title: "Analytics cookies",
	},
];

const handleChange = (accepted: string[]) => {
	if (CLARITY_ID) {
		applyClarityConsent(CLARITY_ID, accepted.includes(ANALYTICS));
	}
};
const handleOpenSettings = () => openConsentSettings(STORAGE_KEY);

export const CookieConsent = () =>
	CLARITY_ID ? (
		<ConsentBanner
			acceptAllLabel="Accept all"
			description={
				<>
					Microsoft Clarity shows us how this site is used. Without your consent it works without cookies.{" "}
					<Link className="text-foreground underline" to="/privacy">
						Read what it collects
					</Link>
					.
				</>
			}
			items={ITEMS}
			onChange={handleChange}
			rejectAllLabel="Reject all"
			saveSelectionLabel="Save selection"
			storageKey={STORAGE_KEY}
			title="Cookies on this site"
		/>
	) : null;

/** Opens the banner again. Absent without Clarity, when there is nothing to choose. */
export const CookieSettingsButton = ({ className }: { className?: string }) =>
	CLARITY_ID ? (
		<button className={className} onClick={handleOpenSettings} type="button">
			Cookie settings
		</button>
	) : null;
