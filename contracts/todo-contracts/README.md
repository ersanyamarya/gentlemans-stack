# @gentlemans-stack/todo-contracts

oRPC contract for **todo**: the typed request/response surface `todo-service` implements and clients call against.

## API

- `todoContract`: the oRPC contract for todo procedures.
- `createTodoInputSchema`, `deleteTodoResultSchema`: request and result schemas.
- Type: `TodoContractMeta`.

## What's in here

| File | Exports |
| --- | --- |
| todo.contract.ts | todoContract, createTodoInputSchema, deleteTodoResultSchema |

`todoContract` has four procedures over the portable `Todo` model (`id`, `title`, `done`, `createdAt`):

- `list` — `GET /` — no input, returns every todo.
- `create` — `POST /` — `{ title }` in, the created todo out.
- `complete` — `POST /{id}/complete` — marks a todo done.
- `delete` — `DELETE /{id}` — removes a todo.

`create` declares `rateLimitContractError` (429) and a per-IP `rateLimit` rule of 30 calls per minute. `complete` and `delete` also declare `resourceNotFoundContractError` for the missing-id case. This is the worked example referenced from `CLAUDE.md`'s "adding an endpoint" recipe.

The named input/result schemas are registered by `todo-service` as reusable OpenAPI components;
portable entity schemas remain owned by `@gentlemans-stack/todo-model`.