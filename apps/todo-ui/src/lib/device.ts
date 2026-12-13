const BROWSERS: [RegExp, string][] = [
	[/Edg\//u, "Edge"],
	[/Firefox\//u, "Firefox"],
	[/Chrome\//u, "Chrome"],
	[/Safari\//u, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
	[/Windows/u, "Windows"],
	[/iPhone|iPad/u, "iOS"],
	[/Android/u, "Android"],
	[/Mac OS X/u, "macOS"],
	[/Linux/u, "Linux"],
];

const firstMatch = (table: [RegExp, string][], value: string) => table.find(([pattern]) => pattern.test(value))?.[1];

/** A short "Browser on System" label from a user agent string; falls back to a dash. */
export const describeDevice = (userAgent: string | null | undefined) => {
	if (!userAgent) {
		return "-";
	}
	const browser = firstMatch(BROWSERS, userAgent);
	const system = firstMatch(SYSTEMS, userAgent);
	return browser && system ? `${browser} · ${system}` : (browser ?? system ?? "-");
};
