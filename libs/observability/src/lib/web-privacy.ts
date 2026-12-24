import type { SpanProcessor } from "@opentelemetry/sdk-trace";
import { normalizeRoute } from "./http-spans";

// The input is attacker-influenced, so every pattern here must run in linear time: anchor it on a literal, bound a repeat
// that another part of the pattern could also match, and never start with an unbounded repeat.
const QUERY_OR_FRAGMENT = /[?#][\s\S]*$/u;
const USER_INFO = /\/\/[^\s/]*@/gu;
const WORD = /\S+/gu;
/** What may stay from a dropped query: a stack frame's `:line:column` and the punctuation that closes the URL. */
const URL_TAIL = /(?::\d{1,7}:\d{1,7})?[)\]"'>,;]{0,4}$/u;

const MASK = "[redacted]";
/** A quote around a key: plain, escaped (JSON inside JSON) or percent-encoded. */
const KEY_QUOTE = String.raw`(?:\\?["'\x60]|%22)?`;
/** A colon, unless it starts the `:line:column` of a frame such as `https://app.test/reset-password:10:5`. */
const COLON = String.raw`(?::(?!\d{1,7}:\d{1,7}(?:[\s),]|$))|%3A)`;
const EQUALS = "(?:={1,3}|%3D)";
const VALUE = [
	String.raw`\\"[^"\n]*"?`,
	String.raw`"(?:[^"\\\n]|\\.)*"?`,
	String.raw`'(?:[^'\\\n]|\\.)*'?`,
	String.raw`\x60(?:[^\x60\\\n]|\\.)*\x60?`,
	String.raw`[^\s&]+`,
].join("|");
const SECRET_KEY = "(?:token|passw(?:or)?d|passphrase|pwd|secret|credential|verifier|api[-_]?key|session[-_]?id)[\\w-]{0,20}";

/** These headers hold several words or pairs, so the rest of the line goes. */
const SECRET_HEADER = new RegExp(
	String.raw`(?<key>(?:authorization|cookies?)${KEY_QUOTE}[ \t]*(?:${COLON}|${EQUALS}))[^\n]*`,
	"giu"
);
const BEARER = /(?<key>bearer)(?:[ \t:="']|%20)+[^\s"',;)]+/giu;
/** Every JWT starts with the base64url of `{"`. The dots are not required, so a cut-off or encrypted one is caught too. */
const JWT = /eyJ[\w.-]{10,}/gu;
/** `code` and `otp` need an equals sign: `status code: 500` and `"code":"NOT_FOUND"` are what a report is for. */
const SECRET_PAIR = new RegExp(
	String.raw`(?<key>(?:${SECRET_KEY}${KEY_QUOTE}[ \t]*(?:${COLON}|${EQUALS})|(?:code|otp)${KEY_QUOTE}[ \t]*${EQUALS})[ \t]*)(?:${VALUE})`,
	"giu"
);
const REGEXP_SPECIAL = /[.*+?^${}()|[\]\\]/gu;

const MAX_MESSAGE_LENGTH = 200;
const MAX_STACK_BYTES = 8 * 1024;

/** Attributes that hold a URL; instrumentations write the full URL, query string included, into them. */
const URL_ATTRIBUTES = ["http.target", "http.url", "url.full"] as const;
/** Attributes that exist only to carry a query string or a fragment. */
const DROPPED_ATTRIBUTES = ["url.fragment", "url.query"] as const;

/** Removes credentials, the query string and the fragment from a URL: invite and reset links carry their token there. */
export const stripUrl = (url: string): string => url.replace(QUERY_OR_FRAGMENT, "").replace(USER_INFO, "//");

/** Strips a word that holds a URL, absolute or relative. The query runs to the next space, so a quote or `)` in it hides nothing. */
const stripUrlInWord = (word: string): string => {
	const slash = word.indexOf("/");
	if (slash === -1) {
		return word;
	}
	const path = word.slice(slash);
	const query = QUERY_OR_FRAGMENT.exec(path)?.[0] ?? "";
	// Stryker disable next-line all: URL_TAIL also matches the empty string, so the fallback for no match never runs
	const tail = query && (URL_TAIL.exec(query)?.[0] ?? "");
	return (word.slice(0, slash) + path.slice(0, path.length - query.length)).replace(USER_INFO, "//") + tail;
};

/** URLs go first: masking `token=` first would also swallow the `:line:column` after a query. */
const maskSecrets = (text: string): string =>
	text
		.replace(WORD, stripUrlInWord)
		.replace(SECRET_HEADER, `$<key> ${MASK}`)
		.replace(BEARER, `$<key> ${MASK}`)
		.replace(JWT, MASK)
		.replace(SECRET_PAIR, `$<key>${MASK}`);

/** Strips every URL in a free-text message (an error message), masks secrets, and only then cuts it to a safe length. */
export const sanitizeMessage = (message: string): string => maskSecrets(message).slice(0, MAX_MESSAGE_LENGTH);

/**
 * Same rules as `sanitizeMessage` for a stack trace. Frames keep their `:line:column`, which source maps need. A stack over
 * 8 KB (UTF-8) ends at the last whole line that fits; a first line that is longer than that is cut inside the line.
 */
export const sanitizeStack = (stack: string): string => {
	const text = maskSecrets(stack);
	const { read } = new TextEncoder().encodeInto(text, new Uint8Array(MAX_STACK_BYTES));
	if (read === text.length) {
		return text;
	}
	const lineEnd = text.lastIndexOf("\n", read);
	return text.slice(0, lineEnd > 0 ? lineEnd : read);
};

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
