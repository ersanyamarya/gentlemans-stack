import { trace } from "@opentelemetry/api";

export type TraceContext = { spanId: string; traceId: string };

/** Ids of the active span, or `undefined` when no span is active or no SDK runs. Audit events and log lines read this. */
export const getTraceContext = (): TraceContext | undefined => {
	const span = trace.getActiveSpan();
	if (!span) {
		return undefined;
	}
	const { spanId, traceId } = span.spanContext();
	return { spanId, traceId };
};
