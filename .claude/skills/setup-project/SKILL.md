---
name: setup-project
description: Turn a fresh download or GitHub template copy of the gentlemans-stack boilerplate into the user's own standalone project. Rename the npm scope, slug, display name, bundle id and repo URLs, rename the two example apps, and keep or drop the todo example. Use when the user asks to "set up this project", "rename the stack", "make this my own", "start a new project from this template", or has just cloned the repo.
argument-hint: "[project-slug]"
---

# Set up a project from the stack

The repo script `scripts/project/init-project.mjs` does the work: rename, example apps, install, format, `git init`. This skill
asks the questions, runs it with flags (so it never prompts), and finishes what it reports. Humans without an agent run
the same script from the one-liner in `README.md`.

1. **Check the starting point**
   - Run `git status --short`. Stop and ask when tracked files are modified: the rewrite touches hundreds of files.
   - Read the current scope from the root `package.json` `name` (`@<scope>/source`). Stop when it is already the user's.
   - Check `pnpm`, `node` and `git` exist. Install nothing without asking.

2. **Ask once, in one round**
   - Standalone or stack-synced? Renaming the scope ends `sync-from-stack` updates (see "Starting a product" in
     `README.md`). When the user wants those updates, stop: keep the scope and rebrand through `tokens.json` instead.
   - Project slug (kebab-case), npm scope (default: the slug), display name, bundle id prefix (for example `com.acme`),
     GitHub `owner/name` or `none`.
   - Rename the example apps (default) or drop the todo example. Read `references/example-and-git.md` before offering
     to drop it.
   - Git history: the script starts fresh by itself when `.git` has the stack as `origin` (it deletes `.git` and runs
     `git init`) and keeps any other history. Offer `--reset-git` or `--keep-git` to override. Read
     `references/example-and-git.md` first.
   - Sign-in: Better Auth (default) or Firebase. The project keeps one and the other is removed; it cannot be switched
     later. With Better Auth the project is a web product, without the Flutter app. `--identity firebase` is for the stack's own
     checks: the Flutter app is the web app there, so there is no `todo-ui`, passkeys or two-factor.
   - Workspace name: `workspace` (default), `team` or `space`, what the product calls a group of members. It is renamed in
     code, files, routes, collections and UI text, with Better Auth only, and cannot be changed later.
   - Sign-in and workspaces: kept (default), or left out with `--no-sign-in`: the web app and one service of its own
     (`todo-service`, or `api-service` with `--drop-example`), for a product nobody signs in to. It takes neither
     `--workspace-name` nor `--identity`, and adding sign-in later is the project's own work.
   - Never invent an org id or repo. Use `none` where the user has none.

3. **Dry-run**
   - Execute `node scripts/project/init-project.mjs --dry-run --slug <s> --scope <s> --name "<n>" --org-id <id> --repo <o/n> --identity <better-auth|firebase> --workspace-name <workspace|team|space> [--drop-example]`.
     Without sign-in, leave out `--identity` and `--workspace-name` and add `--no-sign-in`.
   - Read `replacements` (hits per rule), `leftovers` and `warnings`. Show the rules and counts, then ask for a go-ahead.

4. **Run it**
   - Re-run the same command without `--dry-run`, adding `--verify` to finish with `pnpm typecheck`. It installs, rewrites
     tracked and new files, renames `todo-ui` to `<slug>-web-app`, keeps the chosen sign-in, reinstalls, runs `pnpm fix` and
     `docs-lint`. With Better Auth it removes the Flutter app and what builds it; with Firebase it renames that app to
     `<slug>-mobile` with `mobile-app-rename`. It also deletes the stack's own docs site (its app, scripts and dependencies); the
     project's own site comes from `pnpm nx g @gentlemans-stack/nx-plugin:docs-site`. Add `--skip-install` when
     installing is not wanted.

5. **Finish what the script reports**
   - Walk `leftovers` and `docsSite.refs` with the user: brand art (the mark in `docs/brand/mark.svg` and the name in `docs/brand/brand.identity.json`; `pnpm brand` regenerates every favicon, logo component and icon), the `.vscode` spell-check word,
     and links to the stack's own site (a web product gets its own README, rules and docs; with Firebase the README still describes the stack). Replace the logo once, in `docs/brand/`,
     then run `pnpm brand`; nothing is edited by hand per app (see `docs/brand/README.md`).
   - With `--drop-example`, work through `exampleRefs`: skills, docs and launch config that name the removed projects.
     Fix or delete each, then run `pnpm nx run-many -t typecheck` until it passes.
   - Apply each item in `warnings`.
   - With Firebase, the app runs on the Auth emulator until the user runs the `flutterfire configure` command the script
     prints. It needs their Firebase login, so do not run it for them.

6. **Verify and report**
   - Read the `checks` block. Run any check that shows `skipped` or `failed` yourself, and fix failures; do not skip one.
   - Report: the rules applied, files changed, checks run, what is still the stack's (logos, the licence, the security contact to fill in) and the
     git choice made. Nothing is committed; leave that to the user. Point to `AGENTS.md` and `docs/README.md` for next steps.
