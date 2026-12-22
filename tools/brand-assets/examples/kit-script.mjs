// Draws one Open Graph card per post, with the brand's fonts and colours, from your own script.
// Run it from the project root, after `npx playwright-core install chromium`: node examples/kit-script.mjs
// The three paths are the ones of the Quick start; change them to where your brand files are.
import path from "node:path";
import { loadBrand, renderCards } from "@gentlemans-stack/brand-assets/kit";

const posts = [
	{ slug: "hello", title: "Hello, world" },
	{ slug: "launch", title: "We shipped it" },
];

const brand = loadBrand({
	fontsDir: path.resolve("design/fonts"),
	identityFile: path.resolve("docs/brand/brand.identity.json"),
	tokensFile: path.resolve("design/tokens.json"),
});

const written = await renderCards({
	brand,
	cards: posts.map((post) => ({
		data: { kicker: "Blog", title: post.title },
		file: `public/og/${post.slug}.png`,
		layout: { module: path.join(import.meta.dirname, "custom-layout.mjs") },
	})),
	dir: process.cwd(),
});
console.log(written.join("\n"));
