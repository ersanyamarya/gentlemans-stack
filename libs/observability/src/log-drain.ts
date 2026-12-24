import type { EvlogPlugin, WideEvent } from "evlog";
import { createOTLPDrain } from "evlog/otlp";
import type { ObservabilityConfig } from "./lib/config";
import { loadObservabilityConfig, UNKNOWN_SERVICE } from "./lib/config";
import { getTraceContext } from "./lib/trace-context";

const stampTrace = (event: WideEvent): void => {
	const trace = getTraceContext();
	if (trace) {
		event.spanId = trace.spanId;
		event.traceId = trace.traceId;
	}
};

/**
 * An evlog plugin that ships every wide event to the Collector as an OTLP log record and stamps it with the active span's
 * `traceId` and `spanId`, so a log line and its trace link to each other in Grafana. `undefined` when
 * `OTEL_SDK_DISABLED=true`, so callers can spread it into `plugins` unconditionally.
 */
export const createObservabilityLogPlugin = (config: ObservabilityConfig = loadObservabilityConfig()): EvlogPlugin | undefined => {
	if (!config.enabled) {
		return undefined;
	}
	const drain = createOTLPDrain({
		endpoint: config.otlpEndpoint,
		recordShape: "compact",
		// evlog would use its own `service` (the package name); the traces use this one, and Grafana joins them by it.
		...(config.serviceName === UNKNOWN_SERVICE ? {} : { serviceName: config.serviceName }),
		resourceAttributes: { "deployment.environment.name": config.deployEnv },
	});
	return {
		// evlog enriches request events only, so a plain `log.info()` (a job, a connector) gets its trace here. evlog calls
		// this before the logging call returns, so the caller's span is still the active one.
		drain: (context) => {
			for (const { event } of Array.isArray(context) ? context : [context]) {
				if (!event.traceId) {
					stampTrace(event);
				}
			}
			return drain(context);
		},
		// Runs before the drain, while the request's span is still the active one.
		enrich: ({ event }) => stampTrace(event),
		name: "observability",
	};
};
