# connector-factory

Source-only shared contract for infrastructure connectors. It defines `Connector`, `ConnectorFactory`, connector health information, and normalized lifecycle statuses, so adapter packages depend on it without inheriting another adapter's runtime dependencies.

## API

- Types: `Connector`, `ConnectorFactory`, `ConnectorInfo`, `HealthCheck`, `Status`.
- `STATUSES`: the allowed status values.

## Commands

```bash
pnpm nx run connector-factory:typecheck   # type-check the package
pnpm nx run connector-factory:test        # run the Vitest suite
```
