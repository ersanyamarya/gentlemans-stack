import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/libs/contract-kit",
	root: import.meta.dirname,
	test: {
		environment: "node",
		include: ["src/**/*.spec.ts"],
		name: "@gentlemans-stack/contract-kit",
		watch: false,
	},
}));
