const IAM_SERVICE_URL = import.meta.env.VITE_IAM_SERVICE_URL ?? "http://localhost:33001";
const TODO_SERVICE_URL = import.meta.env.VITE_TODO_SERVICE_URL ?? "http://localhost:33002";

/** The local Collector (`pnpm infra:up`). Development uses it unless told otherwise; a production build needs the variable. */
const DEV_COLLECTOR_URL = "http://localhost:4318";

/**
 * Starts browser tracing, web vitals and error reporting once the page is live. `VITE_OTEL_COLLECTOR_URL` sets the Collector
 * (empty turns it off); when unset, development uses the local Collector and a production build sends nothing.
 * Loaded on demand so OpenTelemetry stays out of the server render and the first bundle. Only the two API origins get a
 * `traceparent` header.
 */
export const startBrowserObservability = async (): Promise<void> => {
	const collectorUrl = import.meta.env.VITE_OTEL_COLLECTOR_URL ?? (import.meta.env.DEV ? DEV_COLLECTOR_URL : undefined);
	// Unit tests render the real root route; they must not start exporters or wrap fetch.
	if (typeof window === "undefined" || import.meta.env.MODE === "test" || !collectorUrl) {
		return;
	}
	const { initWebObservability } = await import("@gentlemans-stack/observability/web");
	initWebObservability({
		apiOrigins: [IAM_SERVICE_URL, TODO_SERVICE_URL],
		collectorUrl,
		dev: import.meta.env.DEV,
		serviceName: "todo-ui",
		serviceVersion: import.meta.env.VITE_RELEASE,
	});
};
