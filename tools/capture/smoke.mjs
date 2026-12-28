// Run by scripts/release/pack-smoke.mjs inside a project that installed the package from its tarball.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import { join } from "node:path";

const installed = join("node_modules", "@gentlemans-stack", "capture");
for (const file of [
	"schemas/capture.schema.json",
	"harnesses/README.md",
	"harnesses/dart/capture_harness_test.dart",
	"harnesses/rust/capture_harness.rs",
]) {
	if (!existsSync(join(installed, file))) {
		throw new Error(`${file} is not in the package`);
	}
}

cpSync(join(installed, "examples", "harness"), "example", { recursive: true });
// The light pictures sit in the device folder itself, the dark ones in `dark/`.
// Through the `bin` link, as `npx` runs it.
const capture = (...args) => execFileSync(join("node_modules", ".bin", "stack-capture"), args, { encoding: "utf8" });
capture("check", "--root", "example");
capture("run", "--root", "example");
for (const theme of ["", "dark"]) {
	const shot = join("example", "dist", "example", "captures", "window", theme, "home.png");
	if (!existsSync(shot)) {
		throw new Error(`the example run wrote no ${shot}`);
	}
}
