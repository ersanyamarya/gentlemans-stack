import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/libs/server-setup",
	root: import.meta.dirname,
	test: {
		coverage: {
			enabled: true,
			exclude: ["**/*.d.ts", "**/*.spec.*"],
			include: ["src/**/*.ts"],
			provider: "v8" as const,
			reporter: ["text-summary"],
			// Below the usual 80 for now. Raise these when you add tests; never lower them.
			thresholds: { branches: 65, functions: 75, lines: 80, statements: 80 },
		},
		environment: "node",
		include: ["src/**/*.spec.ts"],
		name: "@gentlemans-stack/server-setup",
		watch: false,
	},
}));
