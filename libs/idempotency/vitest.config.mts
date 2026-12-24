import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/libs/idempotency",
	root: import.meta.dirname,
	test: {
		coverage: {
			enabled: true,
			exclude: ["**/*.d.ts", "**/*.spec.*"],
			include: ["src/**/*.ts"],
			provider: "v8" as const,
			reporter: ["text-summary"],
			thresholds: { branches: 80, functions: 80, lines: 80, statements: 80 },
		},
		environment: "node",
		globals: true,
		include: ["{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}"],
		name: "idempotency",
		reporters: ["default"],
		watch: false,
	},
}));
