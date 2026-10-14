import type { RateLimitProvider } from "./rate-limit-provider.js";

export type MemoryRateLimitProviderConfig = Readonly<{
	now: (() => number) | undefined;
}>;

type MemoryWindow = {
	count: number;
	resetAt: number;
};

/** Process-local windows: fine for tests and local development, not shared across instances. */
export const createMemoryRateLimitProvider = (config: MemoryRateLimitProviderConfig = { now: undefined }): RateLimitProvider => {
	const windows = new Map<string, MemoryWindow>();
	const now = config.now ?? Date.now;

	return {
		hit: (key, windowMs) =>
			Promise.resolve().then(() => {
				const current = now();
				const existing = windows.get(key);
				const window = existing && existing.resetAt > current ? existing : { count: 0, resetAt: current + windowMs };
				window.count += 1;
				windows.set(key, window);
				return { count: window.count, resetAt: window.resetAt };
			}),
	};
};
