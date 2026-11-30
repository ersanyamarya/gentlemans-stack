// Light API: only `@opentelemetry/api`, a no-op until a service starts the SDK (`./instrument`). Safe to import anywhere.
export { createMetrics } from "./lib/metrics";
export { getTraceContext, type TraceContext } from "./lib/trace-context";
export { withSpan } from "./lib/with-span";
