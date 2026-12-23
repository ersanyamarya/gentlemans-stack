import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/models/workspace-model",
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
		include: ["src/**/*.spec.ts"],
		name: "@gentlemans-stack/workspace-model",
		watch: false,
	},
}));
