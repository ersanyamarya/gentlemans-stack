---
title: Data and correctness
description: "Transactions, idempotency, record versions, fail-fast configuration and least privilege: what the stack guarantees."
status: verified
---

# Data and correctness

What the stack guarantees about data and access.

## ACID

- Rule. A change that must be atomic with another change runs in one transaction.
- In this repo. A role change or member removal and its audit row commit or abort together. The repository method in
  `domains/workspace-domain/src/workspace.repository.ts` runs the update through `runInTransaction` and calls an `audit`
  hook with the session. The hook type, `MemberAuditHook` in `domains/workspace-domain/src/audit-hook.ts`, says the hook must
  write only through that session. Accepting an invite works the same way in
  `domains/workspace-domain/src/invitation.repository.ts`: the user joins the workspace and the invite is marked used in one
  transaction, and the audit row is part of it. MongoDB transactions need a replica set, which is why `LOCAL_INFRA/docker-compose.yml`
  starts a single-node replica set.
- How to spot a violation. Two writes that must agree are made one after the other with no session, or an audit write
  happens outside the transaction it describes.

## Idempotency

- Rule. A change sent twice is applied once.
- In this repo. A procedure with `idempotent` in its contract meta runs once per `Idempotency-Key` and replays its first
  response to a retry, for 30 days. `create` and `update` of todos and workspaces opt in. The keys and responses are in
  MongoDB ([libs/idempotency](../libs/idempotency/README.md)) and are saved in the same transaction as the write, and a
  service refuses the call when it cannot save them. The header is optional, so a call without it is not protected.
- How to spot a violation. A handler of an `idempotent` procedure writes without `context.dbSession`, or sends a mail.

## Record versions

- Rule. An edit made from an old read never overwrites a newer one.
- In this repo. A todo and a workspace have a `version`. `update` requires the one that was read, and the repository filters
  on it and raises it in one write, so of two edits exactly one succeeds. The other gets `RESOURCE_CONFLICT` with cause
  `version_outdated` (see [errors](errors.md)). It counts the fields `update` can change: member changes do not raise a
  workspace's version.
- How to spot a violation. A repository reads a record, compares the version and then writes, or an update does not raise it.

## Fail-fast configuration

- Rule. Read the environment once, at start-up, through a schema, and stop if it is wrong.
- In this repo. `loadConfigFromEnv` in `libs/configuration/src/lib/configuration.ts` parses the environment with a Zod
  schema and throws an error that names each bad variable. `services/todo-service/src/main.ts` calls
  `loadTodoServiceConfig()` first, before it connects to anything.
- How to spot a violation. `process.env` is read inside business logic, or a missing variable becomes a silent default that
  hides a deploy mistake.

## Least privilege

- Rule. Each service and each user gets access to the data it needs and nothing more.
- In this repo. Better Auth's collections hold password hashes, and only `services/iam-service` reads them. `pnpm
  check:iam-boundary` runs `scripts/checks/check-iam-boundary.mjs`, which fails when code outside that service names those
  collections. `IAM_SERVICE_AUTH_DATABASE_NAME`, read in `services/iam-service/src/lib/config/index.ts`, puts them in their
  own database, so other services can be given a Mongo user with no access to it. When it is unset, everything shares one
  database, as the [IAM service README](../services/iam-service/README.md) says.
- How to spot a violation. A service reads another service's collections, or a Mongo user can reach more databases than its
  service uses.
