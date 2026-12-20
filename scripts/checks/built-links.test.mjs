import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { findBrokenLinks } from "../lib/built-links.mjs";

const BASE = "/gentlemans-stack/";

// Builds a throwaway dist folder from { "path/in/dist": "contents" } and checks it.
const check = (files) => {
	const dist = mkdtempSync(join(tmpdir(), "built-links-"));
	try {
		for (const [name, content] of Object.entries(files)) {
			mkdirSync(dirname(join(dist, name)), { recursive: true });
			writeFileSync(join(dist, name), content);
		}
		return findBrokenLinks(dist, BASE);
	} finally {
		rmSync(dist, { force: true, recursive: true });
	}
};

const page = (body) => `<html><body>${body}</body></html>`;

test("links to files, folder indexes and anchors resolve", () => {
	const { broken, checked } = check({
		"assets/app.js": "",
		"docs/a/index.html": page(
			`<a href="/gentlemans-stack/docs/b?x=1#intro">b</a><a href="../b/">rel</a><a href="#top">self</a><h2 id="top"></h2><script src="/gentlemans-stack/assets/app.js"></script>`
		),
		"docs/b/index.html": page(`<h2 id="intro">Intro</h2>`),
		"index.html": page(`<a href="https://example.com">out</a><a href="mailto:a@b.c">m</a>`),
	});
	assert.deepEqual(broken, []);
	assert.equal(checked, 4);
});

test("a missing page, a missing anchor and a path outside the base are reported", () => {
	const { broken } = check({
		"docs/a/index.html": page(
			`<a href="/gentlemans-stack/docs/gone">1</a><a href="/gentlemans-stack/docs/b#nope">2</a><a href="/docs/b">3</a><a href="../c">4</a>`
		),
		"docs/b/index.html": page(`<h2 id="intro"></h2>`),
	});
	assert.deepEqual(
		broken.map(({ href, reason }) => `${href} ${reason}`),
		[
			"/gentlemans-stack/docs/gone no such file",
			"/gentlemans-stack/docs/b#nope no such anchor",
			"/docs/b outside the base path",
			"../c no such file",
		]
	);
});

test("404.html is checked for absolute links only", () => {
	const { broken } = check({ "404.html": page(`<a href="relative">r</a><a href="/gentlemans-stack/nope">a</a>`) });
	assert.deepEqual(
		broken.map(({ href }) => href),
		["/gentlemans-stack/nope"]
	);
});
