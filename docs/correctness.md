---
title: Data and correctness
description: "Transactions, idempotency, fail-fast configuration and least privilege: what the stack guarantees and what it does not yet."
status: verified
---

# Data and correctness

What the stack guarantees about data and access, and the one guarantee it does not make yet.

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

A procedure with `idempotent` in its contract meta runs once per `Idempotency-Key` and replays its first response to a retry.
Only `todo.create` opts in today; see [libs/idempotency](../libs/idempotency/README.md), whose MongoDB store can also commit the
saved response in the same transaction as the write. It is not a guarantee: `todo-service`
keeps the keys in Redis and runs the call unprotected while Redis is down, so a retry during an outage can create a duplicate.
A procedure where a duplicate does real harm, such as a payment, should leave `onStoreFailure` at `closed`. Optimistic
concurrency on edits is not built; it is in the [backlog](backlog.md).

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
