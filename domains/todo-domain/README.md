# @gentlemans-stack/todo-domain

Mongoose persistence boundary for **todo**.

## API

- `createTodoDomainRepository`: the todo repository (create, read, update, delete).
- `getTodoModel`: the Mongoose model for todos.
- Types: `TodoDomainRepository`, `TodoDocument`, `TodoMongooseModel`, `TodoPersistence`.

## What's in here

| File | Exports |
| --- | --- |
| todo.schema.ts | getTodoModel(connection), TodoDocument, TodoMongooseModel |
| todo.repository.ts | createTodoDomainRepository(connection, logger), TodoDomainRepository, Todo |

The persistence type derives `title` and `done` from the portable `Todo` model, replacing its serialized ID/date representation with Mongoose's `_id` and native timestamps. The Mongoose schema supplies persistence rules such as `title` being required and `done` defaulting to `false`. Model initialization is idempotent and reuses `connection.models.Todo` when already registered.

The repository exposes `list`, `create(title)`, `complete(id)`, and `delete(id)`. `complete`/`delete` throw an `AppError("RESOURCE_NOT_FOUND", { resource: "todo" })` when the id doesn't match a document — `todo-service`'s composition root lets that propagate as the contract's declared not-found error.

## Tests

The source-adjacent Vitest suite starts one MongoMemoryServer, uses a dedicated Mongoose connection, clears collections after each test, and closes the connection before stopping the server. It covers every repository method, including the not-found paths.
