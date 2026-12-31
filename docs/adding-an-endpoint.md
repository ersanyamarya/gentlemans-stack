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

## Calling a new service from the web app

The web app already calls `iam-service` (and `todo-service` while the example is there). For a service generated with
`--auth=iam`, repeat what `apps/<web>/src/lib/iam-orpc.ts` does, in the app:

1. Add the contract and model packages to the app: `pnpm add <contracts> <model> --filter <app> --workspace`, then
   `pnpm nx sync`.
2. Write `src/lib/<x>-orpc.ts`: an `RPCLink` to `VITE_<X>_SERVICE_URL` (default `http://localhost:<port>`) at `/rpc`, with
   `credentials: "include"`, typed `ContractRouterClient<{ <x>: typeof <x>Contract }>`, the key the service's router uses.
3. Add that URL to `CONNECT_ORIGINS` in `src/routes/__root.tsx`, or the Content-Security-Policy blocks the request, and to
   `apiOrigins` in `src/lib/observability.ts`.
4. Add the page as one route file under `src/routes/dashboard/`, and its messages to `messages/en.json` and `messages/de.json`.
5. For a deploy, export `VITE_<X>_SERVICE_URL` in the app's `cloud-run.config.sh`, and set the service's `<X>_IAM_URL` and
   `<X>_TRUSTED_ORIGINS` in its own.

The service already accepts the web app's origin: `<X>_TRUSTED_ORIGINS` is `http://localhost:4200` unless you set it.

## Listing records

A list that can grow comes in pages, so one call cannot read a whole collection. `todos.list` is the example.

- The model has a page schema, `{ items, nextCursor? }`, and constants for the default and largest page size. The cursor schema has
  no `.meta({ id })`: the generated spec marks a query parameter that is a `$ref` as an object, and the Flutter client then
  leaves the call out.
- The contract takes an optional `cursor` and `limit: z.coerce.number().int().min(1).max(MAX).default(DEFAULT)`.
- The repository sorts by `_id`, filters `_id: { $lt: cursor }`, reads `limit + 1` records, and sets `nextCursor` to the last
  returned ID only when the extra one came back. Add an index that starts with the filter and ends with `_id`.
- The web app reads it with `useInfiniteQuery` and `infiniteOptions`, the Flutter app with `AsyncListView`.

## Creating and changing records

A `create` or `update` must be safe to send twice, and an `update` must not overwrite a change its sender has not seen. The
`contract`, `domain` and `deployable-service` generators write both into their example.

- The model has `version: z.number().int().min(0)`, and the Mongoose schema `version: { default: 0, required: true, type: Number }`.
  A record stored without it reads as 0.
- `update` takes `version` in its input. The repository filters on it with `matchVersion`
  (`connectors/mongodb-connector`, `/record-version`) and raises it with `$inc` in the same `findOneAndUpdate`; never read,
  compare and then write. When nothing matched, a missing record is `RESOURCE_NOT_FOUND` and a found one is
  `RESOURCE_CONFLICT` with cause `version_outdated`.
- `create` and `update` set `idempotent: true` in their meta and declare `resourceConflictContractError`. The service chains
  `createIdempotencyMiddleware` (`libs/idempotency`) last, with the MongoDB store and `runInTransaction`, and the handler passes
  `context.dbSession` to every read and write. A handler does nothing else that cannot be repeated, such as sending a mail.
- The client sends an `Idempotency-Key` header, one random UUID per change, and the same one on a retry. After
  `version_outdated` it does not retry by itself: it reads the record again and tells the person.

## Changing stored records

A new required field, or a new form of an old one, needs a migration for the records already stored.

1. Let the code accept both forms. The old version keeps running while the migration does, and so may the new one.
2. Add a step at the end of the domain's list, `domains/<x>-domain/src/<x>.migrations.ts`, with a test. It must be safe to run
   again: filter on the old form. The first one also creates the list, exports it from the domain and hands it to
   `migrate.ts`:

   ```ts
   import type { Migration } from "@gentlemans-stack/mongodb-connector/migrations";

   export const bookmarkMigrations: Migration[] = [
   	{
   		id: "2026-01-31-bookmark-version", // recorded in the database: never change or reuse it
   		up: async ({ db }) => {
   			await db.collection("bookmarks").updateMany({ version: null }, { $set: { version: 0 } });
   		},
   	},
   ];
   ```
3. One service runs the list in its `src/migrate.ts`. Before the deploy, run `pnpm nx run <x>-service:migrate --dry-run`, then
   without the flag.

How the runner locks, records and continues is in the [mongodb-connector README](../connectors/mongodb-connector/README.md#migrations).

The chain each handler runs behind is in [request lifecycle](request-lifecycle.md), and how its errors reach the client is
in [errors](errors.md).
