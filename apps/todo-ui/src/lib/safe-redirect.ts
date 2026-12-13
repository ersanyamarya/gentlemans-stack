const DEFAULT_REDIRECT = "/dashboard";
const ORIGIN = "http://placeholder.invalid";
// Control characters (tab, newline, ...) are stripped by URL parsers, so "/\t/evil.example" would become "//evil.example".
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching control characters is the point
const CONTROL_PATTERN = /[\u0000-\u001f\u007f\\]/u;

/**
 * Returns `value` only when it is a same-origin relative path; anything else (another origin, a protocol-relative
 * `//host`, a backslash or control-character trick) becomes `/dashboard`. Keeps `?redirect=` from becoming an open redirect.
 */
export const toSafeRedirect = (value: string | undefined): string => {
	if (!value?.startsWith("/") || value.startsWith("//") || CONTROL_PATTERN.test(value)) {
		return DEFAULT_REDIRECT;
	}
	try {
		return new URL(value, ORIGIN).origin === ORIGIN ? value : DEFAULT_REDIRECT;
	} catch {
		return DEFAULT_REDIRECT;
	}
};
