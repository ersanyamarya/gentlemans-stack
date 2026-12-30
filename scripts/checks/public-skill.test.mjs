/** The public skill (skills/gentlemans-stack) names only what exists: the release tag, pages, generators and init flags. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const root = join(import.meta.dirname, "../..");
const read = (file) => readFileSync(join(root, file), "utf8");
const skill = read("skills/gentlemans-stack/SKILL.md");

/** The `name` group of each match. */
const named = (pattern) => [...skill.matchAll(pattern)].map((match) => match.groups.name);

describe("the public skill", () => {
	it("downloads the tag of the root version", () => {
		const { version } = JSON.parse(read("package.json"));
		assert.deepEqual(named(/gentlemans-stack#v(?<name>[\d.]+)/gu), [version]);
	});

	it("links only pages the website has", () => {
		const pages = JSON.parse(read("apps/docs/site-pages.json")).map((page) => page.replace(".md", ""));
		const linked = [...named(/sanyamarya\.com\/docs\/(?<name>[a-z-]+)\//gu), ...named(/`(?<name>[a-z-]+)\/`/gu)].filter(
			(page) => page !== "docs"
		);
		assert.ok(linked.length > 20);
		for (const page of linked) {
			assert.ok(pages.includes(page), `no page ${page}`);
		}
	});

	it("names only generators that exist", () => {
		const { generators } = JSON.parse(read("tools/nx-plugin/generators.json"));
		const rows = named(/^ {3}\| [^|]+ \| `(?<name>[a-z-]+)` +\|$/gmu);
		assert.ok(rows.includes("deployable-service"));
		for (const generator of [...rows, ...named(/nx-plugin:(?<name>[a-z-]+)/gu)]) {
			assert.ok(generator in generators, `no generator ${generator}`);
		}
	});

	it("passes only flags that init-project lists in its help", () => {
		const help = execFileSync("node", [join(root, "scripts/project/init-project.mjs"), "--help"], { encoding: "utf8" });
		const commands = skill.split("\n").filter((line) => line.includes("init-project.mjs") || line.startsWith("   | "));
		const flags = commands.flatMap((line) => line.match(/--[a-z][a-z-]+/gu) ?? []);
		assert.ok(flags.includes("--product"));
		for (const flag of flags) {
			assert.ok(help.includes(`  ${flag}`), `no flag ${flag}`);
		}
	});
});
