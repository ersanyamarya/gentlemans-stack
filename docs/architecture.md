---
title: Architecture
description: How the Nx monorepo is split into layers, and one page for each part of the system, from a request's path to design tokens.
---

# Architecture

The repo is an Nx monorepo in layers: schemas at the bottom, then shared libraries and adapters, then contracts and data,
then the services and apps that wire everything together. Each page below covers one part of the system: what it does,
how it works, why it is built that way, where it lives and the rules for changing it.

![Four layers, from services and apps at the top to models at the bottom, each importing only from the layers below](diagrams/layers.svg)

| Page | Covers |
| --- | --- |
| [Layers](layers.md) | The folders, which way imports point, and the check that enforces it |
| [Request lifecycle](request-lifecycle.md) | The middleware chain one call passes, and why in that order |
| [Identity and workspaces](identity.md) | Sign-in, sessions between services, workspace roles and intents |
| [Errors](errors.md) | How a thrown error becomes one public code |
| [Observability](observability.md) | Traces, logs and metrics from the browser to Grafana |
| [Design tokens](tokens.md) | One `tokens.json` for the web, Flutter and email |
| [Forms](forms.md) | Web forms rendered from one Zod schema |
| [Platforms](platforms.md) | Where cloud-specific code lives |
| [Sync engine](sync-engine.md) | How the Flutter app keeps and sends offline changes, its limits, and when to add an outbox |
| [Git hooks](git-hooks.md) | What runs on your machine when you commit and push |
| [CI and CD](ci-cd.md) | What GitHub Actions runs, the caches, and the reusable workflow kit |
| [Generators](generators.md) | Creating new packages and apps, and their flags |
| [Capture](capture.md) | Screenshots and journey videos of an app from one `capture.yaml`, on made-up data |

The rules an agent must follow are in [AGENTS.md](../AGENTS.md). Why each library was chosen is on the
[stack page](stack.md), and the principles behind the rules are in [principles](principles.md).
