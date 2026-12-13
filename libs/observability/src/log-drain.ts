import type { EvlogPlugin } from "evlog";
import { createOTLPDrain } from "evlog/otlp";
import type { ObservabilityConfig } from "./lib/config";
import { loadObservabilityConfig, UNKNOWN_SERVICE } from "./lib/config";
import { getTraceContext } from "./lib/trace-context";

/**
 * An evlog plugin that ships every wide event to the Collector as an OTLP log record and stamps it with the active span's
 * `traceId` and `spanId`, so a log line and its trace link to each other in Grafana. `undefined` when
 * `OTEL_SDK_DISABLED=true`, so callers can spread it into `plugins` unconditionally.
 */
export const createObservabilityLogPlugin = (config: ObservabilityConfig = loadObservabilityConfig()): EvlogPlugin | undefined => {
	if (!config.enabled) {
		return undefined;
	}
	return {
		drain: createOTLPDrain({
			endpoint: config.otlpEndpoint,
			recordShape: "compact",
			// evlog would use its own `service` (the package name); the traces use this one, and Grafana joins them by it.
			...(config.serviceName === UNKNOWN_SERVICE ? {} : { serviceName: config.serviceName }),
			resourceAttributes: { "deployment.environment.name": config.deployEnv },
		}),
		// Runs before the drain, while the request's span is still the active one.
		enrich: ({ event }) => {
			const trace = getTraceContext();
			if (trace) {
				event.spanId = trace.spanId;
				event.traceId = trace.traceId;
			}
		},
		name: "observability",
	};
};
