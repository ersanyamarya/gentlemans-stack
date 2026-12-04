import{V as e}from"./index-YpN2v9y2.js";var t=e(),n={title:`Stack: observability and clouds`,description:`Why the stack uses OpenTelemetry, Grafana LGTM and evlog, and how it keeps every cloud provider out of the core.`,status:`verified`},r=e=>[{content:`How the stack is watched once it runs, and how it stays free of any one cloud. Each choice has five lines: what we chose, why, the other options, the trade-off and its status. The stack page explains what each line may claim.`},{content:`Observability`,id:`observability`},{content:`OpenTelemetry and the Collector`,id:`opentelemetry-and-the-collector`},{content:"What we chose. OpenTelemetry is the only instrumentation API. `libs/observability` is the one place that knows it, and\na service loads it as a second esbuild entry, `src/instrument.ts`. Every signal goes through a Collector, never straight\nto a backend."},{content:`Why we chose it. OpenTelemetry is vendor-neutral, so traces, metrics and logs leave an app in one format (OTLP) and the
backend can change without touching service code. The Collector is where query strings are stripped from spans, memory
is limited and the exporter is chosen, so switching from local Grafana to Google Cloud or Grafana Cloud is a Collector
config change. The browser holds no secret and sends \`traceparent\` only to your own API origins, and URLs lose their
queries and fragments before export, since invite links carry a token.`},{content:`Other options. A vendor agent such as Datadog's, a vendor SDK such as Sentry's for errors, exporting straight from the
SDK with no Collector.`},{content:"Trade-off. Instrumentations are listed explicitly, not `auto-instrumentations-node`, because\n`sync-bundle-dependencies.mjs` only sees real `require()` calls. Only http, undici, mongodb and ioredis are used, with\none server span per procedure, named by route. Browser errors only reach traces today, and a crash tracker with source\nmaps is not started. Tests set `OTEL_SDK_DISABLED=true`, which makes every API a no-op. The generators instrument new\nprojects unless `--observability=none`."},{content:`Status. Built.`},{content:`Grafana LGTM`,id:`grafana-lgtm`},{content:"What we chose. `grafana/otel-lgtm` (Tempo, Loki, Prometheus and Grafana in one container) is the local backend, started\nfrom `LOCAL_INFRA`."},{content:"Why we chose it. One `pnpm infra:up` gives a browser-to-Mongo trace with logs correlated by trace id."},{content:`Other options. Jaeger with a separate Prometheus and log store, the Elastic stack, a hosted vendor such as Datadog.`},{content:`Trade-off. It is the local backend only. In production the Collector config picks the exporter.`},{content:`Status. Built.`},{content:`evlog`,id:`evlog`},{content:"What we chose. evlog (`^2.28.1`) is the only logging library. Logging is request-scoped and structured, with no\n`console.log` and no ad hoc string logs. A handler gets its logger from the request context, and startup code uses the\nmodule-level `topLogger`."},{content:`Why we chose it. Structured logs carry the request they belong to. Maintainer to confirm.`},{content:`Other options. pino, winston, consola.`},{content:`Trade-off. evlog drains are fire-and-forget and cannot join a database transaction, which is why audit rows use their
own model (see Audit log).`},{content:`Status. Built.`},{content:`Cloud neutrality`,id:`cloud-neutrality`},{content:`No cloud provider in the core`,id:`no-cloud-provider-in-the-core`},{content:"This is the least negotiable opinion in the stack. The core assumes no cloud host. `models/`, `libs/`, `connectors/`,\n`contracts/` and `domains/` never name GCP, Firebase, AWS or a deploy target."},{content:"What we chose. Docker is the packaging format, and the generators wire `docker:build` and `docker:run` only. Code that\nonly makes sense on one cloud lives in `platforms/<cloud>/<package>`, built on the core's seams (an `AuthProvider`, say)\nand opted into by a service or app. `deployable-service` takes `--platform=gcp|none` and `--deploy=cloud-run|none`, and\nboth default to `none`."},{content:`Why we chose it. Docker is portable. Nothing in the core imports a platform package, and \`fallow architecture
--boundaries\` fails on a core to platform import, so products that never pick that cloud never load its SDKs. Each
vendor SDK sits behind its own subpath export.`},{content:`Other options. Building on one cloud's SDKs in the core, a serverless-first layout.`},{content:`Trade-off. Only a Cloud Run deploy kit exists. A deploy guide for one non-GCP target and a CD workflow are not
started, see the roadmap.`},{content:`Status. Built.`}],i=e=>[{depth:2,url:`#observability`,title:(0,t.jsx)(t.Fragment,{children:`Observability`})},{depth:3,url:`#opentelemetry-and-the-collector`,title:(0,t.jsx)(t.Fragment,{children:`OpenTelemetry and the Collector`})},{depth:3,url:`#grafana-lgtm`,title:(0,t.jsx)(t.Fragment,{children:`Grafana LGTM`})},{depth:3,url:`#evlog`,title:(0,t.jsx)(t.Fragment,{children:`evlog`})},{depth:2,url:`#cloud-neutrality`,title:(0,t.jsx)(t.Fragment,{children:`Cloud neutrality`})},{depth:3,url:`#no-cloud-provider-in-the-core`,title:(0,t.jsx)(t.Fragment,{children:`No cloud provider in the core`})}];function a(e){let n={a:`a`,code:`code`,h2:`h2`,h3:`h3`,li:`li`,p:`p`,ul:`ul`,...e.components};return(0,t.jsxs)(t.Fragment,{children:[(0,t.jsxs)(n.p,{children:[`How the stack is watched once it runs, and how it stays free of any one cloud. Each choice has five lines: what we chose, why, the other options, the trade-off and its status. The `,(0,t.jsx)(n.a,{href:`/docs/stack`,children:`stack page`}),` explains what each line may claim.`]}),`
`,(0,t.jsx)(n.h2,{id:`observability`,children:`Observability`}),`
`,(0,t.jsx)(n.h3,{id:`opentelemetry-and-the-collector`,children:`OpenTelemetry and the Collector`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsxs)(n.li,{children:[`What we chose. OpenTelemetry is the only instrumentation API. `,(0,t.jsx)(n.code,{children:`libs/observability`}),` is the one place that knows it, and
a service loads it as a second esbuild entry, `,(0,t.jsx)(n.code,{children:`src/instrument.ts`}),`. Every signal goes through a Collector, never straight
to a backend.`]}),`
`,(0,t.jsxs)(n.li,{children:[`Why we chose it. OpenTelemetry is vendor-neutral, so traces, metrics and logs leave an app in one format (OTLP) and the
backend can change without touching service code. The Collector is where query strings are stripped from spans, memory
is limited and the exporter is chosen, so switching from local Grafana to Google Cloud or Grafana Cloud is a Collector
config change. The browser holds no secret and sends `,(0,t.jsx)(n.code,{children:`traceparent`}),` only to your own API origins, and URLs lose their
queries and fragments before export, since invite links carry a token.`]}),`
`,(0,t.jsx)(n.li,{children:`Other options. A vendor agent such as Datadog's, a vendor SDK such as Sentry's for errors, exporting straight from the
SDK with no Collector.`}),`
`,(0,t.jsxs)(n.li,{children:[`Trade-off. Instrumentations are listed explicitly, not `,(0,t.jsx)(n.code,{children:`auto-instrumentations-node`}),`, because
`,(0,t.jsx)(n.code,{children:`sync-bundle-dependencies.mjs`}),` only sees real `,(0,t.jsx)(n.code,{children:`require()`}),` calls. Only http, undici, mongodb and ioredis are used, with
one server span per procedure, named by route. Browser errors only reach traces today, and a crash tracker with source
maps is not started. Tests set `,(0,t.jsx)(n.code,{children:`OTEL_SDK_DISABLED=true`}),`, which makes every API a no-op. The generators instrument new
projects unless `,(0,t.jsx)(n.code,{children:`--observability=none`}),`.`]}),`
`,(0,t.jsx)(n.li,{children:`Status. Built.`}),`
`]}),`
`,(0,t.jsx)(n.h3,{id:`grafana-lgtm`,children:`Grafana LGTM`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsxs)(n.li,{children:[`What we chose. `,(0,t.jsx)(n.code,{children:`grafana/otel-lgtm`}),` (Tempo, Loki, Prometheus and Grafana in one container) is the local backend, started
from `,(0,t.jsx)(n.code,{children:`LOCAL_INFRA`}),`.`]}),`
`,(0,t.jsxs)(n.li,{children:[`Why we chose it. One `,(0,t.jsx)(n.code,{children:`pnpm infra:up`}),` gives a browser-to-Mongo trace with logs correlated by trace id.`]}),`
`,(0,t.jsx)(n.li,{children:`Other options. Jaeger with a separate Prometheus and log store, the Elastic stack, a hosted vendor such as Datadog.`}),`
`,(0,t.jsx)(n.li,{children:`Trade-off. It is the local backend only. In production the Collector config picks the exporter.`}),`
`,(0,t.jsx)(n.li,{children:`Status. Built.`}),`
`]}),`
`,(0,t.jsx)(n.h3,{id:`evlog`,children:`evlog`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsxs)(n.li,{children:[`What we chose. evlog (`,(0,t.jsx)(n.code,{children:`^2.28.1`}),`) is the only logging library. Logging is request-scoped and structured, with no
`,(0,t.jsx)(n.code,{children:`console.log`}),` and no ad hoc string logs. A handler gets its logger from the request context, and startup code uses the
module-level `,(0,t.jsx)(n.code,{children:`topLogger`}),`.`]}),`
`,(0,t.jsx)(n.li,{children:`Why we chose it. Structured logs carry the request they belong to. Maintainer to confirm.`}),`
`,(0,t.jsx)(n.li,{children:`Other options. pino, winston, consola.`}),`
`,(0,t.jsxs)(n.li,{children:[`Trade-off. evlog drains are fire-and-forget and cannot join a database transaction, which is why audit rows use their
own model (see `,(0,t.jsx)(n.a,{href:`/docs/stack-backend#audit-log`,children:`Audit log`}),`).`]}),`
`,(0,t.jsx)(n.li,{children:`Status. Built.`}),`
`]}),`
`,(0,t.jsx)(n.h2,{id:`cloud-neutrality`,children:`Cloud neutrality`}),`
`,(0,t.jsx)(n.h3,{id:`no-cloud-provider-in-the-core`,children:`No cloud provider in the core`}),`
`,(0,t.jsxs)(n.p,{children:[`This is the least negotiable opinion in the stack. The core assumes no cloud host. `,(0,t.jsx)(n.code,{children:`models/`}),`, `,(0,t.jsx)(n.code,{children:`libs/`}),`, `,(0,t.jsx)(n.code,{children:`connectors/`}),`,
`,(0,t.jsx)(n.code,{children:`contracts/`}),` and `,(0,t.jsx)(n.code,{children:`domains/`}),` never name GCP, Firebase, AWS or a deploy target.`]}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsxs)(n.li,{children:[`What we chose. Docker is the packaging format, and the generators wire `,(0,t.jsx)(n.code,{children:`docker:build`}),` and `,(0,t.jsx)(n.code,{children:`docker:run`}),` only. Code that
only makes sense on one cloud lives in `,(0,t.jsx)(n.code,{children:`platforms/<cloud>/<package>`}),`, built on the core's seams (an `,(0,t.jsx)(n.code,{children:`AuthProvider`}),`, say)
and opted into by a service or app. `,(0,t.jsx)(n.code,{children:`deployable-service`}),` takes `,(0,t.jsx)(n.code,{children:`--platform=gcp|none`}),` and `,(0,t.jsx)(n.code,{children:`--deploy=cloud-run|none`}),`, and
both default to `,(0,t.jsx)(n.code,{children:`none`}),`.`]}),`
`,(0,t.jsxs)(n.li,{children:[`Why we chose it. Docker is portable. Nothing in the core imports a platform package, and `,(0,t.jsx)(n.code,{children:`fallow architecture --boundaries`}),` fails on a core to platform import, so products that never pick that cloud never load its SDKs. Each
vendor SDK sits behind its own subpath export.`]}),`
`,(0,t.jsx)(n.li,{children:`Other options. Building on one cloud's SDKs in the core, a serverless-first layout.`}),`
`,(0,t.jsxs)(n.li,{children:[`Trade-off. Only a Cloud Run deploy kit exists. A deploy guide for one non-GCP target and a CD workflow are not
started, see the `,(0,t.jsx)(n.a,{href:`/docs/backlog`,children:`roadmap`}),`.`]}),`
`,(0,t.jsx)(n.li,{children:`Status. Built.`}),`
`]})]})}function o(e={}){let{wrapper:n}=e.components||{};return n?(0,t.jsx)(n,{...e,children:(0,t.jsx)(a,{...e})}):a(e)}export{o as default,n as frontmatter,r as structuredData,i as toc};