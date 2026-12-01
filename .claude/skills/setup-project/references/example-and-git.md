# Todo example and git history

Read at step 2 of `SKILL.md`, before the user chooses.

## Keep or drop the todo example

The worked example is a model, contract, domain, service, web app and Flutter app for one resource. `AGENTS.md` says to
point a generator at it and diff against it. Several repo skills and docs name its files as their examples.

- **Keep and rename (default):** the two apps become `<slug>-web-app` and `<slug>-mobile`; the Todo backend packages
  (`todo-model`, `todo-contracts`, `todo-domain`, `todo-service`) keep their names as the example resource. Delete them
  later, once the first real feature exists.
- **Drop:** `--drop-example` removes every top-level `<layer>/todo-*` project found at run time, then lists `exampleRefs`
  (lines that still name a removed project). Expect dozens, mostly in `.claude/skills/*`, `docs/*` and `.claude/launch.json`.
  Each needs a human decision: point the skill at a new example, or delete the line. Typecheck will not catch prose.
- Dropping a service also drops what it wired into (route table, compose, CI). Run `pnpm nx run-many -t typecheck,test`
  and `pnpm verify` after, and fix what breaks before reporting done.

## Git history

Ask. Default is keep. Never run these without a clear yes, because they cannot be undone.

| Choice | Command | Effect |
| --- | --- | --- |
| Keep (default) | none | History stays; the user adds their own remote |
| Detach | `git remote remove origin` | Keeps history, stops pushes reaching the stack's repo |
| Fresh start | `rm -rf .git && git init && git add -A` | Single clean history; commit stays the user's call |

GitHub template copies already start with one commit and no link to the stack's history, so Detach is rarely needed.

## What the script rewrites

Tracked and new text files (never `pnpm-lock.yaml`, binaries, `.trail/cache`, `scripts/init-project.mjs` or this skill). One pass, longest match first:

| Old text | New text |
| --- | --- |
| `@<old-scope>` | `@<scope>` |
| `<old-scope>` (slug, database name, service names) | `<slug>` |
| `<old-scope with _>` (MongoDB user) | `<slug with _>` |
| `Gentleman's Stack`, `GentlemansStack` | display name, its PascalCase |
| `com.<old-scope without dashes>` | `--org-id` |
| old docs domain and its `--cname` flag | `--domain` (or the flag is dropped) |
| old `github.com/<owner>/<repo>` | `--repo` |
| `todo-ui`, `todo-mobile` | `<slug>-web-app`, `<slug>-mobile` |

`--repo none` and `--domain none` keep the stack's URLs as they are. Android and iOS folders are moved by
`mobile-app-rename`, which the script runs first.
