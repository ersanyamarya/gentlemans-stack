---
name: app-errors
description: "Understand and update this repo's public error model, contract declarations, and backend error handling. Use when changing error codes, metadata, statuses, contract errors, OpenAPI schemas, normalization, or diagnostics."
argument-hint: "Describe the error change, e.g. add a new unauthorized cause or update an error metadata schema"
---

# App Errors

> Examples use the Todo resource from the gentlemans-stack template (`models/todo-model`, `contracts/todo-contracts`, `domains/todo-domain`, `services/todo-service`). If this repo has no Todo, use the reference resource its CLAUDE.md names, or the closest existing resource in the same layer, and keep the same pattern.

Use this skill when changing public error semantics or backend error behavior. Public definitions, contract declarations, and runtime diagnostics intentionally have separate owners.

## When to Use

Use this skill for:

- adding a new application error code or metadata shape
- changing an existing error status or description
- introducing a new auth/authorization cause (e.g. a new `USER_UNAUTHORIZED` cause beyond `insufficient_role`)
- updating contract-level error declarations
- ensuring generated OpenAPI error schemas remain reusable and deduplicated

## Architecture Map

The implementation is split by runtime boundary:

1. `models/app-error-model` — browser-safe public codes, descriptions, names, statuses, metadata schemas, and reason enums.
2. `libs/contract-kit/src/errors.ts` — `defineContractErrors`, reusable error sets, and OpenAPI error schemas derived from the public model.
3. `libs/app-errors` — backend-only `AppError`, runtime classification, normalization, and private diagnostic context/internal codes.
4. `libs/server-setup/src/lib/openapi-schema-normalizer.ts` — post-processing for OpenAPI component deduplication and schema normalization.
5. `contracts/<resource>-contracts/src/*.contract.ts` — contract procedures that declare `.errors(...)` entries built from contract-kit.
6. `domains/*/src/*.repository.ts` and `services/*/src/lib/*` — runtime throwing sites that use `AppError`, e.g. `todo.repository.ts` throwing `AppError("RESOURCE_NOT_FOUND", { resource: "todo" })` when completing/deleting a missing todo.

## Core Rules

- Public error definitions live in `models/app-error-model`; backend-only classification lives in `libs/app-errors`.
- Keep public codes, metadata schemas, reason enums, and component names together in `models/app-error-model`.
- Use existing error codes and causes where possible before introducing a new one — e.g. a "todo not found" case is `RESOURCE_NOT_FOUND` with `{ resource: "todo" }`, not a bespoke `TODO_NOT_FOUND` code.
- Give every reusable schema a stable `.meta({ id: "PascalName" })` value (see `unauthenticatedReasonSchema`'s `.meta({ id: "UnauthenticatedReason" })`).
- Make public metadata schemas explicit and typed. Reuse a shared schema when multiple public codes have the same payload shape.
- `appErrorOpenApiCommonSchemas` in contract-kit derives public components; do not duplicate them in services.
- Never expose `internalErrorCode` or `diagnosticContext` through contracts or HTTP responses.
- If an error is used by contracts, add its code to the relevant `defineContractErrors(...)` call; never repeat its status, description, or metadata schema inline in a contract.
- Keep the generated OpenAPI shape stable; prefer reusable components over duplicated inline schema definitions.

## Workflow

### 1. Inspect the Existing Error Model

Read the relevant files first:

- `models/app-error-model/src/`
- `libs/contract-kit/src/errors.ts`
- `libs/app-errors/src/`
- The contract file(s) that would use the error, e.g. `contracts/todo-contracts/src/todo.contract.ts`
- `libs/server-setup/src/lib/openapi-schema-normalizer.ts`

Look for:

- a similar error code or cause that already exists
- whether a shared metadata schema can be reused
- whether the error should be a common contract error (`commonContractErrors`) or a resource-specific one (a dedicated `defineContractErrors(...)` set, like `resourceNotFoundContractError`)

### 2. Add or Update the Error Definition

In `models/app-error-model`:

- add or update the relevant enum of public causes when the error carries a typed reason
- define a metadata Zod schema with a stable component id
- register the error with a clear description, metadata schema, name, stable component name, and numeric HTTP status

Common patterns already in this codebase:

- auth failures use `unauthenticatedReasonSchema` (`USER_UNAUTHENTICATED`) or `unauthorizedReasonSchema` (`USER_UNAUTHORIZED`) — thrown by `libs/auth`'s `createAuthenticateMiddleware`/`requireRole` (e.g. `AppError("USER_UNAUTHENTICATED", { cause: "missing_token" })`, `AppError("USER_UNAUTHORIZED", { cause: "insufficient_role" })`)
- resource-lookup failures use `resourceNotFoundErrorMetadataSchema` (`RESOURCE_NOT_FOUND`) — thrown by domain repositories, e.g. `todo.repository.ts`
- state conflicts (the resource exists but refuses the operation, e.g. a full squad) use `resourceConflictErrorMetadataSchema` (`RESOURCE_CONFLICT`, 409, `{ cause, resource }`); declare it per procedure with `resourceConflictContractError`; no stack procedure uses it yet
- infrastructure, output-validation and unknown failures are normalized publicly to `INTERNAL_SERVICE_ERROR` (500, `data: {}`) by `handleError`, which keeps `MONGO_DB_ERROR`/`OUTPUT_VALIDATION_ERROR`/`UNKNOWN_ERROR` as the private `internalErrorCode` plus a `diagnosticContext`
- a server-side misconfiguration found at request time (e.g. a procedure with no RBAC intent) is `new AppError("INTERNAL_SERVICE_ERROR", {}, { cause: "missing_rbac_intent", ... })`; there is deliberately no public `CONFIGURATION_ERROR`, `MONGO_DB_ERROR` or `UNKNOWN_ERROR` code, because a client cannot act on them and their payloads leak internals
- a body that is not JSON becomes `SYNTAX_ERROR` (`syntaxErrorMetadataSchema`) in `libs/server-setup`'s request-level interceptor; a `SyntaxError` thrown inside a procedure is an internal failure, not a 400
- validation failures use `validationErrorMetadataSchema`
- rate-limit refusals use `rateLimitExceededErrorMetadataSchema` (`RATE_LIMIT_EXCEEDED`)

### 3. Update Contract Error Wiring

If the error is used by oRPC contracts:

- add its code to the relevant `defineContractErrors(...)` call in `libs/contract-kit/src/errors.ts`, or create a named derived error set when reused
- update the relevant contract file (e.g. `todo.contract.ts`) to reference the error set in `.errors(...)` — see how `todo.contract.ts` builds `base = oc.errors(commonContractErrors)` then `withNotFound = base.errors(resourceNotFoundContractError)` for the procedures that can 404
- keep endpoint error sets explicit: only declare errors that each procedure may actually return

### 4. Register OpenAPI Error Schemas

Error metadata components are derived from `appErrorCodes` automatically. For a reusable nested schema:

- give it a stable `.meta({ id: "PascalName" })` value in the public error model
- register that leaf schema in `appErrorOpenApiCommonSchemas` in contract-kit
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

- the public error is defined once in `models/app-error-model`
- the metadata schema, runtime payload shape, contract status, and OpenAPI metadata component are all derived from that single definition
- reusable nested error schemas are registered separately when needed to prevent inline OpenAPI definitions
- the repo still typechecks after the change

## Common Pitfalls

- adding a public code for a failure the client cannot act on (database, configuration, unknown); throw `INTERNAL_SERVICE_ERROR` with private context instead
- putting a raw driver or exception message in public `metadata`; it belongs in the third (`context`) argument

- putting public schemas in backend-only `libs/app-errors`
- adding a new error code without an `openApiComponentName`
- manually repeating a status or metadata schema in a contract error declaration
- registering only an error metadata wrapper and leaving nested reason or issue schemas inline
- introducing duplicate component names or unstable schema names in OpenAPI output
- forgetting to update the relevant contracts when a shared error set changes
- inventing a new error code (e.g. `TODO_NOT_FOUND`) when an existing one with metadata (e.g. `RESOURCE_NOT_FOUND` + `{ resource: "todo" }`) already covers the case
