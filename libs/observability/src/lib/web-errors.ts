import { logs, SeverityNumber } from "@opentelemetry/api";
import { normalizeRoute } from "./http-spans";
import type { BrowserErrorEntry } from "./web-error-queue";
import { getBrowserErrorQueue, MAX_ERRORS_PER_PAGE } from "./web-error-queue";
import { sanitizeMessage, sanitizeStack } from "./web-privacy";

export { MAX_ERRORS_PER_PAGE } from "./web-error-queue";

/** A wrapped error is often less useful than what it wraps; this many causes is enough, and it ends a cycle. */
const MAX_CAUSES = 3;

// Firefox and Safari leave the name and message out of `stack`.
const stackOf = ({ message, name, stack }: Error): string => {
	const header = message ? `${name}: ${message}` : name;
	return stack?.includes(header) ? stack : [header, stack].filter(Boolean).join("\n");
};

const stackTraceOf = (error: Error): string => {
	const parts = [stackOf(error)];
	for (let { cause } = error; cause instanceof Error && parts.length <= MAX_CAUSES; { cause } = cause) {
		parts.push(`Caused by: ${stackOf(cause)}`);
	}
	// The whole text goes in: cutting it first could split a secret so that it is no longer recognized.
	return sanitizeStack(parts.join("\n"));
};

const describe = (reason: unknown): { message: string; stack?: string; type: string } => {
	if (reason instanceof Error) {
		return {
			message: sanitizeMessage(reason.message),
			...(reason.stack ? { stack: stackTraceOf(reason) } : {}),
			type: sanitizeMessage(reason.name),
		};
	}
	return { message: typeof reason === "string" ? sanitizeMessage(reason) : "", type: typeof reason };
};

/**
 * Sends browser errors as `exception` log records, which trace sampling never drops: first the ones queued before
 * OpenTelemetry loaded, then every new one. A record holds the type, message, stack and page path, with secrets removed.
 * `getLastTraceId` names the latest API request. Call it after the global logger provider is set.
 * Returns the function that stops reporting.
 */
export const listenForBrowserErrors = ({ getLastTraceId }: { getLastTraceId?: () => string | undefined } = {}): (() => void) => {
	const logger = logs.getLogger("browser-errors");
	const queue = getBrowserErrorQueue();
	// A render error reaches the router hook and, in development, `window` too.
	const seen = new WeakSet<object>();
	let reported = 0;
	const report = ({ kind, reason }: BrowserErrorEntry) => {
		if (typeof reason === "object" && reason !== null) {
			if (seen.has(reason)) {
				return;
			}
			seen.add(reason);
		}
		if (reported >= MAX_ERRORS_PER_PAGE) {
			return;
		}
		reported += 1;
		const { message, stack, type } = describe(reason);
		const lastTraceId = getLastTraceId?.();
		logger.emit({
			attributes: {
				// The latest request, not necessarily the cause. It finds the service's log line even when no trace was kept.
				...(lastTraceId ? { "browser.last_trace_id": lastTraceId } : {}),
				"error.kind": kind,
				"exception.message": message,
				...(stack ? { "exception.stacktrace": stack } : {}),
				"exception.type": type,
				// Ids in the path become `:id`. No query or fragment: a reset link carries its token there.
				"url.path": normalizeRoute(window.location.pathname),
			},
			body: message ? `${type}: ${message}` : type,
			eventName: "exception",
			severityNumber: SeverityNumber.ERROR,
			severityText: "ERROR",
		});
	};
	const onError = (event: ErrorEvent) => report({ kind: "error", reason: event.error ?? event.message });
	const onRejection = (event: PromiseRejectionEvent) => report({ kind: "unhandledrejection", reason: event.reason });
	// The inline script already listens when the app includes it.
	if (!queue.listening) {
		window.addEventListener("error", onError);
		window.addEventListener("unhandledrejection", onRejection);
	}
	queue.sink = report;
	for (const entry of queue.items.splice(0)) {
		report(entry);
	}
	return () => {
		queue.sink = undefined;
		window.removeEventListener("error", onError);
		window.removeEventListener("unhandledrejection", onRejection);
	};
};
