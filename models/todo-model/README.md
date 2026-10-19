# todo-model

Browser-safe runtime schemas and inferred types for the Todo public representation.

- IDs are 24-character hexadecimal strings.
- Creation dates are ISO 8601 datetime strings.
- The package contains no persistence or transport dependencies.

## API

- `todoSchema`, `todoIdSchema`: the portable todo schema and its ID.
- Type: `Todo`.
