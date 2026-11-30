// Called from each service's `src/instrument.ts`, which services build as a second esbuild entry and run with
// `node --require ./instrument.js main.js`, so the instrumentations patch http, undici, mongodb and ioredis before any of
// them is loaded. A function, not an import side effect: the service name is passed in, with no import-order hazard.
import { loadObservabilityConfig } from "./lib/config";
import { startObservability } from "./lib/create-sdk";

export const runInstrumentation = ({ serviceName }: { serviceName: string }) => {
	// The same process then runs main.js, whose log plugin reads the name back, so logs and traces share one `service.name`.
	process.env.OTEL_SERVICE_NAME ??= serviceName;
	const sdk = startObservability(loadObservabilityConfig(process.env, { serviceName }));

	// Flushes pending spans. The service's own graceful shutdown still decides when the process exits.
	process.once("SIGTERM", () => {
		sdk?.shutdown().catch(() => undefined);
	});
};
