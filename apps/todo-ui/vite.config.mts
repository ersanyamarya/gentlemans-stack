import { fileURLToPath } from "node:url";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import packageJson from "./package.json" with { type: "json" };

// Which release an error report came from. A deploy sets it to the commit SHA; otherwise it is the package version.
process.env.VITE_RELEASE ||= packageJson.version;

// From Vite 8.3 (Rolldown 1.4) the client build merges shared modules into one entry chunk, which was 255-320 KB gzip against the
// 150 KB per-file budget in budget.json. A vendor group puts node_modules into chunks of its own (the largest is about 62 KB gzip).
const vendorGroups = [{ maxSize: 700 * 1024, name: "vendor", test: /node_modules/u }];

export default defineConfig({
	cacheDir: "../../node_modules/.vite/apps/todo-ui",
	plugins: [
		// Specs sit next to the routes they test; keep them out of the route tree (and its warning).
		tanstackStart({ router: { routeFileIgnorePattern: "\\.spec\\." } }),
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
	environments: { client: { build: { rolldownOptions: { output: { codeSplitting: { groups: vendorGroups } } } } } },
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("../../ui-libs/design-system/src", import.meta.url)),
		},
	},
	root: import.meta.dirname,
	server: { host: "localhost", port: 4200 },
});
