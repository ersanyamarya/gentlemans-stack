---
name: script-writer
description: "Generate a new plain-Node (.mjs) script in scripts/ following the repo's script conventions (no bash, no utils.sh, no argument-parsing library). Use when adding a new script under scripts/, also when the request says bash or shell script, or asking how the existing scripts are structured."
user-invocable: true
---

# Write a Script

## When to Use

- Adding a new script to [scripts/](../../../scripts/)
- Asking how the existing `scripts/**/*.mjs` scripts are structured or why they look the way they do

## Procedure

> Before writing any code, apply the implementation checklist in [AGENTS.md](../../../AGENTS.md#implementation-principles): YAGNI → reuse what exists → stdlib → native platform feature → installed dependency → one line → only then the minimum that works.

This repo is Node-only for tooling scripts: zero bash, no shared shell helpers, no shell signal traps or `awk`-based help parsing. Every script is a plain ES module (`.mjs`) run directly with `node scripts/<group>/<name>.mjs`. The one shared module is [scripts/lib/help.mjs](../../../scripts/lib/help.mjs) (`isHelpRequested`/`printHelp`) — reuse it for `--help`, don't reimplement it per script.

1. **Confirm scope with the user** if any of these are unclear:
   - What the script does and its one-line purpose
   - Its arguments (positional args, flags/env vars) and their defaults
   - The kebab-case filename, e.g. `do-the-thing.mjs`
   - Whether it duplicates an existing script in [scripts/](../../../scripts/) — read the directory first; reuse or extend rather than re-implement.
   - Whether it's better solved by an installed dependency or a root `package.json` one-liner than a new script at all (e.g. cache/dist cleanup is `rimraf` + `nx reset` wired as a `"clean"` script, not a bespoke file) — see the CLAUDE.md checklist above.

2. **Create `scripts/<group>/<name>.mjs`**, following the shape of [scripts/docker/build-docker-image.mjs](../../../scripts/docker/build-docker-image.mjs) and [scripts/docker/run-docker-image.mjs](../../../scripts/docker/run-docker-image.mjs). Copy the full skeleton — including the required `--help` block — from [references/script-template.md](references/script-template.md).

3. **Follow these house rules while filling in the script:**
   - Every script starts with a header comment: a `/** ... */` block whose first paragraph says what the script does, with `Used by:` as the last paragraph. `docs/scripts.md` is built from it. After writing it, run `pnpm docs:scripts`; `pnpm verify` fails on a script without a header or a stale page. A new folder under `scripts/` also needs an entry in `GROUPS` in `scripts/checks/scripts-doc.mjs`.
   - Every script has the `--help` block described in [references/script-template.md](references/script-template.md) — don't reimplement or abbreviate it inline.
   - No shebang line — scripts are invoked as `node scripts/<group>/<name>.mjs`, not executed directly, so there's nothing to make executable and no `chmod +x` step.
   - Argument parsing is plain array destructuring off `process.argv` (`const [, , arg1, ...rest] = process.argv`) — no `yargs`/`commander`/argument-parsing dependency unless the script's flag surface genuinely outgrows that (YAGNI).
   - Validate preconditions by `throw`ing a descriptive `Error` as early as possible (see both reference scripts) instead of a custom logging helper — there is no `utils.sh` equivalent and none should be added. Node's default uncaught-exception output (message + non-zero exit code) is the error-reporting mechanism.
   - Read config from `process.env` directly (e.g. `DOCKER_IMAGE_NAME`, `DOCKER_PUSH`) with `??` for defaults — no `.env`-loading library for a build/tooling script; that's what `libs/configuration`'s Zod-schema env loader is for inside actual services.
   - Shell out with `node:child_process`'s `execFileSync(cmd, args, { stdio: "inherit" })` — pass args as an array, never build a shell string, so there's no quoting/injection risk.
   - Indentation matches the existing scripts (tabs, per the repo's Biome/formatting config) — don't switch to spaces.
   - Only add flags/options the caller actually needs — don't pre-build options for hypothetical future use (YAGNI).

4. **Verify:**

   ```bash
   node scripts/<group>/<name>.mjs --help          # confirm the help text prints and exits 0
   node scripts/<group>/<name>.mjs                 # confirm it runs / the usage error is clear with no args
   node scripts/<group>/<name>.mjs <args>          # confirm the happy path
   ```

5. **Wire it into `package.json`** as an npm script if it's meant to be run via `pnpm <name>` / `nx`-adjacent tooling, matching how `build-docker-image.mjs` and `run-docker-image.mjs` are invoked from the generated service targets, rather than leaving it as a bare file callers have to remember the path to.

## Critical Rules

- Never write a bash script (when asked for one, write the `.mjs` version and say why) or a shared shell helper — this repo is deliberately zero-bash for tooling; if a task seems to need shell-only behavior, it's usually just a `child_process` call away in Node.
- Never hand-roll a separate `--help`/usage-text mechanism per script — always source it from the shared [scripts/lib/help.mjs](../../../scripts/lib/help.mjs) (`isHelpRequested` + `printHelp`), not a bespoke flag parser or a header-comment-driven help block. Argument-validation errors still `throw` a one-line `Usage: node scripts/<group>/<name>.mjs ...` `Error`, same as before — `--help` supplements that, it doesn't replace it.
- Never invoke external commands via a shell string (`exec`/`execSync` with an interpolated string) — always `execFileSync`/`spawnSync` with an argument array.
