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
- With Redis down, requests fail fast instead of waiting for it: `redis-connector` turns off the ioredis offline queue and limits a command to one second.
- The cache never fails a request. A failed invalidation after a saved write is logged, because answering with an error made clients retry and write a duplicate.
- Creating a todo is still refused while Redis is down, because its rate limit and idempotency key cannot be checked. That keeps the earlier decision that a duplicate is worse than a failed create.
- Browser metrics are exported as deltas and summed by the Collector, because each page load starts its own count.

## Watch out
- After a failed invalidation a cached list can be stale until its TTL ends.
