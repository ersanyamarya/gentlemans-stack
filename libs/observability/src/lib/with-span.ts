import type { Attributes, Span } from "@opentelemetry/api";
import { SpanStatusCode, trace } from "@opentelemetry/api";

const TRACER_NAME = "@gentlemans-stack/observability";

/** Runs `fn` in a new active span. A throw is recorded on the span (exception event, error status) and rethrown; the span always ends. */
export const withSpan = <T>(name: string, attributes: Attributes, fn: (span: Span) => Promise<T> | T): Promise<T> =>
	trace.getTracer(TRACER_NAME).startActiveSpan(name, { attributes }, async (span) => {
		try {
			return await fn(span);
		} catch (error) {
			span.recordException(error instanceof Error ? error : new Error(String(error)));
			span.setStatus({ code: SpanStatusCode.ERROR });
			throw error;
		} finally {
			span.end();
		}
	});
