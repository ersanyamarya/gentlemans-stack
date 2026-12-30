import { defineConfig } from "vitest/config";
import rootPackage from "../../package.json" with { type: "json" };

export default defineConfig({
	cacheDir: "../../node_modules/.vite/apps/docs/test",
	define: { __STACK_VERSION__: JSON.stringify(rootPackage.version) },
	root: import.meta.dirname,
	test: {
		coverage: {
			enabled: true,
			exclude: ["**/*.d.ts", "**/*.spec.*", "**/*.stories.*", "**/*.gen.ts", "src/paraglide/**", "src/test-setup.ts"],
			include: ["src/**/*.{ts,tsx}"],
			provider: "v8" as const,
			reporter: ["text-summary"],
			// Below the usual 80 for now. Raise these when you add tests; never lower them.
			thresholds: { branches: 20, functions: 10, lines: 10, statements: 10 },
		},
		environment: "node",
		include: ["src/**/*.spec.ts"],
	},
});
