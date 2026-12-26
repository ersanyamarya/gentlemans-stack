# contract-kit

Browser-safe conventions for authoring concrete service contracts.

## Install

```bash
pnpm add @gentlemans-stack/contract-kit zod
```

Required peer: `zod` ^4.6.7. There are no optional peers.

The stack packages are released together; upgrade them together.

## Example

```ts
import { createPaginatedResultSchema } from "@gentlemans-stack/contract-kit/pagination";
import { z } from "zod";

const todoPage = createPaginatedResultSchema(z.object({ id: z.string(), title: z.string() }));
const page = todoPage.parse({
	items: [{ id: "1", title: "Ship it" }],
	pageInfo: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
});
console.log(page.items.length); // 1
```

## API

Use the focused subpath exports: `/errors`, `/mutation-result`, `/openapi`, and `/pagination`.

- Error declarations: `defineContractErrors`, `commonContractErrors`, `authenticationContractErrors`, `transportContractErrors`, `rateLimitContractError`, `resourceConflictContractError`, `resourceNotFoundContractError`.
- Pagination: `createPaginatedResultSchema`, `paginationInputSchema`, `pageInfoSchema`.
- Mutation results: `createMutationResultSchema`.
- OpenAPI specs: `withBearerAuthSpec`, `withMutationResultSpec`, `withResponseSchemaSpec`, `appErrorOpenApiCommonSchemas`.
- Types: `ContractErrorDefinition`, `ContractErrors`, `OperationSpec`, `PageInfo`, `PaginationInput`.

## Commands

For contributors to the stack:

```bash
pnpm nx run contract-kit:typecheck   # type-check the package
pnpm nx run contract-kit:test        # run the Vitest suite
```
