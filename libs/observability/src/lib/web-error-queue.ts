/**
 * Holds browser errors until OpenTelemetry has loaded. It imports nothing, so an app can inline the script in `<head>` and
 * report from its router without pulling the SDK into the first bundle.
 */

/** Past this many reports a page stops recording, so one error loop cannot flood the Collector. */
export const MAX_ERRORS_PER_PAGE = 20;

export type BrowserErrorKind = "error" | "render" | "unhandledrejection";

export type BrowserErrorEntry = { kind: BrowserErrorKind; reason: unknown };

export type BrowserErrorQueue = {
	items: BrowserErrorEntry[];
	/** True once the inline script listens on `window`, so the reporter does not listen a second time. */
	listening?: boolean;
	/** Set by the reporter; from then on an error goes straight to it. */
	sink?: (entry: BrowserErrorEntry) => void;
};

const QUEUE_KEY = "__browserErrors";

type QueueHost = { [QUEUE_KEY]?: BrowserErrorQueue };

export const getBrowserErrorQueue = (): BrowserErrorQueue => {
	const host = window as unknown as QueueHost;
	host[QUEUE_KEY] ??= { items: [] };
	return host[QUEUE_KEY];
};

/** Reports an error the page caught itself, such as a render error. Does nothing on the server. */
export const reportBrowserError = (reason: unknown, { kind }: { kind: BrowserErrorKind }): void => {
	if (typeof window === "undefined") {
		return;
	}
	const queue = getBrowserErrorQueue();
	if (queue.sink) {
		queue.sink({ kind, reason });
	} else if (queue.items.length < MAX_ERRORS_PER_PAGE) {
		queue.items.push({ kind, reason });
	}
};

/** A fixed inline script, never built from user input: it records errors thrown before any module has run. */
export const ERROR_QUEUE_SCRIPT = `(function(){var q=window.${QUEUE_KEY}||(window.${QUEUE_KEY}={items:[]});if(q.listening)return;q.listening=true;function add(kind,reason){if(q.sink)q.sink({kind:kind,reason:reason});else if(q.items.length<${MAX_ERRORS_PER_PAGE})q.items.push({kind:kind,reason:reason})}window.addEventListener("error",function(e){add("error",e.error==null?e.message:e.error)});window.addEventListener("unhandledrejection",function(e){add("unhandledrejection",e.reason)})})()`;
