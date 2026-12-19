import { describe, expect, it } from "vitest";
import { storybookHead, storybookOptions } from "./storybook-head.ts";

const faces = [{ family: "Inter", file: "Inter-Bold.woff2", weight: 700 }];

describe("storybookHead", () => {
	it("loads the fonts by relative path, so the page works under a subpath", () => {
		const head = storybookHead({ faces, name: "Acme", options: { dir: ".storybook" } });
		expect(head).toContain("url(./fonts/Inter-Bold.woff2)");
		expect(head).not.toContain("url(/fonts");
	});

	it("writes the description, canonical link and share tags when they are configured", () => {
		const head = storybookHead({
			faces,
			name: "Acme",
			options: {
				description: "Parts & pieces",
				dir: ".storybook",
				image: "https://acme.test/og.png",
				url: "https://acme.test/storybook/",
			},
		});
		expect(head).toContain('<meta name="description" content="Parts &amp; pieces">');
		expect(head).toContain('<link rel="canonical" href="https://acme.test/storybook/">');
		expect(head).toContain('<meta property="og:image" content="https://acme.test/og.png">');
		expect(head).toContain('<meta name="twitter:card" content="summary_large_image">');
	});

	it("leaves out the tags it has no value for", () => {
		const head = storybookHead({ faces, name: "Acme", options: { dir: ".storybook" } });
		expect(head).not.toContain("og:image");
		expect(head).not.toContain("canonical");
		expect(head).toContain('<meta name="twitter:card" content="summary">');
	});
});

describe("storybookOptions", () => {
	it("rejects a relative share image, which a link preview cannot fetch", () => {
		expect(storybookOptions.safeParse({ dir: ".storybook", image: "/og.png" }).success).toBe(false);
	});
});
