---
title: "The job queue needs the Redis INFO command, which our restricted users block"
author: Sanyam
date: 2026-12-24
branch: feat/idempotency-keys
cost: { minutes: 3, tokens: 220466 }
id: l-41f1ca84
scope: repo
status: active
src: agent
touches:
  - ".fallowrc.json"
  - README.md
  - apps/todo-mobile/lib/data/api/iam/iam_api.dart
  - apps/todo-mobile/lib/data/api/todo/default_client/api_client.dart
  - apps/todo-mobile/lib/data/api/todo/todo_api.dart
  - apps/todo-mobile/schemes/iam.json
  - apps/todo-mobile/schemes/todo.json
  - apps/todo-ui/src/features/todos/todo-list.spec.tsx
  - apps/todo-ui/src/features/todos/todo-list.tsx
  - apps/todo-ui/src/lib/orpc.ts
---

## Decided
- A service that runs the queue needs `+info` added to its Redis user. With only that added, queueing, retry with backoff and completion worked (spike with bullmq 6.9.1 and ioredis 6.2.0).

## Tried and ruled out
- The same rules as the todo-service user (`+@all -@dangerous`): every queue call fails with NOPERM on `info`.

## Watch out
- Without the permission the worker retries in a tight loop and logs each error: a spike script printed 6 MB and ran Node out of memory. Check the connection at startup and limit repeated worker error logs.
- Not tested yet: scheduled jobs and recovery of stalled jobs under these rules.

In the code: Redis users are in LOCAL_INFRA/redis/acl.d.
