import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/libs/email",
	root: import.meta.dirname,
	test: {
		coverage: {
			provider: "v8" as const,
			reportsDirectory: "./test-output/vitest/coverage",
		},
		environment: "node",
		globals: true,
		include: ["{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}"],
		name: "email",
		reporters: ["default"],
		watch: false,
	},
}));
