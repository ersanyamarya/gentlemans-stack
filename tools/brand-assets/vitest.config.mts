import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/tools/brand-assets",
	root: import.meta.dirname,
	test: {
		coverage: {
			enabled: true,
			exclude: ["**/*.d.ts", "**/*.spec.*"],
			include: ["lib/**/*.ts"],
			provider: "v8" as const,
			reporter: ["text-summary"],
			// Below the usual 80 for now. Raise these when you add tests; never lower them.
			thresholds: { branches: 45, functions: 60, lines: 60, statements: 60 },
		},
		environment: "node",
		include: ["lib/**/*.spec.ts"],
		name: "@gentlemans-stack/brand-assets",
		watch: false,
	},
}));
