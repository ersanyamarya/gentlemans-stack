import { fileURLToPath } from "node:url";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

export default defineConfig({
	cacheDir: "../../node_modules/.vite/apps/todo-ui",
	plugins: [
		tanstackStart(),
		paraglideVitePlugin({
			emitTsDeclarations: true,
			outdir: "./src/paraglide",
			project: "./project.inlang",
			strategy: ["url", "baseLocale"],
			urlPatterns: [{ localized: [["de", "/de/:path(.*)?"]], pattern: "/:path(.*)?" }],
		}),
		viteReact(),
		tailwindcss(),
		nitro({ preset: "node-server" }),
	],
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("../../ui-libs/design-system/src", import.meta.url)),
		},
	},
	root: import.meta.dirname,
	server: { host: "localhost", port: 4200 },
});
