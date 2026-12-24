import { logs, SeverityNumber } from "@opentelemetry/api";
import type { BrowserErrorEntry } from "./web-error-queue";
import { getBrowserErrorQueue, MAX_ERRORS_PER_PAGE } from "./web-error-queue";
import { sanitizeMessage } from "./web-privacy";

export { MAX_ERRORS_PER_PAGE } from "./web-error-queue";

const describe = (reason: unknown): { message: string; type: string } => {
	if (reason instanceof Error) {
		return { message: sanitizeMessage(reason.message), type: reason.name };
	}
	return { message: typeof reason === "string" ? sanitizeMessage(reason) : "", type: typeof reason };
};

/**
 * Sends browser errors as `exception` log records, which trace sampling never drops: first the ones queued before
 * OpenTelemetry loaded, then every new one. Only the error's type and message go out (URLs inside the message lose their
 * query string): no stack, no page URL. Call it after the global logger provider is set.
 * Returns the function that stops reporting.
 */
export const listenForBrowserErrors = (): (() => void) => {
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
		const { message, type } = describe(reason);
		logger.emit({
			attributes: { "error.kind": kind, "exception.message": message, "exception.type": type },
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
