---
name: app-errors
description: "Understand and update this repo's public error model, contract declarations, and backend error handling. Use when changing error codes, metadata, statuses, contract errors, OpenAPI schemas, normalization, or diagnostics."
argument-hint: "Describe the error change, e.g. add a new unauthorized cause or update an error metadata schema"
---

# App Errors

The public codes, their statuses and the throwing rules are in [errors](../../../docs/errors.md); read it first.

| Owner | Holds |
| --- | --- |
| `models/app-error-model` | Public codes, names, statuses, metadata schemas and reason enums (browser-safe) |
| `libs/contract-kit/src/errors.ts` | `defineContractErrors`, the shared error sets and the OpenAPI error schemas |
| `libs/app-errors` | Backend only: `AppError`, classification, normalization, private context and internal codes |
| `libs/server-setup` | Logs and sends the error; normalizes the OpenAPI components |

## Change a public error

1. Reuse an existing code with metadata before adding one: a missing workspace is `RESOURCE_NOT_FOUND` with
   `{ resource: "workspace" }`, not `WORKSPACE_NOT_FOUND`.
2. In `models/app-error-model`, register the code with a description, metadata schema (with a stable
   `.meta({ id: "PascalName" })`), name, `openApiComponentName` and numeric status. A typed reason gets its own enum, also
   with an id. Codes with the same payload shape share a schema.
3. Contracts: add the code to the `defineContractErrors(...)` set, or a derived set, and reference the set in `.errors(...)`.
   Never repeat a status or schema inline, and declare only what the procedure can return.
4. A nested reusable schema (a reason, an issue) is also registered in `appErrorOpenApiCommonSchemas`, or it is inlined.
   Services do not duplicate the components.
5. Typecheck `app-errors`, the contracts and the services that use it. If the OpenAPI document changes, run the checker in the
   `api-endpoints` skill.

## Gotchas

- There is deliberately no public `CONFIGURATION_ERROR`, `MONGO_DB_ERROR` or `UNKNOWN_ERROR`: their payloads leak internals.
  `handleError` keeps them as the private `internalErrorCode` with a `diagnosticContext`; neither ever reaches a response.
- A misconfiguration found at request time (a procedure with no RBAC intent) is
  `new AppError("INTERNAL_SERVICE_ERROR", {}, { cause: "missing_rbac_intent", ... })`.
- `SYNTAX_ERROR` is only for a body that is not JSON; a `SyntaxError` thrown inside a procedure is an internal failure.
- A state conflict is `RESOURCE_CONFLICT` with `{ cause, resource }`, declared with `resourceConflictContractError`.
- `libs/auth` throws `USER_UNAUTHENTICATED` (`missing_token`, `invalid_token`) and `USER_UNAUTHORIZED`
  (`insufficient_role`).
- The `cause` of `USER_UNAUTHORIZED` and `RESOURCE_CONFLICT` is an open string: a product adds its own without changing the
  model. The enums in `app-error-model` list only the stack's causes.
