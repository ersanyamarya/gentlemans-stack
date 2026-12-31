# todo-model

Browser-safe runtime schemas and inferred types for the todo public representation.

## API

- `todoSchema`, `todoIdSchema`: the portable todo schema and its ID. `todoCursorSchema` is the ID as a list cursor.
- `todoPageSchema`: one page of a list, `{ items, nextCursor? }`.
- `TODO_TITLE_MAX_LENGTH` (500), `TODO_LIST_DEFAULT_LIMIT` (50), `TODO_LIST_MAX_LIMIT` (100).
- Types: `Todo`, `TodoPage`.
- IDs are 24-character hexadecimal strings.
- A todo belongs to a workspace (`workspaceId`, `workspaceIdSchema` from `workspace-model`) and records who created it (`ownerId`, the IAM user id). Both are required, so a todo stored before workspaces existed does not parse.
- Creation dates are ISO 8601 datetime strings.
- `version` is a whole number from 0 that every edit raises.
- The package contains no persistence or transport dependencies.

## Commands

```bash
pnpm nx run todo-model:typecheck   # type-check the package
pnpm nx run todo-model:test        # run the Vitest suite
```
