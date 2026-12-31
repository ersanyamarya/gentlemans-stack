type Clarity = ((...args: unknown[]) => void) & { q?: unknown[][] };
type ClarityWindow = Window & { clarity?: Clarity };

const CLARITY_ID_PATTERN = /^[a-z0-9]{6,20}$/u;

/** Microsoft Clarity's project ID, or null when it is missing or malformed: then the site has no analytics at all. */
export const parseClarityId = (value: string | undefined) => {
	const id = value?.trim() ?? "";
	return CLARITY_ID_PATTERN.test(id) ? id : null;
};

/** Read at build time. Unset means no tag, no banner and no "Cookie settings" link. */
export const CLARITY_ID = parseClarityId(import.meta.env.VITE_CLARITY_ID);

/**
 * Tells Clarity whether it may use cookies, and loads its tag on the first call. The answer is queued before the tag loads and
 * Clarity replays it as it starts. Denied, it counts page by page with no cookies, and removes the ones it set before.
 */
export const applyClarityConsent = (id: string, accepted: boolean) => {
	const page = window as ClarityWindow;
	const isLoaded = Boolean(page.clarity);
	if (!page.clarity) {
		const queue: Clarity = (...args) => {
			queue.q = [...(queue.q ?? []), args];
		};
		page.clarity = queue;
	}
	page.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: accepted ? "granted" : "denied" });
	if (!isLoaded) {
		const script = document.createElement("script");
		script.async = true;
		script.src = `https://www.clarity.ms/tag/${id}`;
		document.head.append(script);
	}
};
