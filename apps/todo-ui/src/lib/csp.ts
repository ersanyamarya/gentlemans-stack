/** One Content-Security-Policy per response. `nonce` is the router's per-request nonce; every inline script and style carries it. */
export const buildContentSecurityPolicy = ({
	connectOrigins,
	nonce,
}: {
	connectOrigins: readonly string[];
	nonce: string;
}): string =>
	[
		"default-src 'self'",
		// 'strict-dynamic' lets a nonced script load the app's chunks; the host list is ignored by browsers that support it.
		`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
		// Styles allow 'unsafe-inline' on purpose: React renders `style="..."` attributes, which cannot carry a nonce, and
		// sonner injects a <style> element at runtime. Styles cannot run code, so scripts stay the strict part.
		"style-src 'self' 'unsafe-inline'",
		"img-src 'self' data: https:",
		"font-src 'self'",
		`connect-src 'self' ${connectOrigins.join(" ")}`.trim(),
		"object-src 'none'",
		"base-uri 'none'",
		"form-action 'self'",
		"frame-ancestors 'none'",
	].join("; ");

/** The origin of a URL, or nothing when it is empty or not a URL (a disabled Collector is an empty string). */
export const originOf = (url: string | undefined): string[] => {
	if (!url) {
		return [];
	}
	try {
		return [new URL(url).origin];
	} catch {
		return [];
	}
};

/**
 * The response headers every page gets. The CSP is built per request; the rest are fixed. The dev server sends no CSP:
 * Vite's overlay and hot reload inject unnonced styles and use `eval`.
 */
export const securityHeaders = ({
	connectOrigins,
	dev,
	nonce,
}: {
	connectOrigins: readonly string[];
	dev: boolean;
	nonce: string;
}) => ({
	...(dev ? {} : { "Content-Security-Policy": buildContentSecurityPolicy({ connectOrigins, nonce }) }),
	"Permissions-Policy": "camera=(), geolocation=(), microphone=()",
	"Referrer-Policy": "strict-origin-when-cross-origin",
	"Strict-Transport-Security": "max-age=31536000; includeSubDomains",
	"X-Content-Type-Options": "nosniff",
});
