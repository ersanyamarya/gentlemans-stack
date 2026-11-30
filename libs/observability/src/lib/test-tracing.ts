import { context, trace } from "@opentelemetry/api";
import { InMemorySpanExporter, SimpleSpanProcessor, StackContextManager, TracerProvider } from "@opentelemetry/sdk-trace";

/** For specs only: registers an in-memory tracer globally and returns its exporter. Call once per spec file. */
export const setUpTestTracing = () => {
	const exporter = new InMemorySpanExporter();
	const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] });
	trace.setGlobalTracerProvider(provider);
	context.setGlobalContextManager(new StackContextManager().enable());
	return { exporter, provider };
};
