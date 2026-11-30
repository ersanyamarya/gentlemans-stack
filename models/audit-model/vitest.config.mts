import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/models/audit-model",
	root: import.meta.dirname,
	test: {
		environment: "node",
		include: ["src/**/*.spec.ts"],
		name: "@gentlemans-stack/audit-model",
		watch: false,
	},
}));
