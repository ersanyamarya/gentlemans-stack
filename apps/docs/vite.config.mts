import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { fumadocsMdx } from "fumadocs-mdx/vite";
import { defineConfig } from "vite";
import rootPackage from "../../package.json" with { type: "json" };

export default defineConfig({
	// The site lives at the root of its own domain (gentlemans-stack.sanyamarya.com); Start derives the router basepath from `base`.
	base: "/",
	cacheDir: "../../node_modules/.vite/apps/docs",
	define: { __STACK_VERSION__: JSON.stringify(rootPackage.version) },
	plugins: [
		fumadocsMdx(),
		tanstackStart({
			// Crawling starts at these pages and follows links; the search index is linked from nowhere.
			// "/" itself is taken by the SPA shell below (the dedupe is by path string), so the real home page is requested with a
			// query that the output path drops.
			pages: [{ path: "/?home" }, { path: "/docs/backlog" }, { path: "/api/search.json" }],
			prerender: { crawlLinks: true, enabled: true },
			// The SPA shell (the root route with no page) becomes 404.html, which Pages serves for unknown paths; the client
			// then renders the root's not-found page for whatever URL it was opened at.
			spa: { prerender: { outputPath: "/404" } },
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
	server: { host: "localhost", port: 4400 },
});
