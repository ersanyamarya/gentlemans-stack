---
title: What still works when Redis is down
author: Sanyam
date: 2026-12-24
branch: fix/redis-outage-and-telemetry-gaps
cost: { minutes: 1, tokens: 11316 }
id: l-c8cff8aa
scope: repo
status: active
src: agent
touches:
  - connectors/redis-connector/src/redis-connector.ts
  - libs/cache/src/lib/cache.middleware.ts
  - libs/observability/src/web.ts
---

## Decided
- Redis is optional: without it the services start and every request works, with no cache, no rate limit and no repeat protection. An outage raises one Grafana alert instead of failing users.
- Creating a todo runs unprotected while Redis is down. This replaces the earlier decision to refuse it: losing the feature for everyone is worse than a rare duplicate todo. The library still refuses by default, for calls where a duplicate does harm.
- A step skipped because of Redis logs a warning, not an error, or the error spike alert fires as well.
- An account mail that cannot be queued is sent once, directly, because losing a password reset is worse than losing its retries.
- Browser metrics are exported as deltas and summed by the Collector, because each page load starts its own count.

## Watch out
- After a failed invalidation a cached list can be stale until its TTL ends.
- A queued mail that timed out can be sent twice.
