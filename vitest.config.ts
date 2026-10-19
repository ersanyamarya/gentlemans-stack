import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		projects: [
			"{apps,connectors,contracts,domains,libs,models,services}/*/vitest.config.{mjs,js,ts,mts}",
			"platforms/*/*/vitest.config.{mjs,js,ts,mts}",
		],
	},
});
