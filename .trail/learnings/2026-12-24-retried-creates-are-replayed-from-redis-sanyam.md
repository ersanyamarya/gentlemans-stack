---
title: "Retried creates are replayed from Redis, and refused when Redis is down"
author: Sanyam
date: 2026-12-24
branch: main
cost: { minutes: 11, tokens: 187376 }
id: l-1d3d94b7
scope: repo
status: active
src: agent
touches:
  - services/todo-service/src/lib/create-app.ts
---

## Decided
- A request with an idempotency key is refused when the store is down: a duplicate is worse than a failed create.
- Only Redis and memory stores. No MongoDB store until a service with MongoDB and no Redis needs it (ruled out as unused for now).
- Key reuse and an in-flight repeat both answer 409 with different causes, because there is no 422 error code and a new one was not worth it.

## Tried and ruled out
- Reusing the cache providers: they read then write, so two simultaneous requests would both run.

## Watch out
- A crash after the write and before the response is saved still allows a duplicate later.
- The mobile app's committed API spec only refreshes with the services running.

In the code: libs/idempotency, wired in services/todo-service/src/lib/create-app.ts.
