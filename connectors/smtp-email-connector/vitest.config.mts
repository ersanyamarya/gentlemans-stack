import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/connectors/smtp-email-connector",
	root: import.meta.dirname,
	test: {
		coverage: {
			enabled: true,
			exclude: ["**/*.d.ts", "**/*.spec.*"],
			include: ["src/**/*.ts"],
			provider: "v8" as const,
			reporter: ["text-summary"],
			// Below the usual 80 for now. Raise these when you add tests; never lower them.
			thresholds: { branches: 70, functions: 80, lines: 80, statements: 80 },
		},
		environment: "node",
		globals: true,
		include: ["{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}"],
		name: "smtp-email-connector",
		passWithNoTests: true,
		reporters: ["default"],
		watch: false,
	},
}));
