import { createRequire } from "node:module";
import { resolve } from "node:path";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { IORedisInstrumentation } from "@opentelemetry/instrumentation-ioredis";
import { MongoDBInstrumentation } from "@opentelemetry/instrumentation-mongodb";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { startNodeSdk } from "@opentelemetry/sdk-node";
import { ORPCInstrumentation } from "@orpc/otel";
import type { ObservabilityConfig } from "./config";
import { describeServerSpan, isCollectorRequest, isNoiseRequest } from "./http-spans";

/**
 * ioredis is patched by hooking `require`. An ES module that imports it, as the installed stack packages do, skips that hook and
 * records no spans, so it is loaded once by `require` here, which patches the copy everything shares. Resolved from the entry
 * script, so it is the service's copy; a service without ioredis has nothing to patch.
 */
const patchIoredis = () => {
	try {
		createRequire(resolve(process.argv[1] ?? "index.js"))("ioredis");
	} catch {
		// Not installed.
	}
};

/**
 * Starts the Node SDK, or returns `undefined` when disabled. Exporters, sampler and propagators come from the standard
 * `OTEL_*` variables (OTLP over HTTP by default). Instrumentations are listed explicitly, never through
 * `auto-instrumentations-node`: the bundle's dependency sync only sees modules that appear as real requires.
 * oRPC's own spans (route, validation, middleware, handler) come from `@orpc/otel`.
 * Mongo uses the driver instrumentation only; mongoose and Better Auth both end in the driver, so a mongoose one duplicates spans.
 */
export const startObservability = (config: ObservabilityConfig): { shutdown: () => Promise<void> } | undefined => {
	if (!config.enabled) {
		return;
	}
	process.env.OTEL_EXPORTER_OTLP_ENDPOINT ??= config.otlpEndpoint;
	const orpc = new ORPCInstrumentation();
	const sdk = startNodeSdk({
		instrumentations: [
			new HttpInstrumentation({
				ignoreIncomingRequestHook: (request) => isNoiseRequest({ method: request.method, url: request.url }),
				ignoreOutgoingRequestHook: (request) => isCollectorRequest({ path: request.path }),
				// The default name is the bare method (`POST`); the route says which request it was.
				requestHook: (span, request) => {
					if ("method" in request && "url" in request && request.url !== undefined) {
						describeServerSpan(span, { method: request.method, url: request.url });
					}
				},
			}),
			new UndiciInstrumentation({ ignoreRequestHook: (request) => isCollectorRequest({ path: request.path }) }),
			new MongoDBInstrumentation(),
			orpc,
			new IORedisInstrumentation(),
		],
		resourceAttributes: {
			"deployment.environment.name": config.deployEnv,
			"service.name": config.serviceName,
			"service.version": config.serviceVersion,
		},
	});
	// `@orpc/otel` is loaded as ESM, so it holds its own copy of `@opentelemetry/api`: a tracer it fetched before the SDK registered
	// its provider would stay a no-op. Enabling it again now makes it fetch a tracer from the registered provider.
	orpc.enable();
	patchIoredis();
	return sdk;
};
