# @gentlemans-stack/todo-domain

Mongoose persistence boundary for **todo**.

## What's in here

| File | Exports |
| --- | --- |
| todo.schema.ts | getTodoModel(connection), TodoDocument, TodoMongooseModel |
| todo.repository.ts | createTodoDomainRepository(connection, logger), TodoDomainRepository, Todo |

The model is idempotent: it reuses `connection.models.Todo` if already registered. `title` (required) and `done` (default `false`) are the only fields beyond Mongoose's own `_id`/`timestamps`.

The repository exposes `list`, `create(title)`, `complete(id)`, and `delete(id)`. `complete`/`delete` throw an `AppError("RESOURCE_NOT_FOUND", { resource: "todo" })` when the id doesn't match a document — `todo-service`'s composition root lets that propagate as the contract's declared not-found error.

## Tests

The source-adjacent Vitest suite starts one MongoMemoryServer, uses a dedicated Mongoose connection, clears collections after each test, and closes the connection before stopping the server. It covers every repository method, including the not-found paths.
