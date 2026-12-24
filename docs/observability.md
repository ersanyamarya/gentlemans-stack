---
title: Observability
description: How traces, logs and metrics leave the browser and the services, where they land, and why they switch off in tests.
---

# Observability

## What it does

A trace follows a request from the browser through each service to MongoDB and Redis. The browser samples 10% of requests in
production and all of them in development. The services also write structured log lines, which carry the trace id, and export
metrics. Locally all three land in Grafana, where a log line links to its trace.

## How it works

![The browser and the services send telemetry over OTLP to the Collector, which forwards it to Grafana](diagrams/observability-path.svg)

- Services start the OpenTelemetry Node SDK before any other code, through a second build entry, `src/instrument.ts`,
  run as `node --require ./instrument.js main.js`. HTTP, fetch, the MongoDB driver and ioredis are instrumented.
- Procedures get a span named after their path, such as `workspaces.create`, tagged with the user and the workspace.
- Logs come from evlog: one wide event per request, shipped to the Collector as an OTLP log record stamped with the
  active span's `traceId` and `spanId`.
- The browser (`apps/todo-ui`) sends document load and fetch spans and Core Web Vitals, and passes `traceparent` only
  to the API origins, so one trace runs from a click to the database.
- Browser errors are log records, not spans, so the 10% trace sampling never drops them. That covers uncaught errors,
  rejected promises and render crashes, which also show the user an error screen. Find them in Grafana, Explore, Loki:
  `{service_name="todo-ui"}`. A record holds the type, message, stack (minified in production), page path with ids
  masked, release (`VITE_RELEASE`, or the package version) and the latest API request's trace id. A page sends at most
  20, and ad blockers and a dead network still lose some.
- Grafana has an **Errors** dashboard for web app and service errors, with an alert for a spike in each
  ([LOCAL_INFRA](../LOCAL_INFRA/README.md)).
- Secrets are removed in the browser: URL credentials, queries and fragments, tokens and `password=` style pairs. It
  works by pattern, so it misses some, such as a token inside a URL path or in plain prose.
- The Collector in `LOCAL_INFRA` strips credential headers and query strings from traces and logs, then forwards everything
  to Grafana LGTM (Tempo for traces, Loki for logs, Prometheus for metrics).

## Why it's this way

- Services only speak OTLP to the Collector, so switching to another backend is an edit to the Collector config, not to
  code. The config already holds commented exporters for Google Cloud and Grafana Cloud.
- The browser keeps telemetry clean of secrets before it leaves: no query strings, no form values, no bodies, short error
  messages with URLs removed. The Collector strips query strings again, in case a client skips that filter.
- Every API is a no-op when `OTEL_SDK_DISABLED=true`, which tests set, so tests need no Collector.
- Why OpenTelemetry, Grafana and evlog won over other options is on [the stack page](stack-operations.md).

## In the code

- `libs/observability` has one subpath per job: `.` (`withSpan`, safe anywhere), `./instrument`, `./orpc-middleware`,
  `./log-drain` and `./web`. Its [README](../libs/observability/README.md) lists the env vars and the browser privacy rules.
- `LOCAL_INFRA/otel-collector/config.yaml` is the Collector; `LOCAL_INFRA/grafana/dashboards/services.json` is the
  provisioned Services dashboard.
- `services/<name>/src/instrument.ts` starts the SDK in each service.

## Rules

- Log through the request logger in the oRPC context, or `topLogger` at start-up. Never `console.log`.
- Never put a token, a password or a full URL with its query string in a span attribute or a log field.
- A new service gets all of this from the generator's default `--observability=otel` (see [generators](generators.md)).
- In production, put the Collector's OTLP/HTTP port behind a proxy that rate-limits per IP; the Collector itself does not.
