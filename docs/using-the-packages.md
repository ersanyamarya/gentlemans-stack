---
title: Using the packages
description: How to add the stack's npm packages and generators to a project you already have, and the badges to show it.
---

# Using the packages

## What it does

The stack's shared code is on npm as `@gentlemans-stack/*`. A project of your own can take one package or many without starting
from the stack.

## How it works

Add a library to one package of a pnpm workspace, then read its README for the API:

```bash
pnpm add @gentlemans-stack/app-errors --filter <your-package>
```

For the generators, in a pnpm and Nx workspace:

```bash
pnpm add -D -w @gentlemans-stack/nx-plugin @nx/devkit @nx/js @nx/node
pnpm nx g @gentlemans-stack/nx-plugin:project-files
```

`project-files` writes the files a project copies once and then owns: editor, lint and analysis settings,
`gentlemans-stack.config.json` and the shared skills. [Generators](generators.md) lists the other generators and what they need
outside the stack.

Keep every `@gentlemans-stack/*` package at the same version: they are released together.

## Badges

For a project built on the stack:

![Powered by Gentleman's Stack](../apps/docs/public/badges/powered-by.svg)

```markdown
[![Powered by Gentleman's Stack](https://gentlemans-stack.sanyamarya.com/badges/powered-by.svg)](https://gentlemans-stack.sanyamarya.com/)
```

For a project that uses some of its packages or tools:

![Uses Gentleman's Stack tools](../apps/docs/public/badges/uses-tools.svg)

```markdown
[![Uses Gentleman's Stack tools](https://gentlemans-stack.sanyamarya.com/badges/uses-tools.svg)](https://gentlemans-stack.sanyamarya.com/)
```

## Why it's this way

- Shared code comes from npm, so a fix arrives with a version bump instead of a copy.

## In the code

- `tools/nx-plugin/README.md` and each package's `README.md`.
