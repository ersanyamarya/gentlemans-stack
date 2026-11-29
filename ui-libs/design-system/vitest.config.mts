import { fileURLToPath } from "node:url";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
	cacheDir: "../../node_modules/.vite/ui-libs/design-system",
	plugins: [viteReact()],
	resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
	root: import.meta.dirname,
	test: { environment: "jsdom", include: ["src/**/*.spec.ts", "src/**/*.spec.tsx"], setupFiles: ["./src/test-setup.ts"] },
});
