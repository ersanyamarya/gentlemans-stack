---
title: Code design
description: SOLID, DRY, YAGNI, layering, composition and ports and adapters, each shown in a file of this repo.
status: verified
---

# Code design

Each entry has a rule, the place in the repo that shows it, and a way to spot a violation.

## SOLID

### Single responsibility

- Rule. A package does one job, and a file inside it does one part of that job.
- In this repo. `libs/rate-limit/src/lib` splits the work into `rate-limit-provider.ts` (the storage port),
  `rate-limiter.ts` (the limit logic) and `rate-limit.middleware.ts` (the oRPC glue). A `domains/*` package is a Mongoose
  schema and a repository, and the fallow `domains` zone in `.fallowrc.json` only lets it import foundation libs, models and
  other domains, so it cannot reach HTTP or contracts.
- How to spot a violation. You need the word "and" to describe a package, a repository method also formats an HTTP response,
  or a lib starts importing from a layer above it.

### Open/closed

- Rule. Add behavior by adding a procedure or a middleware, not by editing code that already works.
- In this repo. In `services/todo-service/src/lib/create-app.ts` each cross-cutting concern is one `.use(...)` in a chain
  (rate limit, authenticate, audit, intent guard, trace, cache). Adding a new concern is one more line, and adding an
  endpoint is a new key in the router.
- How to spot a violation. A change to one endpoint edits a shared function, or you add an `if (procedure === "x")` branch
  to a middleware that every procedure runs.

### Liskov substitution

- Rule. Any implementation of a port must behave as its type promises, so a caller never needs to know which one it got.
- In this repo. `libs/cache/src/lib/memory-cache-provider.ts` and `redis-cache-provider.ts` both return a `CacheProvider`
  and both validate TTLs with the same `assertValidCacheTtl`. For rate limits,
  `libs/rate-limit/src/lib/memory-rate-limit-provider.ts`, `redis-rate-limit-provider.ts` and
  `connectors/mongodb-connector/src/mongo-rate-limit-provider.ts` all return a `RateLimitProvider`. The service in
  `create-app.ts` never learns which one is behind its `rateLimiter`.
- How to spot a violation. A caller checks which provider it has, a provider throws an error the others do not, or one
  provider ignores part of the contract (for example a TTL).

### Interface segregation

- Rule. A port has the fewest methods its callers need.
- In this repo. `AuthProvider` in `libs/auth/src/provider.ts` has one method, `verifyToken`. `RateLimitProvider` has one
  method, `hit`, and `RateLimiter` has one, `check` (both in `libs/rate-limit/src/lib/rate-limit-provider.ts`).
  `CacheProvider` stores strings, and `CacheStore` in `libs/cache/src/lib/cache-store.ts` adds JSON, tags and stats on top,
  so a provider author does not implement those.
- How to spot a violation. An adapter has to implement methods it does not use, or a test double needs more than a few
  lines.

### Dependency inversion

- Rule. High-level code receives what it needs and depends on a type, not on a concrete adapter.
- In this repo. `createTodoServiceApp` in `services/todo-service/src/lib/create-app.ts` takes `authProvider`, `cache` and
  `rateLimiter` as parameters. `services/todo-service/src/main.ts` is where the concrete ones are chosen and passed in.
- How to spot a violation. A handler or lib imports a driver (ioredis, Mongoose, a cloud SDK) directly, or builds its own
  client inside a function that should be given one.

## Other principles

### DRY

- Rule. A fact is written in one place and everything else is derived from it.
- In this repo. `models/todo-model/src/todo-model.ts` defines `todoSchema` once and exports its type with `z.infer`.
  `contracts/todo-contracts/src/todo.contract.ts` uses the same schema as procedure output, and
  `services/todo-service/src/lib/openapi-schemas.ts` turns it into an OpenAPI component. Forms are different on purpose: a
  form is rarely the API payload, so it keeps its own schema and reuses shared limits, for example `WORKSPACE_NAME_MAX_LENGTH`
  from `models/workspace-model/src/workspace-model.ts`, used in `apps/todo-ui/src/lib/form-schemas.ts`.
- How to spot a violation. A type, a limit or an error code is written twice, or a hand-written interface mirrors a Zod
  schema.

### YAGNI and KISS

- Rule. Build the least that works, and build it only when it is needed.
- In this repo. The checklist in "Implementation principles" in [AGENTS.md](../AGENTS.md) runs from "does this need to
  exist" to "the minimum that works". The backlog shows the rule at work: `docs/backlog.md` says BullMQ queues are planned
  and that BullMQ is not a dependency, so no queue code exists yet.
- How to spot a violation. A flag, an option or an abstraction that has one caller, or code added for a feature that is only
  on the roadmap.

### Separation of concerns and layering

- Rule. Dependencies point down the layers, and a layer never imports one above it.
- In this repo. The layers are in [layers](layers.md). `.fallowrc.json` defines a zone for each layer with the
  zones it may import, for example `domains` may use only `domains`, `foundation`, `models` and `standalone-libs`, and
  `boundary-violation` is set to `error`. `fallow architecture --boundaries` exits non-zero on a breach.
- How to spot a violation. A model imports a lib, a domain imports a contract, or a lib imports a service. Run the fallow
  boundary check after any change to imports.

### Composition over inheritance

- Rule. Build behavior by combining functions, not by extending classes.
- In this repo. The code is factory functions, `createX(deps) => ({ ...methods })`: `createTodoServiceApp`,
  `createMemoryCacheProvider` and `createRedisCacheProvider` are examples. Variation comes from passing a different
  dependency, as in the Liskov entry above.
- How to spot a violation. A new `class`, an `extends`, a `this`, or a constructor that takes dependencies.

### Ports and adapters

- Rule. The core defines a port, and an adapter at the edge implements it.
- In this repo. `connectors/` holds the adapters to infrastructure. `libs/rate-limit` defines the `RateLimitProvider` port,
  and `connectors/mongodb-connector/src/mongo-rate-limit-provider.ts` is an adapter that implements it on MongoDB. The
  lib never imports the connector. `createRedisCacheProvider` in `libs/cache` is handed a connected client and does not
  own the connection.
- How to spot a violation. A lib creates its own connection, or a connector imports a lib to reach into its internals
  instead of implementing its port.
