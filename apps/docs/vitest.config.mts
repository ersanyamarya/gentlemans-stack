import { defineConfig } from "vitest/config";

export default defineConfig({
	cacheDir: "../../node_modules/.vite/apps/docs/test",
	root: import.meta.dirname,
	test: { environment: "node", include: ["src/**/*.spec.ts"] },
});
