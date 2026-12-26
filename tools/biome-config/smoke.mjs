// biome-ignore-all lint/suspicious/noMisplacedAssertion: a smoke script that runs on its own, not a test file
// Runs in the project `pack-smoke` installed: Biome must load the shared config from the installed package.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

writeFileSync("biome.json", JSON.stringify({ extends: ["@gentlemans-stack/biome-config"] }));
// Over Biome's default 80 columns and within the shared 132, so it is only left on one line when the file is loaded.
const line = `export const names = ["${"a".repeat(40)}", "${"b".repeat(40)}"];`;
writeFileSync("sample.ts", `export interface Shape {\n\tside: number;\n}\n${line}\n`);

const { status, stderr, stdout } = spawnSync("node_modules/.bin/biome", ["check", "sample.ts"], { encoding: "utf8" });
const output = `${stdout}${stderr}`;

assert.notEqual(status, 0, output);
// The one retuned rule and the line width both come from the shared file.
assert.match(output, /useConsistentTypeDefinitions/u, output);
assert.doesNotMatch(output, /Formatter would have printed/u, output);
