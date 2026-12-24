export const DEFAULT_SAMPLE_RATIO = 0.1;

const TRAILING_SLASHES = /\/+$/u;

/** Development traces everything; elsewhere the given ratio (default 10%), clamped to 0..1, with a bad value meaning the default. */
export const resolveSampleRatio = ({ dev, ratio }: { dev: boolean; ratio?: number }): number => {
	if (dev) {
		return 1;
	}
	if (ratio === undefined || Number.isNaN(ratio)) {
		return DEFAULT_SAMPLE_RATIO;
	}
	return Math.min(1, Math.max(0, ratio));
};

/** The OTLP/HTTP signal URL for a Collector base URL such as `http://localhost:4318` (trailing slashes ignored). */
export const collectorSignalUrl = (collectorUrl: string, signal: "logs" | "metrics" | "traces"): string =>
	`${collectorUrl.replace(TRAILING_SLASHES, "")}/v1/${signal}`;
