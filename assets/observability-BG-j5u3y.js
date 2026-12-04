import{V as e}from"./index-YpN2v9y2.js";import{t}from"./observability-path-RcFIZQWe.js";var n=e(),r={title:`Observability`,description:`How traces, logs and metrics leave the browser and the services, where they land, and why they switch off in tests.`},i=e=>[{content:`What it does`,id:`what-it-does`},{content:`Every request leaves a trace from the browser through each service to MongoDB and Redis, plus a structured log line
that carries the same trace id, and the services export metrics. Locally all three land in Grafana, where a log line
links to its trace.`},{content:`How it works`,id:`how-it-works`},{content:"Services start the OpenTelemetry Node SDK before any other code, through a second build entry, `src/instrument.ts`,\nrun as `node --require ./instrument.js main.js`. HTTP, fetch, the MongoDB driver and ioredis are instrumented."},{content:"Procedures get a span named after their path, such as `workspaces.create`, tagged with the user and the workspace."},{content:"Logs come from evlog: one wide event per request, shipped to the Collector as an OTLP log record stamped with the\nactive span's `traceId` and `spanId`."},{content:"The browser (`apps/todo-ui`) sends document load and fetch spans, Core Web Vitals and errors, and passes\n`traceparent` only to the API origins, so one trace runs from a click to the database."},{content:"The Collector in `LOCAL_INFRA` strips credential headers and query strings, then forwards everything to Grafana LGTM\n(Tempo for traces, Loki for logs, Prometheus for metrics)."},{content:`Why it's this way`,id:`why-its-this-way`},{content:`Services only speak OTLP to the Collector, so switching to another backend is an edit to the Collector config, not to
code. The config already holds commented exporters for Google Cloud and Grafana Cloud.`},{content:`The browser keeps telemetry clean of secrets before it leaves: no query strings, no form values, no bodies, short error
messages with URLs removed. The Collector strips query strings again, in case a client skips that filter.`},{content:"Every API is a no-op when `OTEL_SDK_DISABLED=true`, which tests set, so tests need no Collector."},{content:`Why OpenTelemetry, Grafana and evlog won over other options is on the stack page.`},{content:`In the code`,id:`in-the-code`},{content:"`libs/observability` has one subpath per job: `.` (`withSpan`, safe anywhere), `./instrument`, `./orpc-middleware`,\n`./log-drain` and `./web`. Its README lists the env vars and the browser privacy rules."},{content:"`LOCAL_INFRA/otel-collector/config.yaml` is the Collector; `LOCAL_INFRA/grafana/dashboards/services.json` is the\nprovisioned Services dashboard."},{content:"`services/<name>/src/instrument.ts` starts the SDK in each service."},{content:`Rules`,id:`rules`},{content:"Log through the request logger in the oRPC context, or `topLogger` at start-up. Never `console.log`."},{content:`Never put a token, a password or a full URL with its query string in a span attribute or a log field.`},{content:"A new service gets all of this from the generator's default `--observability=otel` (see generators)."},{content:`In production, put the Collector's OTLP/HTTP port behind a proxy that rate-limits per IP; the Collector itself does not.`}],a=e=>[{depth:2,url:`#what-it-does`,title:(0,n.jsx)(n.Fragment,{children:`What it does`})},{depth:2,url:`#how-it-works`,title:(0,n.jsx)(n.Fragment,{children:`How it works`})},{depth:2,url:`#why-its-this-way`,title:(0,n.jsx)(n.Fragment,{children:`Why it's this way`})},{depth:2,url:`#in-the-code`,title:(0,n.jsx)(n.Fragment,{children:`In the code`})},{depth:2,url:`#rules`,title:(0,n.jsx)(n.Fragment,{children:`Rules`})}];function o(e){let r={a:`a`,code:`code`,h2:`h2`,img:`img`,li:`li`,p:`p`,ul:`ul`,...e.components};return(0,n.jsxs)(n.Fragment,{children:[(0,n.jsx)(r.h2,{id:`what-it-does`,children:`What it does`}),`
`,(0,n.jsx)(r.p,{children:`Every request leaves a trace from the browser through each service to MongoDB and Redis, plus a structured log line
that carries the same trace id, and the services export metrics. Locally all three land in Grafana, where a log line
links to its trace.`}),`
`,(0,n.jsx)(r.h2,{id:`how-it-works`,children:`How it works`}),`
`,(0,n.jsx)(r.p,{children:(0,n.jsx)(r.img,{alt:`The browser and the services send telemetry over OTLP to the Collector, which forwards it to Grafana`,src:t})}),`
`,(0,n.jsxs)(r.ul,{children:[`
`,(0,n.jsxs)(r.li,{children:[`Services start the OpenTelemetry Node SDK before any other code, through a second build entry, `,(0,n.jsx)(r.code,{children:`src/instrument.ts`}),`,
run as `,(0,n.jsx)(r.code,{children:`node --require ./instrument.js main.js`}),`. HTTP, fetch, the MongoDB driver and ioredis are instrumented.`]}),`
`,(0,n.jsxs)(r.li,{children:[`Procedures get a span named after their path, such as `,(0,n.jsx)(r.code,{children:`workspaces.create`}),`, tagged with the user and the workspace.`]}),`
`,(0,n.jsxs)(r.li,{children:[`Logs come from evlog: one wide event per request, shipped to the Collector as an OTLP log record stamped with the
active span's `,(0,n.jsx)(r.code,{children:`traceId`}),` and `,(0,n.jsx)(r.code,{children:`spanId`}),`.`]}),`
`,(0,n.jsxs)(r.li,{children:[`The browser (`,(0,n.jsx)(r.code,{children:`apps/todo-ui`}),`) sends document load and fetch spans, Core Web Vitals and errors, and passes
`,(0,n.jsx)(r.code,{children:`traceparent`}),` only to the API origins, so one trace runs from a click to the database.`]}),`
`,(0,n.jsxs)(r.li,{children:[`The Collector in `,(0,n.jsx)(r.code,{children:`LOCAL_INFRA`}),` strips credential headers and query strings, then forwards everything to Grafana LGTM
(Tempo for traces, Loki for logs, Prometheus for metrics).`]}),`
`]}),`
`,(0,n.jsx)(r.h2,{id:`why-its-this-way`,children:`Why it's this way`}),`
`,(0,n.jsxs)(r.ul,{children:[`
`,(0,n.jsx)(r.li,{children:`Services only speak OTLP to the Collector, so switching to another backend is an edit to the Collector config, not to
code. The config already holds commented exporters for Google Cloud and Grafana Cloud.`}),`
`,(0,n.jsx)(r.li,{children:`The browser keeps telemetry clean of secrets before it leaves: no query strings, no form values, no bodies, short error
messages with URLs removed. The Collector strips query strings again, in case a client skips that filter.`}),`
`,(0,n.jsxs)(r.li,{children:[`Every API is a no-op when `,(0,n.jsx)(r.code,{children:`OTEL_SDK_DISABLED=true`}),`, which tests set, so tests need no Collector.`]}),`
`,(0,n.jsxs)(r.li,{children:[`Why OpenTelemetry, Grafana and evlog won over other options is on `,(0,n.jsx)(r.a,{href:`/docs/stack-operations`,children:`the stack page`}),`.`]}),`
`]}),`
`,(0,n.jsx)(r.h2,{id:`in-the-code`,children:`In the code`}),`
`,(0,n.jsxs)(r.ul,{children:[`
`,(0,n.jsxs)(r.li,{children:[(0,n.jsx)(r.code,{children:`libs/observability`}),` has one subpath per job: `,(0,n.jsx)(r.code,{children:`.`}),` (`,(0,n.jsx)(r.code,{children:`withSpan`}),`, safe anywhere), `,(0,n.jsx)(r.code,{children:`./instrument`}),`, `,(0,n.jsx)(r.code,{children:`./orpc-middleware`}),`,
`,(0,n.jsx)(r.code,{children:`./log-drain`}),` and `,(0,n.jsx)(r.code,{children:`./web`}),`. Its `,(0,n.jsx)(r.a,{href:`/docs/reference/libs/observability`,children:`README`}),` lists the env vars and the browser privacy rules.`]}),`
`,(0,n.jsxs)(r.li,{children:[(0,n.jsx)(r.code,{children:`LOCAL_INFRA/otel-collector/config.yaml`}),` is the Collector; `,(0,n.jsx)(r.code,{children:`LOCAL_INFRA/grafana/dashboards/services.json`}),` is the
provisioned Services dashboard.`]}),`
`,(0,n.jsxs)(r.li,{children:[(0,n.jsx)(r.code,{children:`services/<name>/src/instrument.ts`}),` starts the SDK in each service.`]}),`
`]}),`
`,(0,n.jsx)(r.h2,{id:`rules`,children:`Rules`}),`
`,(0,n.jsxs)(r.ul,{children:[`
`,(0,n.jsxs)(r.li,{children:[`Log through the request logger in the oRPC context, or `,(0,n.jsx)(r.code,{children:`topLogger`}),` at start-up. Never `,(0,n.jsx)(r.code,{children:`console.log`}),`.`]}),`
`,(0,n.jsx)(r.li,{children:`Never put a token, a password or a full URL with its query string in a span attribute or a log field.`}),`
`,(0,n.jsxs)(r.li,{children:[`A new service gets all of this from the generator's default `,(0,n.jsx)(r.code,{children:`--observability=otel`}),` (see `,(0,n.jsx)(r.a,{href:`/docs/generators`,children:`generators`}),`).`]}),`
`,(0,n.jsx)(r.li,{children:`In production, put the Collector's OTLP/HTTP port behind a proxy that rate-limits per IP; the Collector itself does not.`}),`
`]})]})}function s(e={}){let{wrapper:t}=e.components||{};return t?(0,n.jsx)(t,{...e,children:(0,n.jsx)(o,{...e})}):o(e)}export{s as default,r as frontmatter,i as structuredData,a as toc};