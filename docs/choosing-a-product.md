---
title: Choosing a product
description: The web product, which is in beta, and the app product, which is coming, with what each one includes and what neither does.
---

# Choosing a product

## What it does

`init-project` makes one of two products. The product is chosen once: a finished project cannot be switched to the other.

| Product | State | What it is |
| --- | --- | --- |
| Web | beta | A TanStack Start web app with Better Auth sign-in, an admin area, workspaces and APIs. |
| App | coming | A Flutter app and a marketing website. `--product app` stops with a message today. |

## How it works

The web product is the default, so `--product web` can be left out. It installs the stack's shared code from npm and copies the
rest, which is yours to change. It has no Flutter app; `mobile-app` ([generators](generators.md)) adds one later.

These flags change what you get (`node scripts/project/init-project.mjs --help` lists all of them):

| Flag | Effect |
| --- | --- |
| `--no-sign-in` | No sign-in and no workspaces: the web app and one service of its own. |
| `--drop-example` | Deletes the todo example. The web app stays, with an empty first page. |
| `--workspace-name team` or `space` | What the product calls workspaces. |

## What is missing

- Billing, notifications and file upload, in either product.
- Admin screens in the app product.
- A checked cloud deploy. The Cloud Run deploy was checked by dry run only, never on a real project. Cloud Run is optional:
  the services and the web app ship as Dockerfiles, and another host needs its own deploy settings.

The [backlog](backlog.md) lists the rest.

## Why it's this way

- Two fixed products can each be generated and checked from start to end.
- The web product comes first because the app product still needs its offline sync engine.

## In the code

- `scripts/project/init-project.mjs` and `scripts/project/lib/product.mjs`.
