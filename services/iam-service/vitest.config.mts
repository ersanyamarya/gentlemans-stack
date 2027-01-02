import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/services/iam-service",
	root: import.meta.dirname,
	test: {
		coverage: {
			enabled: true,
			exclude: [
				"**/*.d.ts",
				"**/*.spec.*",
				"vite.config.mts",
				"src/main.ts",
				"src/migrate.ts",
				"src/purge-accounts.ts",
				"src/lib/config/**",
			],
			include: ["src/**/*.ts"],
			provider: "v8" as const,
			reporter: ["text-summary"],
			thresholds: { branches: 80, functions: 80, lines: 80, statements: 80 },
		},
		environment: "node",
		globalSetup: ["__tests__/support/firebase-emulator.ts"],
		globals: true,
		include: ["{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}", "__tests__/**/*.spec.ts"],
		name: "iam-service",
		reporters: ["default"],
		watch: false,
	},
}));
