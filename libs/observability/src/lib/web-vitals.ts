import type { Meter } from "@opentelemetry/api";
import type { Metric } from "web-vitals";
import { onCLS, onFCP, onINP, onLCP, onTTFB } from "web-vitals";

/** Core Web Vitals as OTel histograms. Attributes are the rating and navigation type only: no URL, no user data. */
export const recordWebVitals = (meter: Meter): void => {
	const histograms = {
		CLS: meter.createHistogram("browser.web_vital.cls", { description: "Cumulative Layout Shift", unit: "1" }),
		FCP: meter.createHistogram("browser.web_vital.fcp", { description: "First Contentful Paint", unit: "ms" }),
		INP: meter.createHistogram("browser.web_vital.inp", { description: "Interaction to Next Paint", unit: "ms" }),
		LCP: meter.createHistogram("browser.web_vital.lcp", { description: "Largest Contentful Paint", unit: "ms" }),
		TTFB: meter.createHistogram("browser.web_vital.ttfb", { description: "Time to First Byte", unit: "ms" }),
	};
	const record = ({ name, navigationType, rating, value }: Metric) => {
		histograms[name].record(value, { "web_vital.navigation_type": navigationType, "web_vital.rating": rating });
	};
	onCLS(record);
	onFCP(record);
	onINP(record);
	onLCP(record);
	onTTFB(record);
};
