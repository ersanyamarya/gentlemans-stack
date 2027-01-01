---
title: Upgrading
description: How a project takes a later release, covering the npm packages, the copied files, the skills and stored data.
---

# Upgrading

## What it does

A project made by `init-project` has three kinds of things to upgrade: the `@gentlemans-stack/*` packages, the files it copied
once, and the records in its database.

## How it works

### Copied files and packages

Commit your work first: the command needs a clean git tree, and it never commits.

```bash
pnpm exec stack-scripts update --dry-run   # show what would change
pnpm exec stack-scripts update             # apply it; --to <version> picks a release
pnpm install
pnpm verify
pnpm exec stack-scripts skills             # the copied agent skills
```

The update downloads release tags from the stack's repository and runs their code. It merges the changes into your files, the
package versions in `pnpm-workspace.yaml` included, and keeps your edits. The design system, the email templates and
`iam-service` change only when a person at a terminal chooses each one. An app product needs Flutter for the update, and
`flutter pub get` afterwards in its app: `pubspec.lock` is not merged. [Generators](generators.md#updating-a-project-made-by-init-project)
has the full rules.

A project that only uses some packages raises their versions itself, all to the same one:

```bash
pnpm up -r "@gentlemans-stack/*" --latest
```

### Stored data

A release that changes stored records ships a migration. Each service has a `migrate` target, run as its own deploy step before
the new version takes traffic. The service never runs it.

```bash
pnpm nx run <service>:migrate --dry-run    # list what would run
pnpm nx run <service>:migrate
```

[Back up](backups.md) before you run it. On Cloud Run, `SERVICE_MIGRATE=true` runs it during the deploy.

## Why it's this way

- A merge keeps your edits, and a file you removed stays removed.
- Migrations run once, on purpose, not whenever a service starts.

## In the code

- `scripts/project/update-from-stack.mjs` and `connectors/mongodb-connector` (`./migrations`).
