# Todo example and git history

Read at step 2 of `SKILL.md`, before the user chooses.

## Keep or drop the todo example

The worked example is a model, contract, domain, service and web app for one resource (and, with Firebase, the Flutter app). `AGENTS.md` says to
point a generator at it and diff against it. Several repo skills and docs name its files as their examples.

- **Keep and rename (default):** the web app becomes `<slug>-web-app` (the Firebase Flutter app `<slug>-mobile`); the Todo backend packages
  (`todo-model`, `todo-contracts`, `todo-domain`, `todo-service`) keep their names as the example resource. Delete them
  later, once the first real feature exists.
- **Drop:** `--drop-example` removes the todo service and packages. The web app stays as `<slug>-web-app`, with sign-in,
  workspaces, account and admin pages and an empty first page (on Firebase the Flutter app goes instead). It then lists
  `exampleRefs` (lines that still name a removed project). It edits `README.md` and `docs/backlog.md` itself; expect the rest mostly in
  `docs/*` and `.claude/launch.json`. Each needs a human decision: point it at a new example, or delete the line. Typecheck
  will not catch prose.
- Dropping a service also drops what it wired into (route table, compose, CI). Run `pnpm nx run-many -t typecheck,test`
  and `pnpm verify` after, and fix what breaks before reporting done.

## Git history

The script decides from `origin`. A clone whose `origin` is the stack's repo starts fresh: `.git` is deleted and
`git init` runs, with no commit. Any other history (a GitHub template copy, a repo the user already made) is kept and
the report says so. Override with `--reset-git` (always delete) or `--keep-git` (never delete). A `tiged` download has
no `.git`, so it only gets `git init`. Deleting `.git` cannot be undone, so never pass `--reset-git` without a clear yes.

## What the script rewrites

Tracked and new text files (never `pnpm-lock.yaml`, binaries, `.trail/cache`, `scripts/project/init-project.mjs` or this skill). One pass, longest match first:

| Old text | New text |
| --- | --- |
| `@<old-scope>` | `@<scope>` |
| `<old-scope>` (slug, database name, service names) | `<slug>` |
| `<old-scope with _>` (MongoDB user) | `<slug with _>` |
| `Gentleman's Stack`, `GentlemansStack` | display name, its PascalCase |
| `com.<old-scope without dashes>` | `--org-id` |
| old `github.com/<owner>/<repo>` | `--repo` |
| `todo-ui`, `todo-mobile` | `<slug>-web-app`, `<slug>-mobile` |

`--repo none` keeps the stack's GitHub URLs as they are. Android and iOS folders are moved by
`mobile-app-rename`, which the script runs first.
