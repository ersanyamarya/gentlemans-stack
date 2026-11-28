const BROWSERS: [RegExp, string][] = [
	[/Edg\//, "Edge"],
	[/Firefox\//, "Firefox"],
	[/Chrome\//, "Chrome"],
	[/Safari\//, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
	[/Windows/, "Windows"],
	[/iPhone|iPad/, "iOS"],
	[/Android/, "Android"],
	[/Mac OS X/, "macOS"],
	[/Linux/, "Linux"],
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
