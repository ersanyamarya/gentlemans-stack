import type { SpanProcessor } from "@opentelemetry/sdk-trace";
import { normalizeRoute } from "./http-spans";

const QUERY_OR_FRAGMENT = /[?#].*$/u;
const URL_USER_INFO = /^(?<scheme>[a-z][a-z0-9+.-]*:\/\/)[^/@]*@/iu;
const URL_IN_TEXT = /[a-z][a-z0-9+.-]*:\/\/[^\s"'<>)]+/giu;
const REGEXP_SPECIAL = /[.*+?^${}()|[\]\\]/gu;

const MAX_MESSAGE_LENGTH = 200;

/** Attributes that hold a URL; instrumentations write the full URL, query string included, into them. */
const URL_ATTRIBUTES = ["http.target", "http.url", "url.full"] as const;
/** Attributes that exist only to carry a query string or a fragment. */
const DROPPED_ATTRIBUTES = ["url.fragment", "url.query"] as const;

/** Removes credentials, the query string and the fragment from a URL: invite and reset links carry their token there. */
export const stripUrl = (url: string): string => url.replace(QUERY_OR_FRAGMENT, "").replace(URL_USER_INFO, "$1");

/** Cuts a free-text message (an error message) to a safe length and strips every URL inside it. */
export const sanitizeMessage = (message: string): string =>
	message.replace(URL_IN_TEXT, (url) => stripUrl(url)).slice(0, MAX_MESSAGE_LENGTH);

/**
 * One anchored matcher per API origin, for `propagateTraceHeaderCorsUrls`. A bare string there is compared with
 * the whole URL and a loose pattern would also match `https://api.example.com.evil.test`, so each matcher requires the
 * origin to be followed by a path, a query, a fragment or the end of the URL. Entries that are not a valid origin are
 * skipped: sending no `traceparent` is the safe failure.
 */
export const createOriginMatchers = (origins: readonly string[]): RegExp[] =>
	origins.flatMap((value) => {
		try {
			const { origin } = new URL(value);
			return origin === "null" ? [] : [new RegExp(`^${origin.replace(REGEXP_SPECIAL, "\\$&")}(?:[/?#]|$)`, "u")];
		} catch {
			return [];
		}
	});

/**
 * Names fetch spans after the route and rewrites URL attributes just before a span ends (`onEnding` still has a writable span), so every instrumentation
 * (fetch, document load, resource timing) is covered and nothing with a query string or fragment reaches the exporter.
 */
export const createRedactingSpanProcessor = (): SpanProcessor => ({
	forceFlush: () => Promise.resolve(),
	onEnd: () => undefined,
	onEnding: (span) => {
		// Fetch names its span with the bare method (`POST`); the route says which request it was.
		const method = span.attributes["http.request.method"];
		const url = span.attributes["url.full"];
		if (typeof method === "string" && typeof url === "string") {
			span.updateName(`${method} ${normalizeRoute(URL.canParse(url) ? new URL(url).pathname : url)}`);
		}
		for (const key of URL_ATTRIBUTES) {
			const value = span.attributes[key];
			if (typeof value === "string") {
				span.setAttribute(key, stripUrl(value));
			}
		}
		for (const key of DROPPED_ATTRIBUTES) {
			if (key in span.attributes) {
				span.setAttribute(key, "");
			}
		}
	},
	onStart: () => undefined,
	shutdown: () => Promise.resolve(),
});
