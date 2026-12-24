import { context, logs, metrics, propagation, trace } from "@opentelemetry/api";
import { DocumentLoadInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/document-load";
import { FetchInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/fetch";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { AggregationTemporalityPreference, OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs";
import { MeterProvider, PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import {
	BatchSpanProcessor,
	ParentBasedSampler,
	StackContextManager,
	TraceIdRatioBasedSampler,
	TracerProvider,
} from "@opentelemetry/sdk-trace";
import { collectorSignalUrl, resolveSampleRatio } from "./lib/web-config";
import { listenForBrowserErrors } from "./lib/web-errors";
import { createOriginMatchers, createRedactingSpanProcessor, stripUrl } from "./lib/web-privacy";
import { recordWebVitals } from "./lib/web-vitals";

export type WebObservabilityOptions = {
	/** Origins of the services the page calls (`https://api.example.com`). Only these, and the page's own origin, get a `traceparent` header. */
	apiOrigins: readonly string[];
	/** OTLP/HTTP base URL of the Collector (`http://localhost:4318`). Unset or empty turns observability off. */
	collectorUrl?: string;
	/** Samples every trace (and ignores `sampleRatio`) while developing. */
	dev?: boolean;
	/** Share of traces to keep outside development, 0 to 1. Default 0.1. */
	sampleRatio?: number;
	serviceName: string;
	serviceVersion?: string;
};

const METRIC_EXPORT_INTERVAL_MS = 15_000;
const BROWSER_SPAN_FLUSH_MS = 1000;

let started: { shutdown: () => Promise<void> } | undefined;

/**
 * Browser tracing, Core Web Vitals and uncaught-error reporting to the Collector. It never runs on the server (no
 * `window`), starts at most once, and does nothing without `collectorUrl`. The browser holds no credentials: the
 * Collector's HTTP receiver is public, so it limits CORS origins and strips URL query strings again on its side.
 *
 * Privacy rules (unit-tested in `lib/web-privacy.spec.ts`): `traceparent` goes only to `apiOrigins`; every URL
 * attribute loses its query string, fragment and credentials before export; form and input values are never read.
 */
export const initWebObservability = ({
	apiOrigins,
	collectorUrl,
	dev = false,
	sampleRatio,
	serviceName,
	serviceVersion,
}: WebObservabilityOptions): { shutdown: () => Promise<void> } | undefined => {
	if (typeof window === "undefined" || !collectorUrl || started) {
		return started;
	}
	// Anchored like the API matchers; an unparsable URL yields none, so a bad setting turns the SDK off before anything is registered.
	const collectorMatchers = createOriginMatchers([collectorUrl]);
	if (collectorMatchers.length === 0) {
		return undefined;
	}
	const resource = resourceFromAttributes({
		"service.name": serviceName,
		...(serviceVersion ? { "service.version": serviceVersion } : {}),
	});

	const tracerProvider = new TracerProvider({
		resource,
		sampler: new ParentBasedSampler({ root: new TraceIdRatioBasedSampler(resolveSampleRatio({ dev, ratio: sampleRatio })) }),
		spanProcessors: [
			createRedactingSpanProcessor(),
			// Flushed every second, not the default five: a tab closed in between loses the buffered spans, and the server spans
			// they parent are then left without a root.
			new BatchSpanProcessor({
				exporter: new OTLPTraceExporter({ url: collectorSignalUrl(collectorUrl, "traces") }),
				scheduledDelayMillis: BROWSER_SPAN_FLUSH_MS,
			}),
		],
	});
	trace.setGlobalTracerProvider(tracerProvider);
	context.setGlobalContextManager(new StackContextManager().enable());
	propagation.setGlobalPropagator(new W3CTraceContextPropagator());

	// Errors go out as log records: trace sampling drops most spans, and no error may be dropped with them.
	const loggerProvider = new LoggerProvider({
		processors: [
			new BatchLogRecordProcessor({
				exporter: new OTLPLogExporter({ url: collectorSignalUrl(collectorUrl, "logs") }),
				scheduledDelayMillis: BROWSER_SPAN_FLUSH_MS,
			}),
		],
		resource,
	});
	logs.setGlobalLoggerProvider(loggerProvider);

	const meterProvider = new MeterProvider({
		readers: [
			new PeriodicExportingMetricReader({
				exporter: new OTLPMetricExporter({
					// Each page load would restart a running total at zero, so send only what is new; the Collector adds it up.
					temporalityPreference: AggregationTemporalityPreference.DELTA,
					url: collectorSignalUrl(collectorUrl, "metrics"),
				}),
				exportIntervalMillis: METRIC_EXPORT_INTERVAL_MS,
			}),
		],
		resource,
	});
	metrics.setGlobalMeterProvider(meterProvider);
	recordWebVitals(meterProvider.getMeter("browser"));
	// Web vitals often arrive only when the page is hidden, and the spans of the last requests are still queued; push both
	// before the tab can go away, or a server span is left with a parent that never arrives. Leaving a page fires `pagehide`
	// first, and INP and CLS are recorded only on the `visibilitychange` after it. Metrics flushed on `pagehide` would go out
	// without them, and the browser then has no time for a second flush.
	const flush = () => {
		tracerProvider.forceFlush().catch(() => undefined);
		loggerProvider.forceFlush().catch(() => undefined);
	};
	const flushOnHide = () => {
		if (document.visibilityState === "hidden") {
			meterProvider.forceFlush().catch(() => undefined);
			flush();
		}
	};
	document.addEventListener("visibilitychange", flushOnHide);
	window.addEventListener("pagehide", flush);

	// Errors rarely happen inside a span, so the latest request's trace id is kept for them. The hook runs for unsampled
	// requests too. The app's Content-Security-Policy lets it fetch only itself, the APIs and the Collector (ignored here).
	let lastTraceId: string | undefined;

	// They use the global tracer provider and propagator registered above.
	const instrumentations = [
		new DocumentLoadInstrumentation(),
		new FetchInstrumentation({
			// Never trace the exporter's own requests.
			ignoreUrls: collectorMatchers,
			propagateTraceHeaderCorsUrls: createOriginMatchers(apiOrigins),
			requestHook: (span) => {
				lastTraceId = span.spanContext().traceId;
			},
			sanitizeUrl: stripUrl,
		}),
	];
	for (const instrumentation of instrumentations) {
		instrumentation.enable();
	}
	const stopErrors = listenForBrowserErrors({ getLastTraceId: () => lastTraceId });

	started = {
		shutdown: async () => {
			stopErrors();
			for (const instrumentation of instrumentations) {
				instrumentation.disable();
			}
			document.removeEventListener("visibilitychange", flushOnHide);
			window.removeEventListener("pagehide", flush);
			await Promise.all([tracerProvider.shutdown(), meterProvider.shutdown(), loggerProvider.shutdown()]);
			logs.disable();
			started = undefined;
		},
	};
	return started;
};
