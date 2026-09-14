import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/connectors/mongodb-connector",
	root: import.meta.dirname,
	test: {
		coverage: {
			provider: "v8" as const,
			reportsDirectory: "./test-output/vitest/coverage",
		},
		environment: "node",
		globals: true,
		include: ["{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}"],
		name: "mongodb-connector",
		passWithNoTests: true,
		reporters: ["default"],
		watch: false,
	},
}));
