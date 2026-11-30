import { SpanStatusCode, trace } from "@opentelemetry/api";
import { sanitizeMessage } from "./web-privacy";

/** Past this many reports a page stops recording, so one error loop cannot flood the Collector. */
export const MAX_ERRORS_PER_PAGE = 20;

const describe = (reason: unknown): { message: string; type: string } => {
	if (reason instanceof Error) {
		return { message: sanitizeMessage(reason.message), type: reason.name };
	}
	return { message: typeof reason === "string" ? sanitizeMessage(reason) : "", type: typeof reason };
};

/**
 * Reports uncaught errors and unhandled promise rejections as an `exception` event on a short `browser.error` span.
 * Only the error's type and message go out (URLs inside the message lose their query string): no stack, no page URL.
 * Returns the function that removes the listeners.
 */
export const listenForBrowserErrors = (): (() => void) => {
	const tracer = trace.getTracer("browser-errors");
	let reported = 0;
	const report = (kind: "error" | "unhandledrejection", reason: unknown) => {
		if (reported >= MAX_ERRORS_PER_PAGE) {
			return;
		}
		reported += 1;
		const { message, type } = describe(reason);
		const span = tracer.startSpan("browser.error", { attributes: { "error.kind": kind } });
		span.addEvent("exception", { "exception.message": message, "exception.type": type });
		span.setStatus({ code: SpanStatusCode.ERROR });
		span.end();
	};
	const onError = (event: ErrorEvent) => report("error", event.error ?? event.message);
	const onRejection = (event: PromiseRejectionEvent) => report("unhandledrejection", event.reason);
	window.addEventListener("error", onError);
	window.addEventListener("unhandledrejection", onRejection);
	return () => {
		window.removeEventListener("error", onError);
		window.removeEventListener("unhandledrejection", onRejection);
	};
};
