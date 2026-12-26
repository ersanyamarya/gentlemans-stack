---
title: Anti-patterns
description: The patterns a reviewer should push back on, where the repo shows the alternative, and what to write instead.
status: verified
---

# Anti-patterns

Each entry has a rule, the place in the repo that shows it, how to spot a violation and what to do instead.

## Classes and inheritance trees

- Rule. Use factory functions, not classes.
- In this repo. Services, libs and domains are factories (see [Composition over inheritance](code-design.md#composition-over-inheritance)). There is one deliberate class,
  `AppError` in `libs/app-errors/src/app-errors/index.ts`, which extends `Error` so it can be thrown and carry a code. No
  other class exists in the source of libs, services, domains, connectors, contracts or models. This is a convention that
  review holds, since no lint rule enforces it.
- How to spot a violation. `class`, `extends`, `this` or `new` of your own type in a new file.
- What to do instead. Write `createX(deps) => ({ ...methods })` and pass dependencies as one named-params object.

## A shared database written by every service

- Rule. One database is shared, but each domain owns its collections, and only IAM writes Better Auth's.
- In this repo. Every service uses one `MONGO_URI` and one `gentlemans-stack` database, so a domain package owns the
  collections for its entity and nothing else (see `domains/todo-domain`). `scripts/checks/check-iam-boundary.mjs` fails when
  another service names Better Auth's collections.
- How to spot a violation. Two services write the same collection, or one domain package reads another's schema.
- What to do instead. Ask the owner. Other services learn who the caller is through `createIamSessionAuthProvider`, which
  calls IAM, and a second service that needs an entity imports its domain package instead of its collection name.

## Leaking driver errors to clients

- Rule. A client sees a public error code it can act on, and never a database message.
- In this repo. `libs/app-errors/src/error-handler/index.ts` turns database, output-validation and unknown failures into
  `INTERNAL_SERVICE_ERROR`, with empty `data` and the generic description from
  `models/app-error-model/src/app-error-model.ts`. It spots a MongoDB driver error by its `Mongo*` name, and keeps the real
  cause in `diagnosticContext` for the log.
- How to spot a violation. A handler catches a driver error and puts its message in the response, or a new public code
  exists for a failure the client cannot act on.
- What to do instead. Let the error reach the handler in `libs/app-errors`, and log the detail.

## Hand-copied code instead of generators

- Rule. New packages and apps are generated.
- In this repo. `tools/nx-plugin/generators` has `model`, `contract`, `domain`, `connector`, `deployable-service`,
  `deployable-web-app`, `mcp-server`, `mobile-app`, `mobile-app-rename` and `docs-site`. The Todo packages are the worked example to point a generator
  at and diff against.
- How to spot a violation. A new package whose `package.json`, tsconfig and project files match another package line for
  line, written with no generator run.
- What to do instead. Run `pnpm nx g @gentlemans-stack/nx-plugin:<generator> --dry-run` first.

## Importing upward across layers

- Rule. A layer imports only from the layers below it.
- In this repo. The `.fallowrc.json` zones are listed under [Separation of concerns and layering](code-design.md#separation-of-concerns-and-layering).
- How to spot a violation. `fallow architecture --only-rules boundaries` fails.
- What to do instead. Move the shared piece down to the lowest layer that both sides may import, or pass it in as a
  parameter.

## Vendor lock-in in the core

- Rule. The core names no cloud. Cloud-specific code lives in `platforms/<cloud>/<pkg>`.
- In this repo. `platforms/gcp/auth-firebase` holds the Firebase `AuthProvider`s and exposes each one through its own
  subpath export, `./admin` and `./jwks`, so a service that does not use Firebase never loads the SDK. The `platforms` zone
  in `.fallowrc.json` lets a platform import foundation libs and models, and the core has no rule that lets it import a
  platform. The vendor-neutral `createJwtAuthProvider` ships in `libs/auth` instead.
- How to spot a violation. A `models/`, `libs/`, `connectors/`, `contracts/` or `domains/` file names GCP, Firebase or AWS.
- What to do instead. Define a port in the core and write the adapter under `platforms/`.

## Magic strings for errors

- Rule. Error codes come from one typed list.
- In this repo. `models/app-error-model/src/app-error-model.ts` defines each public code with its status and metadata.
  `AppError` takes the code as a typed argument, as in `new AppError("RESOURCE_NOT_FOUND", { resource: "todo" })` in
  `services/todo-service/src/lib/create-app.ts`, so an unknown code does not compile.
- How to spot a violation. A string literal such as `"not_found"` thrown or compared, or an error status written as a bare
  number in a handler.
- What to do instead. Add the code to `models/app-error-model` and throw `AppError` with it.

## console.log

- Rule. Log through evlog, with a request-scoped logger.
- In this repo. The request logger travels in the oRPC context as `context.logger`, as `libs/server-setup/src/lib/orpc-server.ts` shows, and start-up code uses the `log` export of evlog as `topLogger`, for
  example in `services/todo-service/src/main.ts`. Biome's `noConsole` rule is off in the ultracite preset, so nothing
  fails the build if you write `console.log`. The source of libs, services, domains, connectors, contracts and models has
  no console calls outside tests. Build-time scripts under `scripts/` do use `console.log`.
- How to spot a violation. A `console.` call in `libs/`, `services/`, `domains/` or `connectors/`.
- What to do instead. Use the request logger from context, or `topLogger` at start-up.

## Barrel abuse

- Rule. Use a barrel for a package's public entry point, and subpath exports for distinct concerns.
- In this repo. `libs/cache/package.json` exports `./*` from `src/lib`, so code imports
  `@gentlemans-stack/cache/cache-store` and `@gentlemans-stack/cache/cache.middleware` and loads only what it uses.
  `libs/contract-kit/package.json` exports `./errors` for the error helpers. Barrels are allowed (Ultracite's preset leaves `noBarrelFile`
  off), for example the `index.ts` of `models/todo-model`.
- How to spot a violation. A barrel that re-exports a whole package so that importing one function loads a vendor SDK it
  does not need.
- What to do instead. Add a subpath export for the separate concern, as `platforms/gcp/auth-firebase` does.
