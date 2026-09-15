import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/models/todo-model",
	root: import.meta.dirname,
	test: {
		environment: "node",
		include: ["src/**/*.spec.ts"],
		name: "@gentlemans-stack/todo-model",
		watch: false,
	},
}));
