import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/models/app-error-model",
	root: import.meta.dirname,
	test: {
		environment: "node",
		include: ["src/**/*.spec.ts"],
		name: "@gentlemans-stack/app-error-model",
		watch: false,
	},
}));
