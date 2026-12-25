---
title: Adding an endpoint
description: The steps from a model to a contract, a repository method and a service handler, with workspaces as the reference.
---

# Adding an endpoint

Workspaces are the reference: `models/workspace-model`, `contracts/workspace-contracts`, `domains/workspace-domain` and
`services/iam-service`.

![The five steps: model, contract, repository method, handler, docs](diagrams/endpoint-recipe.svg)

1. Add portable resource fields to `models/<x>-model`, keeping IDs and dates serialized.
2. Add or extend the procedure in `contracts/<x>-contracts`, composing model schemas and `libs/contract-kit` conventions.
   New public error codes go in `models/app-error-model`.
3. Add the repository method in the owning `domains/<x>-domain` package (`<x>.repository.ts` and its Mongoose schema). The
   `domain-repository-tests` skill covers its tests.
4. Implement the handler in `services/<x>-service`, on `implement(contract)`. A generated service keeps handlers in
   `src/lib/create-app.ts`; iam-service splits them into `src/lib/handlers/`. Authenticate with `libs/auth`.
   - A workspace-scoped procedure declares `intent` in its contract `.meta()` and goes through `createRequireIntent`.
     Intents and `ROLE_INTENTS` live in `models/workspace-model`. For a global role instead, use `requireRole(...)`.
   - A procedure that changes something also declares `audit: { action, changes?, target? }` beside `intent`. The
     `createAuditMiddleware` from `domains/audit-domain`, placed before the intent guard, records it. Actions live in
     `models/audit-model`.
   - The `service-handler-tests` and `api-endpoints` skills cover the tests and the generated spec.
   - Public or abuse-prone procedures get a `rateLimit` meta in the contract (`libs/rate-limit`). `workspaces.create` is the
     example.
5. Typecheck and test the affected layers, then check the generated spec at `/docs`.
6. Update the docs in the same change, following the table in [AGENTS.md](../AGENTS.md#keeping-the-docs-current).

The chain each handler runs behind is in [request lifecycle](request-lifecycle.md), and how its errors reach the client is
in [errors](errors.md).
