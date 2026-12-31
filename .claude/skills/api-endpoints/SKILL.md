---
name: api-endpoints
description: "Add or modify API endpoints in this Nx/pnpm monorepo. Use when adding list/create/update/complete/delete-style procedures, Zod resource schemas, oRPC contracts, domain repository methods, service handler wiring, rate limits on an endpoint, or validating generated OpenAPI schemas with no inline/duplicate models."
argument-hint: "Describe the resource and endpoint(s), e.g. add a description field and an archive endpoint to workspaces"
---

# API Endpoints

The steps are in [adding an endpoint](../../../docs/adding-an-endpoint.md); read it first. This skill adds what bites. The
reference is workspaces: `models/workspace-model`, `contracts/workspace-contracts`, `domains/workspace-domain` and
`services/iam-service`. If this repo has no workspaces, use the closest existing resource in the same layer.

Missing packages come from the `model`, `contract`, `domain` and `deployable-service` generators, never by hand.

## Model and contract

- A model's Zod schema holds only portable resource fields. Operation input belongs on the contract procedure.
- Give every reusable object or enum schema a stable `.meta({ id: "PascalName" })`, or the OpenAPI document gets inline and
  duplicate definitions.
- Build error sets as chains, as `workspace.contract.ts` does: `oc.errors(commonContractErrors)`, then
  `base.errors(resourceNotFoundContractError)` for procedures that can 404. Public errors live in `models/app-error-model`
  (the `app-errors` skill); contracts never import `libs/app-errors`.
- `method`, `path`, `summary` and `description` feed the generated docs.

## Repository and handler

- The repository throws `AppError("RESOURCE_NOT_FOUND", { resource })` when a mutation targets a missing document. No
  handler-level catch-log-rethrow: the transport interceptor normalizes and logs once.
- Handlers call the repository directly; add no service layer for plain CRUD.
- A new domain dependency goes into the service's `domains` params type and is built in `main.ts`; no generator re-run.

## Lists

A list that can grow is paged: `cursor` and a capped `limit` in, `{ items, nextCursor? }` out. Follow "Listing records" in
`docs/adding-an-endpoint.md`.

## Versions and keys

The rules are in [creating and changing records](../../../docs/adding-an-endpoint.md#creating-and-changing-records). What bites:

- A `create` or `update` without `idempotent: true` and `resourceConflictContractError` is not safe to retry.
- Pass `context.dbSession` to every repository read and write of such a handler, or the write is saved outside the key's
  transaction. Its tests need `MongoMemoryReplSet`, not `MongoMemoryServer`.
- A version of 0 must also match a record without the field: filter with `matchVersion`, not `{ version }`.
- A web page sends the version from the read that filled its form, never the newest one in the cache.

## Auth

- Build one implementer per access rule. `services/iam-service/src/lib/handlers/implementers.ts` has `open` (signed in) and
  `guarded` (also checks the contract's `intent` against the caller's workspace role with `createRequireIntent`). A public
  procedure skips authentication.
- For a global role instead of a workspace intent, chain `requireRole(...roles)` after
  `createAuthenticateMiddleware(authProvider)`, both from `libs/auth` (the intent guard is in `libs/auth-iam`). `requireRole()` with no roles requires sign-in only.
- Order: rate limit first so refused calls count, then authentication, audit, intent
  ([request lifecycle](../../../docs/request-lifecycle.md)).

## Rate limits

- They are contract meta, not handler code: `rateLimit: { rules: [{ by, limit, windowMs }] }` in `.meta(...)` plus
  `rateLimitContractError` in the errors (`create` in `workspace.contract.ts`).
- `createClientIpRateLimitMiddleware` (`libs/server-setup/src/lib/client-ip-rate-limit.ts`) runs before authentication and
  knows only `by: "ip"`; a rule with any other `by` throws.
- For a per-user limit, add a second `createRateLimitMiddleware` after `authenticate` whose `resolveSubject` returns the
  principal's id for `user` and `undefined` for `ip`, pass `{ otherDimensions: ["user"] }` to the first, and test that the
  limit refuses a call.
- Hash personal data (emails) before it becomes a key. A store failure refuses the call; set `onStoreFailure: "open"` only
  where availability matters more than the limit.

## Check the OpenAPI document

New reusable leaf schemas that the generator would inline go in the service's `src/lib/openapi-schemas.ts`, beside
`appErrorOpenApiCommonSchemas`. Never hand-add error components.

Start the service in the background (`pnpm nx run <name>-service:serve`), fetch the document from its port, stop it, then run
the checker:

```bash
mkdir -p tmp
curl --fail --silent --show-error "http://localhost:$PORT/openapi.json" --output tmp/openapi.json
python3 ${CLAUDE_SKILL_DIR}/scripts/check-openapi.py tmp/openapi.json
```

It must print `0 inline definitions` and `0 duplicate shapes`.
