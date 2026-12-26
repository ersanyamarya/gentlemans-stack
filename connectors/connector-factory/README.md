# connector-factory

Source-only shared contract for infrastructure connectors. It defines `Connector`, `ConnectorFactory`, connector health information, and normalized lifecycle statuses, so adapter packages depend on it without inheriting another adapter's runtime dependencies.

## Install

```bash
pnpm add @gentlemans-stack/connector-factory evlog
```

Required peer: `evlog` ^2.41.0. The `Log` logger type comes from it.

The stack packages are released together; upgrade them together.

## Example

```ts
import type { Connector } from "@gentlemans-stack/connector-factory";

const store = new Map<string, string>();

const cache: Connector<Map<string, string>> = {
	connect: () => ({ healthCheck: () => ({ connected: true, status: "connected" }), name: "cache" }),
	disconnect: () => {},
	getConnection: () => store,
};
```

## API

- Types: `Connector`, `ConnectorFactory`, `ConnectorInfo`, `HealthCheck`, `Status`.
- `STATUSES`: the allowed status values.

## Contributor commands

```bash
pnpm nx run connector-factory:typecheck   # type-check the package
pnpm nx run connector-factory:test        # run the Vitest suite
```
