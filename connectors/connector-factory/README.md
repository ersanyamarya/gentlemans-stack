# @gentlemans-stack/connector-factory

Source-only shared contract for infrastructure connectors.

It defines `Connector`, `ConnectorFactory`, connector health information, and normalized lifecycle
statuses. Adapter packages depend on this package without inheriting another adapter's runtime
dependencies.

## API

- Types: `Connector`, `ConnectorFactory`, `ConnectorInfo`, `HealthCheck`, `Status`.
- `STATUSES`: the allowed status values.

## Commands

- `pnpm nx typecheck connector-factory`
- `pnpm nx test connector-factory`
