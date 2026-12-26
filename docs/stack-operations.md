---
title: "Stack: observability and clouds"
description: Why the stack uses OpenTelemetry, Grafana LGTM and evlog, and how it keeps every cloud provider out of the core.
status: verified
---

# Stack: observability and clouds

How the stack is watched once it runs, and how it stays free of any one cloud. Each choice has five lines: what we chose, why, the other options, the trade-off and its status. The [stack page](stack.md) explains what each line may claim.

## Observability

### OpenTelemetry and the Collector

- What we chose. OpenTelemetry is the only instrumentation API. `libs/observability` is the one place that knows it, and
  a service loads it as a second esbuild entry, `src/instrument.ts`. Every signal goes through a Collector, never straight
  to a backend.
- Why we chose it. OpenTelemetry is vendor-neutral, so traces, metrics and logs leave an app in one format (OTLP) and the
  backend can change without touching service code. The Collector is where query strings are stripped from spans and logs, memory
  is limited and the exporter is chosen, so switching from local Grafana to Google Cloud or Grafana Cloud is a Collector
  config change. The browser holds no secret and sends `traceparent` only to your own API origins, and URLs lose their
  queries and fragments before export, since invite links carry a token.
- Other options. A vendor agent such as Datadog's, a vendor SDK such as Sentry's for errors, exporting straight from the
  SDK with no Collector.
- Trade-off. Instrumentations are listed explicitly, not `auto-instrumentations-node`, because
  `sync-bundle-dependencies.mjs` only sees real `require()` calls. Only http, undici, mongodb and ioredis are used, with
  one server span per procedure, named by route. Browser errors are log records through the same Collector, not a
  vendor SDK: no second vendor and no account to create, at the price of no issue grouping. Tests set `OTEL_SDK_DISABLED=true`, which makes every API a no-op. The generators instrument new
  projects unless `--observability=none`.
- Status. Built.

### Grafana LGTM

- What we chose. `grafana/otel-lgtm` (Tempo, Loki, Prometheus and Grafana in one container) is the local backend, started
  from `LOCAL_INFRA`.
- Why we chose it. One `pnpm infra:up` gives a browser-to-Mongo trace with logs correlated by trace id.
- Other options. Jaeger with a separate Prometheus and log store, the Elastic stack, a hosted vendor such as Datadog.
- Trade-off. It is the local backend only. In production the Collector config picks the exporter.
- Status. Built.

### evlog

- What we chose. evlog is the only logging library. Logging is request-scoped and structured, with no
  `console.log` and no ad hoc string logs. A handler gets its logger from the request context, and startup code uses the
  module-level `topLogger`.
- Why we chose it. Structured logs carry the request they belong to. Maintainer to confirm.
- Other options. pino, winston, consola.
- Trade-off. evlog drains are fire-and-forget and cannot join a database transaction, which is why audit rows use their
  own model (see [Audit log](stack-backend.md#audit-log)).
- Status. Built.

## Cloud neutrality

### No cloud provider in the core

This is the least negotiable opinion in the stack. The core assumes no cloud host. `models/`, `libs/`, `connectors/`,
`contracts/` and `domains/` never name GCP, Firebase, AWS or a deploy target.

- What we chose. Docker is the packaging format, and the generators wire `docker:build` and `docker:run` only. Code that
  only makes sense on one cloud lives in `platforms/<cloud>/<package>`, built on the core's seams (an `AuthProvider`, say)
  and opted into by a service or app. `deployable-service` takes `--platform=gcp|none` and `--deploy=cloud-run|none`, and
  both default to `none`.
- Why we chose it. Docker is portable. Nothing in the core imports a platform package, and `fallow architecture
  --only-rules boundaries` fails on a core to platform import, so products that never pick that cloud never load its SDKs. Each
  vendor SDK sits behind its own subpath export.
- Other options. Building on one cloud's SDKs in the core, a serverless-first layout.
- Trade-off. Only a Cloud Run deploy kit exists. A deploy guide for one non-GCP target and a CD workflow are not
  started, see the [roadmap](backlog.md).
- Status. Built.
