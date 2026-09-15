import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/libs/configuration",
	root: import.meta.dirname,
	test: {
		environment: "node",
		include: ["src/**/*.spec.ts"],
		name: "@gentlemans-stack/configuration",
		watch: false,
	},
}));
