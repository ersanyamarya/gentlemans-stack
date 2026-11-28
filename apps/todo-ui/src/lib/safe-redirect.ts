const DEFAULT_REDIRECT = "/dashboard";
const SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z\d+.-]*:/;

/**
 * Returns `value` only when it is a same-origin relative path; anything else (another origin, a protocol-relative
 * `//host`, a backslash trick, a scheme) becomes `/dashboard`. Keeps `?redirect=` from becoming an open redirect.
 */
export const toSafeRedirect = (value: string | undefined): string => {
	if (!value?.startsWith("/") || value.startsWith("//") || value.startsWith("/\\") || SCHEME_PATTERN.test(value)) {
		return DEFAULT_REDIRECT;
	}
	return value;
};
