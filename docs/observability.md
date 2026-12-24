---
title: Observability
description: How traces, logs and metrics leave the browser and the services, where they land, and why they switch off in tests.
---

# Observability

## What it does

A trace follows a request from the browser through each service to MongoDB and Redis. The browser samples 10% of requests in
production and all of them in development. The services also write structured log lines, which carry the trace id, and export
metrics. Locally all three land in Grafana, where the repository's [dashboards](../LOCAL_INFRA/README.md) link a log line to its
trace, a trace to its logs, and a slow point on a graph to the trace behind it.

## How it works

![The browser and the services send telemetry over OTLP to the Collector, which forwards it to Grafana](diagrams/observability-path.svg)

- Services start the OpenTelemetry Node SDK before any other code, through a second build entry, `src/instrument.ts`,
  run as `node --require ./instrument.js main.js`. HTTP, fetch, the MongoDB driver and ioredis are instrumented.
- Procedures get a span named after their path, such as `workspaces.create`, tagged with the user and the workspace.
- Logs come from evlog: one wide event per request, shipped to the Collector as an OTLP log record stamped with the
  active span's `traceId` and `spanId`. A plain log line, such as a job's, gets them too when it is written inside a span.
- The browser (`apps/todo-ui`) sends document load and fetch spans and Core Web Vitals, and passes `traceparent` only
  to the API origins, so one trace runs from a click to the database. Its metrics hold only what is new since the last export,
  and the Collector adds them up. A production Collector needs the same `delta_to_cumulative` processor if its backend wants
  running totals, as Prometheus does.
- The Collector in `LOCAL_INFRA` strips credential headers and query strings from traces and logs, then forwards everything
  to Grafana LGTM (Tempo for traces, Loki for logs, Prometheus for metrics).

### Dashboards

`pnpm infra:up`, then open `http://localhost:9300` (`admin` / `admin`). Grafana loads only the dashboards in
`LOCAL_INFRA/grafana/dashboards/`, so every clone gets the same seven.

| Dashboard | Address | Use it to |
| --- | --- | --- |
| Overview (home page) | `/d/gs-overview` | See counts, traffic, who calls whom and the latest errors |
| Services | `/d/gs-services` | Compare request rate, p95 by service and route, status codes and auth failures |
| Errors | `/d/gs-errors` | Group web app and service errors by message, release and page |
| Logs and traces | `/d/gs-correlation` | Put one trace's spans beside its logs, find failed or slow traces, search logs |
| Mail queue and data | `/d/gs-jobs` | Follow mail jobs and watch MongoDB and Redis calls |
| Web app | `/d/gs-web` | Read web vitals, browser calls and browser errors |
| Infrastructure | `/d/gs-infra` | See if Redis and MongoDB are up, and their memory, load and connections |

[LOCAL_INFRA](../LOCAL_INFRA/README.md) lists each dashboard's file and how to move between a log, a trace and a graph.

This is what each one shows after a few minutes of local use. The errors in them were triggered on purpose.

**Overview**

![Overview dashboard: headline counts, traffic, who calls whom and the latest errors](../apps/docs/public/dashboards/overview.webp)

**Services**

![Services dashboard: request rate, p95 by service and route, status codes and auth failures](../apps/docs/public/dashboards/services.webp)

**Errors**

![Errors dashboard: web app and service errors grouped by message, release and page](../apps/docs/public/dashboards/errors.webp)

**Logs and traces**

![Logs and traces dashboard: the spans of one trace beside its logs](../apps/docs/public/dashboards/correlation.webp)

**Mail queue and data**

![Mail queue and data dashboard: mail jobs, their log, and database and Redis calls](../apps/docs/public/dashboards/jobs-and-data.webp)

**Web app**

![Web app dashboard: web vitals, calls from the browser and browser errors](../apps/docs/public/dashboards/web-app.webp)

**Infrastructure**

![Infrastructure dashboard: Redis and MongoDB up, with memory, load and connections](../apps/docs/public/dashboards/infrastructure.webp)

### Errors

Errors in the web app and in the services are OTLP log records. They go to the Collector like everything else, and trace
sampling never drops them.

| | Web app | Services |
| --- | --- | --- |
| What is caught | Uncaught errors, rejected promises, render crashes (with an error screen), errors before the app has loaded | Errors thrown by a procedure, and crashes of the process |
| What a record holds | Type, message, stack (minified in production), page path with ids masked, release, latest API request's trace id | Error code, message, procedure, status, code location, the request's trace id |
| Grafana label that marks it | `error_kind` | `severity_text="ERROR"`, without `error_kind` |

- See one: run `pnpm infra:up`, open the **Errors** dashboard at `http://localhost:9300/d/gs-errors` (`admin` / `admin`).
- Be told: two alerts fire on more than 10 errors in 5 minutes, and two when Redis or MongoDB is down for about two minutes. Add where they are delivered yourself
  ([LOCAL_INFRA](../LOCAL_INFRA/README.md)).
- Follow one: click the trace id in "Last request before an error" to see the service's log lines for that request. It is
  the latest request, not necessarily the cause, and its trace is usually not stored in production (10% sampling).
- Read a production stack: the build moves hidden source maps to `apps/todo-ui/.source-maps/<release>/`, never serving
  them, and CI keeps them as an artifact. Copy the stack from Grafana into
  `node scripts/observability/decode-stack.mjs --maps apps/todo-ui/.source-maps/<release>`.
- Turn it on in production: build the web app with `VITE_OTEL_COLLECTOR_URL` (unset, nothing is sent), set
  `VITE_RELEASE` to the commit SHA, and add the app's origin to the Collector's CORS list.
- Secrets: the browser removes URL credentials, queries and fragments, tokens and `password=` style pairs, and the
  Collector removes the URL parts again from every log. Both work by pattern: a token inside a URL path or written in
  plain words gets through. Do not put secrets or personal data in error messages.
- What can be lost: a page sends at most 20 errors, ad blockers and a dead network drop some, and Loki keeps one copy of
  identical lines from the same millisecond. Errors during the server render and in the Flutter app are not reported.
- What it is not: there is no issue grouping or assigning, as in Sentry. Send logs to another backend by changing the
  `logs` pipeline's exporter in the Collector config; the apps do not change.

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
- `LOCAL_INFRA/otel-collector/config.yaml` is the Collector; `LOCAL_INFRA/grafana/` holds the dashboards and data sources
  ([what each shows](../LOCAL_INFRA/README.md)).
- `services/<name>/src/instrument.ts` starts the SDK in each service.

## Rules

- Log through the request logger in the oRPC context, or `topLogger` at start-up. Never `console.log`.
- Never put a token, a password or a full URL with its query string in a span attribute or a log field.
- A new service gets all of this from the generator's default `--observability=otel` (see [generators](generators.md)).
- In production, put the Collector's OTLP/HTTP port behind a proxy that rate-limits per IP; the Collector itself does not.
