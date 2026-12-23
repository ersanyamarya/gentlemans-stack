import { fileURLToPath } from "node:url";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
	cacheDir: "../../node_modules/.vite/apps/todo-ui/test",
	plugins: [viteReact()],
	resolve: {
		// The design system imports itself through `@/`; keep this in step with vite.config.mts.
		alias: { "@": fileURLToPath(new URL("../../ui-libs/design-system/src", import.meta.url)) },
	},
	root: import.meta.dirname,
	test: {
		coverage: {
			enabled: true,
			exclude: ["**/*.d.ts", "**/*.spec.*", "**/*.stories.*", "**/*.gen.ts", "src/paraglide/**", "src/test-setup.ts"],
			include: ["src/**/*.{ts,tsx}"],
			provider: "v8" as const,
			reporter: ["text-summary"],
			// Below the usual 80 for now. Raise these when you add tests; never lower them.
			thresholds: { branches: 55, functions: 60, lines: 70, statements: 70 },
		},
		environment: "jsdom",
		// Node 25+ defines its own `localStorage`, which shadows jsdom's and is undefined without --localstorage-file.
		execArgv: ["--no-experimental-webstorage"],
		include: ["src/**/*.spec.ts", "src/**/*.spec.tsx"],
		setupFiles: ["./src/test-setup.ts"],
	},
});
