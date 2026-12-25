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
// 150 KB per-file budget in budget.json, so React gets a chunk of its own. Do not group all of node_modules: that splits
// TanStack Router across chunks that import each other, and the production page fails to start (`x is not a constructor`).
const vendorGroups = [{ name: "react", test: /node_modules.*[\\/](?:react|react-dom|scheduler)[\\/]/u }];

export default defineConfig({
	cacheDir: "../../node_modules/.vite/apps/todo-ui",
	plugins: [
		// Specs sit next to the routes they test; keep them out of the route tree (and its warning).
		tanstackStart({ router: { routeFileIgnorePattern: "\\.spec\\." } }),
		paraglideVitePlugin({
			emitTsDeclarations: true,
			outdir: "./src/paraglide",
			// The layout the CLI (generate-i18n) writes. The Vite default differs, and its build deletes files a typecheck is reading.
			outputStructure: "message-modules",
			project: "./project.inlang",
			strategy: ["url", "baseLocale"],
			urlPatterns: [{ localized: [["de", "/de/:path(.*)?"]], pattern: "/:path(.*)?" }],
		}),
		viteReact(),
		tailwindcss(),
		nitro({ preset: "node-server" }),
	],
	// Hidden maps decode production stacks. The build moves them out of the public folder (keep-source-maps.mjs).
	environments: {
		client: { build: { rolldownOptions: { output: { codeSplitting: { groups: vendorGroups } } }, sourcemap: "hidden" } },
	},
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("../../ui-libs/design-system/src", import.meta.url)),
		},
	},
	root: import.meta.dirname,
	server: { host: "localhost", port: Number(process.env.UI_PORT ?? 4200) },
});
