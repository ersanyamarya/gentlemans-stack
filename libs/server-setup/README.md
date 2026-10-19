# @gentlemans-stack/server-setup

Hono transport for an oRPC router: `serviceServerApp` mounts the OpenAPI handler (`/api`), the RPC handler (`/rpc`), health at `healthRoute` (default `/`; move it when `/` belongs to a UI), `/openapi.json` and `/docs`, and `createOrpcServer` builds the handlers and the OpenAPI document. Also exports the request `context`, `exceptions`, `graceful-shutdown` and `free-port` (`findFreePort({ from, host, attempts?, exclude? })`: the first port from `from` upward that `host` can listen on; `exclude` holds ports already picked but not listening yet).

## API

- `createOrpcServer`, `serviceServerApp`: build the HTTP server for a service.
- `createOpenApiNormalizer`: normalizes the generated OpenAPI document (config: `OpenApiNormalizerOptions`).
- `findFreePort`, `gracefulShutdown`, `handleUncaughtException`, `handleUnhandledRejection`: process helpers.
- `exceptions`, `./context`: error and request-context helpers.

## Errors

Every error a procedure throws goes through `handleError` from `@gentlemans-stack/app-errors`: the full classification is logged
with the request's logger, and only the public code, status, message and `data` reach the client. A request body that is not
JSON fails while oRPC decodes the input, before any procedure runs; a request-level interceptor sends it through the same path as
`SYNTAX_ERROR` (400), which `transportContractErrors` declares on every contract.

## OpenAPI normalizer

The generated document is post-processed by `createOpenApiNormalizer(options)`. It returns `(spec) => spec` and is wired through the optional `openApiNormalizer` option of `serviceServerApp` and `createOrpcServer`. With no option you get the stack behaviour; every key below is optional and product-specific, so it lives in the service, not here.

| Option | What it does | Default |
| --- | --- | --- |
| `arrayObjectIdProperties` | Property names whose array items become `$ref MongoObjectId` | `["_ids"]` |
| `componentSchemaOverrides` | Component schemas replaced wholesale when present, e.g. a numeric enum Zod emits without `type` (the Dart generator needs `type: "integer"`) | `MongoObjectId` only |
| `defaultedEnumComponentNames` | Shared enum components with a Zod `.default(...)`; `required` is restored on response schemas (not `Create*`/`Update*` inputs) | none |
| `operationResponseSchemas` | `{ method, path, schema }` entries merged into one operation's 200 JSON response, in key order; an `undefined` value removes a key | none |
| `scalarObjectIdProperties` | Property names that become `$ref MongoObjectId` | `["_id", "userId"]` |

```ts
serviceServerApp(router, {
	// ...
	openApiNormalizer: {
		componentSchemaOverrides: { Qos: { default: 0, enum: [0, 1, 2], type: "integer" } },
		scalarObjectIdProperties: ["_id", "workspaceId"],
	},
});
```

Always on, whatever the config:

- inline objects and enums identical to a component are replaced by a `$ref`, and `*ErrorMetadata` duplicates are collapsed;
- oRPC error unions become a `discriminator` over `ORPCError_<code>` components;
- `withMutationResultSpec` and `withResponseSchemaSpec` operations point at `MutationResult` / the named component (a list endpoint keeps its array and names only `items`);
- colon/dash-delimited string enums get `x-enum-varnames`.
