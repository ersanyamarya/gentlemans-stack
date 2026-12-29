---
title: Request lifecycle
description: What happens to one call from the web app to todo-service, middleware by middleware, and why the steps run in that order.
---

# Request lifecycle

## What it does

A procedure passes a chain before its handler. In todo-service it is rate limit, authentication, audit, permission
check, trace span, cache and idempotency; iam-service has no cache step, and its open procedures skip the permission check. Each step reads what the procedure declares in its contract meta, so a handler only holds
the feature's own logic.

## How it works

![A call from todo-ui passes the Hono layer, then rate limit, authenticate, audit, intent guard, span, cache and idempotency, then the handler, which reads MongoDB](diagrams/request-flow.svg)

1. Hono (`libs/server-setup`) logs the request with evlog, compresses the response, sets secure headers and CORS, and
   routes `/rpc/*` and `/api/*` to the oRPC handlers of the same router.
2. Rate limit counts the call by client IP (in Redis for todo-service, in MongoDB for iam-service), for procedures with a `rateLimit` meta, and refuses it with
   `RATE_LIMIT_EXCEEDED` (429).
3. Authenticate turns the cookie or bearer token into a `principal`. In todo-service it asks iam-service and caches
   the answer (see [identity](identity.md)).
4. Audit records the outcome of the call (success, denied or failed) for procedures that declare `audit` in their meta.
5. Intent guard checks the caller's workspace role against the procedure's `intent`, such as `todo:delete`, and
   refuses it with `USER_UNAUTHORIZED` (403).
6. Span wraps the rest in a trace span tagged with the user and the workspace (see [observability](observability.md)).
7. Cache answers a procedure with a `cache` meta from Redis, keyed by its input, and a successful write with
   `invalidatesCache` clears the tagged entries.
8. Idempotency replays the first response when a procedure with `idempotent` in its meta gets an `Idempotency-Key` it has
   seen (see [libs/idempotency](../libs/idempotency/README.md)). The keys are in MongoDB and are saved in the same
   transaction as the write.
9. Handler calls the domain repository, which reads and writes MongoDB.

Anything thrown on the way becomes one public error (see [errors](errors.md)).

## Why it's this way

- Rate limiting runs first, so refused and unauthenticated calls count against the limit too.
- Audit runs before the intent guard, so a refused attempt still leaves a `denied` row.
- The span starts after the intent guard, so it carries the caller and the workspace.
- The cache runs after the permission check, so a cached list is never served to a caller who may not read it.
- Redis is optional. While it is down, or missing at startup, todo-service works without a cache or a rate limit, and iam-service sends each account mail once, without retries. Each skipped step logs a warning, and Grafana
  fires a "Redis is down" alert.
- Idempotency is innermost, so a saved response is only replayed to a caller who passed every check above.
- Adding a concern is one more `.use(...)` line, not an edit to every handler.

## In the code

- `services/todo-service/src/lib/create-app.ts` builds the chain with `implement(todoContract).use(...)`; the comments
  there give the order's reasons.
- `libs/server-setup/src/lib/service-server.ts` is the Hono layer, and `orpc-server.ts` mounts the RPC and OpenAPI
  handlers.
- The middleware come from `libs/rate-limit`, `libs/auth`, `domains/audit-domain`, `libs/observability`, `libs/cache` and `libs/idempotency`.

## Rules

- A procedure declares `intent`, `audit`, `rateLimit`, `cache`, `invalidatesCache` or `idempotent` in its contract meta, and the chain does
  that work, so a handler does not repeat it. A handler still checks rules that depend on the data, such as who may change
  whose role, and records the audit row itself when it must commit in the same transaction as the change.
- Keep the order above when you add a middleware, and say in a comment where the new one goes and why.
