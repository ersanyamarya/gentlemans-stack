# @gentlemans-stack/contract-kit

Browser-safe conventions for authoring concrete service contracts.

Use the focused subpath exports: `/errors`, `/mutation-result`, `/openapi`, and `/pagination`.

## API

- Error declarations: `defineContractErrors`, `commonContractErrors`, `authenticationContractErrors`, `transportContractErrors`, `rateLimitContractError`, `resourceConflictContractError`, `resourceNotFoundContractError`.
- Pagination: `createPaginatedResultSchema`, `paginationInputSchema`, `pageInfoSchema`.
- Mutation results: `createMutationResultSchema`.
- OpenAPI specs: `withBearerAuthSpec`, `withMutationResultSpec`, `withResponseSchemaSpec`, `appErrorOpenApiCommonSchemas`.
- Types: `ContractErrorDefinition`, `ContractErrors`, `OperationSpec`, `PageInfo`, `PaginationInput`.
