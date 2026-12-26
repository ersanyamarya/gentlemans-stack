---
title: Layers
description: The folders of the monorepo, which layer each one is, which way imports may point, and the check that enforces it.
---

# Layers

## What it does

Every package sits in one layer, and a package imports only from layers below its own. That keeps a schema free of
servers, a repository free of HTTP, and a service free to swap any adapter.

## How it works

![Four layers, from services and apps at the top to models at the bottom, each importing only from the layers below](diagrams/layers.svg)

| Layer | Folders | Holds |
| --- | --- | --- |
| Composition roots | `services/`, `apps/` | Wires concrete adapters together and starts a server or an app |
| Public APIs and data | `contracts/`, `domains/` | oRPC contracts; Mongoose schemas with one repository each |
| Foundation | `libs/`, `connectors/` | Shared machinery (auth, errors, cache, server setup) and infrastructure adapters |
| Schemas | `models/` | Zod schemas and their types, safe in a browser, on a server or as a source for Flutter |

Contracts and domains sit side by side and never import each other: a contract describes the API, a domain stores the
data, and only a service sees both. Two folders sit outside the stack of layers.

- `ui-libs/` holds the design tokens and the web design system. `ui-libs/design-tokens` feeds the web, every Flutter app
  and the email templates (see [design tokens](tokens.md)).
- `platforms/<cloud>/` holds code for one cloud, which only services and apps import (see [platforms](platforms.md)).

## Why it's this way

- A layer that cannot import upward cannot grow a hidden dependency on a server, so `models/*` stays portable and a domain
  can be reused by any service.
- A service that receives its adapters as parameters can be tested with doubles and run on another cloud without edits.
- The reasons behind each rule are in [code design](code-design.md#separation-of-concerns-and-layering).

## In the code

- `.fallowrc.json` names a zone for each layer and the zones it may import. `boundary-violation` is `error`.
- `fallow architecture --only-rules boundaries` fails on any import that breaks a rule. `pnpm check:layers`
  runs it, as part of `pnpm verify`, so the pre-push hook and CI fail on a breach.
- fallow ignores the imports of a file that is in no zone, so a new folder under `libs/` is unchecked until it is listed.
- The worked example runs through every layer: `models/todo-model`, `contracts/todo-contracts`, `domains/todo-domain`,
  `services/todo-service` and `apps/todo-ui`.

## Rules

- Move a shared piece down to the lowest layer both sides may import, or pass it in as a parameter.
- Never import a layer above your own, and never import a platform from the core.
- `apps/` imports only `models/`, `contracts/`, `libs/contract-kit`, `libs/observability`, `libs/email`, the design system and
  platforms: not `domains/`, `connectors/`, `libs/auth`, `libs/auth-iam` or `libs/app-errors`. The `applications` rule in `.fallowrc.json` says so.
- Add a new folder under `libs/` to a zone in `.fallowrc.json`.
- New packages come from a generator, so they start in the right layer (see [generators](generators.md)).
