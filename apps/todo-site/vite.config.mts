import { fileURLToPath } from "node:url";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Static hosting has no server to render a page on demand, so every page in every language is listed here.
const PAGES = ["/", "/privacy", "/terms", "/account/delete", "/account/restore", "/404"];
const LOCALE_PREFIXES = ["", "/de"];
const TRAILING_SLASH = /(?<path>.)\/$/u;

export default defineConfig({
	cacheDir: "../../node_modules/.vite/apps/todo-site",
	plugins: [
		tanstackStart({
			pages: LOCALE_PREFIXES.flatMap((prefix) =>
				PAGES.map((path) => ({ path: `${prefix}${path}`.replace(TRAILING_SLASH, "$<path>") }))
			),
			prerender: { crawlLinks: false, enabled: true, failOnError: true },
		}),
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
	],
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("../../ui-libs/design-system/src", import.meta.url)),
		},
	},
	root: import.meta.dirname,
	server: { host: "localhost", port: 4300 },
});
