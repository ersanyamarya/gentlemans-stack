import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
	cacheDir: "../../node_modules/.vite/apps/todo-ui/test",
	plugins: [viteReact()],
	root: import.meta.dirname,
	test: { environment: "jsdom", include: ["src/**/*.spec.ts", "src/**/*.spec.tsx"] },
});
