# todo-domain

Mongoose persistence boundary for todo.

## API

- `createTodoDomainRepository`: the todo repository (create, read, update, delete).
- `getTodoModel`: the Mongoose model for todos.
- `todoMigrations`: the changes to stored todos, which `todo-service` runs with its `migrate` target.
- Types: `TodoDomainRepository`, `TodoDocument`, `TodoMongooseModel`, `TodoPersistence`.

| File | Exports |
| --- | --- |
| todo.schema.ts | getTodoModel(connection), TodoDocument, TodoMongooseModel |
| todo.migrations.ts | todoMigrations |
| todo.repository.ts | createTodoDomainRepository(connection, logger), TodoDomainRepository, Todo |

The persistence type derives `done`, `ownerId`, `title` and `workspaceId` from the portable `Todo` model, replacing its serialized ID/date representation with Mongoose's `_id` and native timestamps. The Mongoose schema supplies persistence rules such as `title` being required and `done` defaulting to `false`. Model initialization is idempotent and reuses `connection.models.Todo` when already registered.

Todos are scoped to a workspace, with a `{ workspaceId, _id }` index. The repository exposes `list({ cursor?, limit, workspaceId })` (newest first, `{ items, nextCursor? }`), `create({ ownerId, session?, title, workspaceId })`, `findById({ id, workspaceId })` (returns `undefined` when absent), `complete({ id, workspaceId })`, `update({ done?, id, session?, title?, version, workspaceId })` and `delete({ id, version?, workspaceId })`. For maintenance jobs, `countByWorkspace()` returns `{ count, workspaceId }` for every workspace with todos, and `deleteForWorkspace(workspaceId)` removes them all and returns how many. `update` raises the `version` in the write that filters on it; `update` and a `delete` with a `version` throw `RESOURCE_CONFLICT` (`version_outdated`) for a changed todo. Every filter but `countByWorkspace` includes `workspaceId`, so a todo id from another workspace behaves like a missing one. `complete`/`delete` throw an `AppError("RESOURCE_NOT_FOUND", { resource: "todo" })` when no document matches. `todo-service`'s composition root lets that propagate as the contract's declared not-found error.

## Tests

The source-adjacent Vitest suite starts a one-member replica set, uses a dedicated Mongoose connection, clears collections after each test, and closes the connection before stopping the server. It covers every repository method, including the not-found paths.

## Commands

```bash
pnpm nx run todo-domain:typecheck   # type-check the package
pnpm nx run todo-domain:test        # run the Vitest suite
```
