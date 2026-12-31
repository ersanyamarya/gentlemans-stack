# todo-contracts

oRPC contract for todo: the typed request/response surface `todo-service` implements and clients call against.

## API

- `todoContract`: the oRPC contract for todo procedures.
- `createTodoInputSchema`, `listTodosInputSchema`, `updateTodoInputSchema`, `deleteTodoInputSchema`, `deleteTodoResultSchema`: request and result schemas.
- Type: `TodoContractMeta` (cache tags, rate limit, and `intent`, the `WorkspaceIntent` a caller's role must allow).

| File | Exports |
| --- | --- |
| todo.contract.ts | todoContract, createTodoInputSchema, listTodosInputSchema, updateTodoInputSchema, deleteTodoInputSchema, deleteTodoResultSchema |

`todoContract` has five procedures over the portable `Todo` model (`id`, `title`, `done`, `createdAt`, `ownerId`, `version`, `workspaceId`). Every input carries `workspaceId`, and every procedure declares the intent its `intent` meta names (checked by `createRequireIntent` in `todo-service`).

- `list` (`GET /`): `{ cursor?, limit?, workspaceId }` in, a page of the workspace's todos out (`{ items, nextCursor? }`), newest first. `limit` is 50 by default and at most 100; send `nextCursor` as `cursor` for the next page. Intent `todo:read`.
- `create` (`POST /`): `{ title, workspaceId }` in, the created todo out. A title has at most 500 characters. Intent `todo:create`.
- `update` (`PATCH /{id}`): `{ version, workspaceId }` and `title`, `done` or both. Intent `todo:update`.
- `complete` (`POST /{id}/complete`): marks a todo done. Intent `todo:complete`.
- `delete` (`DELETE /{id}`): removes a todo, and takes an optional `version`. Intent `todo:delete`; a `member` may delete only their own todos (the handler enforces that).

`create` and `update` are `idempotent` (they take an `Idempotency-Key`). An old `version` is `RESOURCE_CONFLICT` with cause
`version_outdated`.

`create` declares `rateLimitContractError` (429) and a per-IP `rateLimit` rule of 30 calls per minute. `complete` and `delete` also declare `resourceNotFoundContractError` for the missing-id case. This is the worked example referenced from `CLAUDE.md`'s "adding an endpoint" recipe.

The named input/result schemas are registered by `todo-service` as reusable OpenAPI components;
portable entity schemas remain owned by `todo-model`.

## Commands

```bash
pnpm nx run todo-contracts:typecheck   # type-check the package
```
