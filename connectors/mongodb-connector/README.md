# @gentlemans-stack/mongodb-connector

Source-only Mongoose connection adapter.

`createMongoDBConnector(logger, config)` opens and closes a Mongoose `Connection`, exposes it to
domain repositories, and reports normalized connection health. This package owns only the
MongoDB/Mongoose dependency set.

## Commands

- `pnpm nx typecheck mongodb-connector`
- `pnpm nx test mongodb-connector`
