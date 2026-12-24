import type { Meter } from "@opentelemetry/api";
import {
	AggregationTemporality,
	InMemoryMetricExporter,
	MeterProvider,
	PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import { describe, expect, it, vi } from "vitest";
import type { Metric } from "web-vitals";
import { onCLS } from "web-vitals";
import { recordWebVitals } from "./web-vitals";

vi.mock("web-vitals", () => ({ onCLS: vi.fn(), onFCP: vi.fn(), onINP: vi.fn(), onLCP: vi.fn(), onTTFB: vi.fn() }));

describe("recordWebVitals", () => {
	it("puts a good, a middling and a poor layout shift in different buckets", async () => {
		const exporter = new InMemoryMetricExporter(AggregationTemporality.DELTA);
		const provider = new MeterProvider({ readers: [new PeriodicExportingMetricReader({ exporter })] });
		recordWebVitals(provider.getMeter("browser") as Meter);
		const report = vi.mocked(onCLS).mock.calls[0]?.[0];

		for (const value of [0.08, 0.2, 0.4]) {
			report?.({ name: "CLS", navigationType: "navigate", rating: "good", value } as Metric as Parameters<typeof report>[0]);
		}
		await provider.forceFlush();

		const [cls] = exporter.getMetrics()[0]?.scopeMetrics[0]?.metrics ?? [];
		const value = cls?.dataPoints[0]?.value as { buckets: { counts: number[] } } | undefined;
		expect(cls?.descriptor.name).toBe("browser.web_vital.cls");
		expect(value?.buckets.counts.filter((count) => count > 0)).toEqual([1, 1, 1]);
		await provider.shutdown();
	});
});
