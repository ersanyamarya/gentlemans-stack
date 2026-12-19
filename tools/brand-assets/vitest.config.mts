import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/tools/brand-assets",
	root: import.meta.dirname,
	test: {
		environment: "node",
		include: ["lib/**/*.spec.ts"],
		name: "@gentlemans-stack/brand-assets",
		watch: false,
	},
}));
