---
name: app-errors
description: "Understand and update this repo's application error codes and metadata. Use when adding, renaming, or changing error codes, causes, statuses, contract error definitions, or OpenAPI error schema registration in libs/app-errors."
argument-hint: "Describe the error change, e.g. add a new unauthorized cause or update an error metadata schema"
---

# App Errors

Use this skill when changing the repository's application error model in `libs/app-errors`. It captures the workflow for adding or updating error codes so the registry-derived contract errors and generated OpenAPI schema stay consistent.

## When to Use

Use this skill for:

- adding a new application error code or metadata shape
- changing an existing error status or description
- introducing a new auth/authorization cause (e.g. a new `USER_UNAUTHORIZED` cause beyond `insufficient_role`)
- updating contract-level error declarations
- ensuring generated OpenAPI error schemas remain reusable and deduplicated

## Architecture Map

The canonical implementation lives in `libs/app-errors`:

1. `libs/app-errors/src/app-errors/codes.ts` — canonical error registry: public description, HTTP status, metadata schema, OpenAPI component name, reason enums, and metadata Zod schemas. Current codes: `CONFIGURATION_ERROR`, `INPUT_VALIDATION_ERROR`, `MONGO_DB_ERROR`, `OUTPUT_VALIDATION_ERROR`, `RESOURCE_NOT_FOUND`, `SYNTAX_ERROR`, `UNKNOWN_ERROR`, `USER_UNAUTHENTICATED`, `USER_UNAUTHORIZED`.
2. `libs/app-errors/src/app-errors/contract-errors.ts` — `defineContractErrors(...)` derives oRPC contract error declarations from the registry; also defines the reusable error sets consumed by contracts: `transportContractErrors`, `commonContractErrors` (transport + auth errors, used as every procedure's `base`), and `resourceNotFoundContractError` (used by procedures that can 404, e.g. Todo's `complete`/`delete`).
3. `libs/app-errors/src/app-errors/openapi.ts` — derives error metadata components from the registry and registers reusable metadata leaf schemas.
4. `libs/server-setup/src/lib/openapi-schema-normalizer.ts` — post-processing for OpenAPI component deduplication and schema normalization.
5. `libs/<resource>-contracts/src/*.contract.ts` (e.g. `libs/todo-contracts/src/todo.contract.ts`) — contract procedures that declare `.errors(...)` entries built from the sets above.
6. `domains/*/src/*.repository.ts` and `services/*/src/lib/*` — runtime throwing sites that use `AppError`, e.g. `todo.repository.ts` throwing `AppError("RESOURCE_NOT_FOUND", { resource: "todo" })` when completing/deleting a missing todo.

## Core Rules

- All error definitions live in `libs/app-errors/src/app-errors/`. Do not add a second parallel error-code module elsewhere.
- Keep the code registry, metadata schemas, reason enums, and error metadata component names in one place: `codes.ts`.
- Use existing error codes and causes where possible before introducing a new one — e.g. a "todo not found" case is `RESOURCE_NOT_FOUND` with `{ resource: "todo" }`, not a bespoke `TODO_NOT_FOUND` code.
- Give every reusable schema a stable `.meta({ id: "PascalName" })` value (see `unauthenticatedReasonZodSchema`'s `.meta({ id: "UnauthenticatedReason" })`).
- Make error metadata schemas explicit and typed. Reuse a shared metadata schema when multiple error codes share the same payload shape (e.g. `genericCauseErrorMetadataZodSchema` is shared by `SYNTAX_ERROR` and `UNKNOWN_ERROR`).
- `appErrorOpenApiCommonSchemas` (in `openapi.ts`) derives every error metadata component from `appErrorCodes`; do not add those entries manually. Register only reusable child schemas — such as a reason enum or validation issue object — that would otherwise be inlined.
- If an error is used by contracts, add its code to the relevant `defineContractErrors(...)` call; never repeat its status, description, or metadata schema inline in a contract.
- Keep the generated OpenAPI shape stable; prefer reusable components over duplicated inline schema definitions.

## Workflow

### 1. Inspect the Existing Error Model

Read the relevant files first:

- `libs/app-errors/src/app-errors/codes.ts`
- `libs/app-errors/src/app-errors/contract-errors.ts`
- `libs/app-errors/src/app-errors/openapi.ts`
- The contract file(s) that would use the error, e.g. `libs/todo-contracts/src/todo.contract.ts`
- `libs/server-setup/src/lib/openapi-schema-normalizer.ts`

Look for:

- a similar error code or cause that already exists
- whether a shared metadata schema can be reused
- whether the error should be a common contract error (`commonContractErrors`) or a resource-specific one (a dedicated `defineContractErrors(...)` set, like `resourceNotFoundContractError`)

### 2. Add or Update the Error Definition

In `libs/app-errors/src/app-errors/codes.ts`:

- add or update the relevant enum of causes when the error carries a typed reason (see `UNAUTHENTICATED_CAUSES`, `UNAUTHORIZED_CAUSES`, `CONFIGURATION_ERROR_CAUSES`)
- define a metadata Zod schema with a stable component id
- register the error in `appErrorCodes` with a clear `description`, the correct `metadata` schema, a meaningful `name`, a stable `openApiComponentName`, and the right HTTP `status`

Common patterns already in this codebase:

- auth failures use `unauthenticatedReasonZodSchema` (`USER_UNAUTHENTICATED`) or `unauthorizedReasonZodSchema` (`USER_UNAUTHORIZED`) — thrown by `libs/auth`'s `createAuthenticateMiddleware`/`requireRole` (e.g. `AppError("USER_UNAUTHENTICATED", { cause: "missing_token" })`, `AppError("USER_UNAUTHORIZED", { cause: "insufficient_role" })`)
- resource-lookup failures use `resourceNotFoundErrorMetadataZodSchema` (`RESOURCE_NOT_FOUND`) — thrown by domain repositories, e.g. `todo.repository.ts`
- config failures use `configurationErrorReasonZodSchema`
- validation failures use `validationErrorMetadataZodSchema`
- generic string causes use `genericCauseErrorMetadataZodSchema`

### 3. Update Contract Error Wiring

If the error is used by oRPC contracts:

- add its code to the relevant `defineContractErrors(...)` call in `contract-errors.ts`, or create a named derived error set there when it is reused across contracts (following the `resourceNotFoundContractError` pattern)
- update the relevant contract file (e.g. `todo.contract.ts`) to reference the error set in `.errors(...)` — see how `todo.contract.ts` builds `base = oc.errors(commonContractErrors)` then `withNotFound = base.errors(resourceNotFoundContractError)` for the procedures that can 404
- keep endpoint error sets explicit: only declare errors that each procedure may actually return

### 4. Register OpenAPI Error Schemas

Error metadata components are derived from `appErrorCodes` automatically. For a reusable nested schema:

- give it a stable `.meta({ id: "PascalName" })` value in `codes.ts`
- register that leaf schema in `appErrorOpenApiCommonSchemas` in `openapi.ts`
- validate that the generated document has no inline or duplicate definitions (see the `api-endpoints` skill's OpenAPI checker)

### 5. Update Runtime Throw Sites

If the change affects runtime behavior:

- use `AppError` at the relevant repository, middleware, or handler layer (e.g. `throw new AppError("RESOURCE_NOT_FOUND", { resource: "todo" })`)
- pass the correct error code plus matching metadata
- keep the error payload shape consistent with the metadata schema

### 6. Verify the Change

```bash
pnpm nx run app-errors:typecheck
```

If contracts or service wiring changed, also run the relevant package typechecks:

```bash
pnpm nx run <resource>-contracts:typecheck
pnpm nx run <name>-service:typecheck
```

If the OpenAPI spec is affected, start the service and validate the generated document (see the `api-endpoints` skill's verification steps).

## Quality Criteria

A change is complete when:

- the error is defined once in `appErrorCodes`
- the metadata schema, runtime payload shape, contract status, and OpenAPI metadata component are all derived from that single definition
- reusable nested error schemas are registered separately when needed to prevent inline OpenAPI definitions
- the repo still typechecks after the change

## Common Pitfalls

- creating a second error-code module instead of extending `libs/app-errors`
- adding a new error code without an `openApiComponentName`
- manually repeating a status or metadata schema in a contract error declaration
- registering only an error metadata wrapper and leaving nested reason or issue schemas inline
- introducing duplicate component names or unstable schema names in OpenAPI output
- forgetting to update the relevant contracts when a shared error set changes
- inventing a new error code (e.g. `TODO_NOT_FOUND`) when an existing one with metadata (e.g. `RESOURCE_NOT_FOUND` + `{ resource: "todo" }`) already covers the case
