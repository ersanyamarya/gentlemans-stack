---
title: Stack
description: The technology choices of gentlemans-stack, why each one was picked and what it replaced.
status: draft
---

# Stack

Placeholder. Phase 3 fills each section from `docs/opinions.md`, the code and the maintainer's review.

## Stack at a glance

Placeholder. Phase 3 adds one table with a row per choice, linking to its section below.

## Backend

### Hono

Placeholder. Phase 3 draws this from the "Backend: Hono + oRPC, contract-first" section of `docs/opinions.md`.

### oRPC

Placeholder. Phase 3 draws this from the "Backend: Hono + oRPC, contract-first" section of `docs/opinions.md`.

### Zod

Placeholder. Phase 3 draws this from the "Validation & config: Zod is the single source of truth" section of `docs/opinions.md`.

### MongoDB and Mongoose

Placeholder. Phase 3 draws this from the "Persistence: MongoDB via Mongoose" section of `docs/opinions.md`.

### Redis

Placeholder. Phase 3 draws this from the "Caching: one store contract, swappable providers" section of `docs/opinions.md`.

## Identity

### Better Auth

Placeholder. Phase 3 draws this from the "Auth" and "Identity" section of `docs/opinions.md`.

## Frontend

### TanStack Start, Router and Query

Placeholder. Phase 3 draws this from the "Frontend: TanStack, end to end" section of `docs/opinions.md`.

### TanStack Form and Table

Placeholder. Phase 3 draws this from the "Frontend: TanStack, end to end" section of `docs/opinions.md`.

### shadcn/ui and Tailwind

Placeholder. Phase 3 draws this from the "Frontend: TanStack, end to end" section of `docs/opinions.md`.

## Mobile

### Flutter

Placeholder. Phase 3 draws this from the "Mobile: Flutter, themed from the same tokens as the web" section of `docs/opinions.md`.

## Observability

### OpenTelemetry and the Collector

Placeholder. Phase 3 draws this from the "Observability" section of `docs/opinions.md`.

### Grafana LGTM

Placeholder. Phase 3 draws this from the "Observability" section of `docs/opinions.md`.

### evlog

Placeholder. Phase 3 draws this from the "Logging: evlog, request-scoped, structured" section of `docs/opinions.md`.

## Email

### React Email

Placeholder. Phase 3 draws this from the "Email: a first-class capability, not an afterthought" section of `docs/opinions.md`.

## Tooling

### Nx and pnpm

Placeholder. Phase 3 draws this from the "Monorepo: Nx + pnpm workspaces" section of `docs/opinions.md`.

### Biome and ultracite

Placeholder. Phase 3 draws this from the "Tooling" section of `docs/opinions.md`.

### Vitest and Playwright

Placeholder. Phase 3 draws this from the "Tooling" section of `docs/opinions.md`.

### Generators

Placeholder. Phase 3 draws this from the "Generators are the primary interface for new code" section of `docs/opinions.md`.

## Cloud neutrality

### No cloud provider in the core

Placeholder. Phase 3 draws this from the "No cloud provider in the core" section of `docs/opinions.md`. Do not rename the heading, because the root README links to its anchor.

## Images

### Store and website images

`tools/image-gen-tools` is the only implementation of screen capture, store cards, the Play feature graphic, the store
listing icons and the website images. Everything app-specific lives in each app's `image-gen.config.json`, so the tool
holds no app data and every app gets the same output. The schema and an example are in the
[tool's README](../tools/image-gen-tools/README.md#config).

Placeholder. Phase 3 adds the remaining reasons from the "Store and website images" section of `docs/opinions.md`.
