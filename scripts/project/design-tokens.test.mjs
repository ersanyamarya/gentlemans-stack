import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, test } from "node:test";

const TAG_ROW = /\| `radius\.tag` \| 4px \|/u;
const stack = resolve(import.meta.dirname, "../..");
const root = mkdtempSync(join(tmpdir(), "design-tokens-"));
const write = (file, text) => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), text);
};
const read = (file) => readFileSync(join(root, file), "utf8");

// A project with its own colours, a third radius and no emoji font.
const colors = { accent: "#111111", captain: "#222222", glassRim: "#33333333", onCaptain: "#444444", surface: "#555555" };
write(
	"ui-libs/design-tokens/src/tokens.json",
	JSON.stringify({
		border: { width: 1 },
		color: { dark: colors, light: colors },
		font: {
			sans: { family: "Inter", files: [], webStack: "Inter" },
			display: { family: "Plus Jakarta", files: [{ file: "a.ttf", weight: 700 }], webStack: "Jakarta, serif" },
		},
		motion: { durationMs: 100, easing: [0, 0, 1, 1] },
		radius: { card: 12, control: 8, tag: 4 },
	})
);
mkdirSync(join(root, "ui-libs/design-tokens/fonts"), { recursive: true });
copyFileSync(join(stack, "ui-libs/design-tokens/fonts/Inter-Bold.ttf"), join(root, "ui-libs/design-tokens/fonts/a.ttf"));
write("ui-libs/design-system/src/styles/globals.css", '@import "./tokens.css";\n');
write("pnpm-workspace.yaml", "packages: []\n");

after(() => rmSync(root, { force: true, recursive: true }));

test("generates from whatever tokens the project has", () => {
	const result = spawnSync("node", [join(stack, "ui-libs/design-tokens/scripts/generate.mjs")], {
		cwd: root,
		encoding: "utf8",
		env: { ...process.env, STACK_SCRIPTS_COMMAND: "design-tokens" },
	});
	assert.equal(result.status, 0, result.stderr);
	const css = read("ui-libs/design-system/src/styles/tokens.css");

	for (const line of [
		"--captain: #222222;",
		"--captain-foreground: #444444;",
		"--glass-rim: #33333333;",
		"--color-captain: var(--captain);",
		"--font-display: Jakarta, serif;",
		"--radius: 8px;",
		"--radius-tag: 4px;",
	]) {
		assert.ok(css.includes(line), line);
	}
	// The mapped name wins over a token of the same name: shadcn's accent is the surface color.
	assert.ok(css.includes("--accent: #555555;"));
	assert.ok(!css.includes("--accent: #111111;"));
	assert.match(read("docs/design-tokens.md"), TAG_ROW);
});
