# Script Template

Full skeleton for a new `scripts/<group>/<name>.mjs`, including the header comment (it becomes
an entry on `docs/scripts.md`) and the `--help` block every script has. Copy this, then fill in the marked sections — don't
add anything beyond what the script actually needs (YAGNI).

```js
/**
 * One sentence: what this script does.
 *
 * Details a reader needs: inputs, outputs, side effects, when to run it.
 *
 * Used by: the `pnpm` script or Nx target that runs it, or "you, by hand".
 */
import { execFileSync } from "node:child_process";
// ...other node: builtins as needed (node:fs, node:path, node:url)
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description: "One line: what this script does.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		// ...one entry per flag or env var the script reads, alphabetical isn't required here —
		// order by how a caller would reach for them (--help first, then flags, then env vars).
	],
	usage: "node scripts/<group>/<name>.mjs <positional-arg> [--some-flag]",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const [, , positionalArg, ...options] = process.argv;

if (!positionalArg) {
	throw new Error("Usage: node scripts/<group>/<name>.mjs <positional-arg> [--some-flag]");
}

// ... validate remaining preconditions by throwing Error() early, before doing any work ...

// ... main logic — call out to CLI tools with execFileSync(cmd, args, { stdio: "inherit" }) ...
```

## Rules this template encodes

- **`HELP` object keys are alphabetical** (`description`, `options`, `usage`), matching this
  repo's sorted-keys convention. Each `options` entry is `{ description, flag }`, also alphabetical.
- **The help check runs first**, before any `process.argv` destructuring or validation — so
  `node scripts/<group>/<name>.mjs --help` always works, even with zero required args.
- **`--help`/`-h` is always the first `options` entry**, even though it's implicit — it documents
  itself when the help text prints.
- **List every flag and env var** the script reads as an `options` entry. For an env var, prefix
  the description with `Env var.` (see [scripts/docker/build-docker-image.mjs](../../../../scripts/docker/build-docker-image.mjs)
  for an example with both flags and env vars).
- **`printHelp`/`isHelpRequested` come from `../lib/help.mjs`** — never reimplemented inline. If a
  script needs help behavior that module doesn't support, extend `scripts/lib/help.mjs` itself
  rather than forking the logic into one script.
- **`--help` supplements, not replaces, the existing `Error`-throwing validation** — a script with
  no args and no `--help` still throws the one-line `Usage: ...` `Error`, exactly as before.

## Worked example

See [scripts/docker/build-docker-image.mjs](../../../../scripts/docker/build-docker-image.mjs) for a script with
both positional args and env-var options documented in `HELP`, or
[scripts/docker/run-docker-image.mjs](../../../../scripts/docker/run-docker-image.mjs) for the minimal case (just
`--help` itself).
