# app-error-model

Browser-safe public application error definitions shared by contracts, clients, and backend error handling.

The package exports canonical error codes, metadata schemas, descriptions, names, and numeric HTTP statuses. It has no backend runtime dependencies.

## Install

```bash
pnpm add @gentlemans-stack/app-error-model zod
```

Required peer: `zod` ^4.6.7. There are no optional peers.

The stack packages are released together; upgrade them together.

## Example

```ts
import { appErrorDefinitions } from "@gentlemans-stack/app-error-model";

console.log(appErrorDefinitions.RESOURCE_NOT_FOUND);
```

## API

- `appErrorDefinitions`: every public error code and its metadata.
- Metadata schemas: `validationErrorMetadataSchema`, `resourceNotFoundErrorMetadataSchema`, `resourceConflictErrorMetadataSchema`, `rateLimitExceededErrorMetadataSchema`, and the others with the `ErrorMetadataSchema` suffix.
- Types: `AppErrorCode`, `AppErrorMetadata`.

### Codes

`RATE_LIMIT_EXCEEDED` (429) is returned when `rate-limit` refuses a call. Its metadata is `{ cause: string }` (`RateLimitExceededErrorMetadata`). The `Retry-After` header carries the wait time.

`RESOURCE_CONFLICT` (409) is returned when the resource exists but its state refuses the operation. Its metadata is
`{ cause: string, resource: string }` (`ResourceConflictErrorMetadata`), for example `{ cause: "already_full", resource: "squad" }`. `cause`
stays an open string so a product can add its own; `resourceConflictReasonSchema` (`ResourceConflictReason`) names the
stack's own: `already_member`, `already_owner`, `invite_expired`, `invite_used`, `last_owner`.

## Commands

For contributors to the stack:

```bash
pnpm nx run app-error-model:typecheck   # type-check the package
pnpm nx run app-error-model:test        # run the Vitest suite
```
