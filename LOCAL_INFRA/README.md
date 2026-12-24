# Local infrastructure

Docker Compose services for local development: MongoDB (+ Mongo Express), Redis, and an OpenTelemetry Collector with Grafana.

## Usage

```bash
cd LOCAL_INFRA
cp .env.example .env   # optional — defaults already work
docker compose up -d
```

Or, from the repo root: `pnpm infra:up` / `pnpm infra:down`.

Every port below is published on `127.0.0.1` only, so nothing here is reachable from the network.

- MongoDB: `mongodb://localhost:${MONGO_PORT:-27017}` (root credentials from `.env`). The replica set calls itself `localhost:27017`, so if you change `MONGO_PORT`, add `directConnection=true` to the connection string.
- Mongo Express: http://localhost:${MONGO_EXPRESS_PORT:-8081} (basic-auth credentials from `.env`)
- Redis: `redis://localhost:${REDIS_PORT:-6379}` (default-user password from `.env`)
- RedisInsight: http://localhost:${REDIS_INSIGHT_PORT:-8082} (no login — the `redis` connection is
  preconfigured on start)
- OpenTelemetry Collector: OTLP at `http://localhost:${OTEL_COLLECTOR_HTTP_PORT:-4318}` (HTTP) and `localhost:${OTEL_COLLECTOR_GRPC_PORT:-4317}` (gRPC)
- Grafana: http://localhost:${GRAFANA_PORT:-9300} (`admin` / `admin`), with Tempo (traces), Loki (logs) and Prometheus (metrics)
- Mailpit: SMTP at `localhost:${MAILPIT_SMTP_PORT:-1025}` (no auth, no TLS) and the inbox at http://localhost:${MAILPIT_UI_PORT:-8025}. Nothing is delivered; every mail lands in the inbox, and it is emptied when the container restarts.

Data lives in `./mongo-data`, `./redis-data`, and `./redisinsight-data`, plain local directories
(not named Docker volumes) — inspect or wipe them directly. Grafana's data is the exception: the named volume
`lgtm-data`, because Loki fails to ingest on a macOS bind mount (`docker volume rm gentlemans-stack_lgtm-data` wipes it).

RedisInsight ([`redis/redisinsight`](https://hub.docker.com/r/redis/redisinsight)) is free to use
but source-available under Redis's own license (SSPL), not OSI-approved open source — fine for
local dev tooling, worth knowing if that distinction matters to you.

## Replica set

MongoDB runs as a single-node replica set named `rs0`, because transactions need one (Better Auth's adapter
uses them). The `mongodb` service's `entrypoint` writes a fresh keyfile to `/data/keyfile` and starts `mongod
--replSet rs0 --keyFile /data/keyfile`; its healthcheck runs `rs.initiate` the first time (member `localhost:27017`)
and passes once the node is primary.

Existing `./mongo-data` is kept. After pulling this change, run `pnpm infra:up` to recreate the container. The
connection URIs are unchanged: host clients connect to `localhost:27017` without `directConnection`.

## The shared database (MongoDB)

Services never use the Mongo root user. Every service shares one database, `gentlemans-stack`, and one scoped
application user (`gentlemans_stack`), provisioned by [`mongo/init/10-gentlemans-stack.js`](mongo/init/10-gentlemans-stack.js).
Each domain owns its own collections inside it, so a new service needs no new database or user: point its Mongo URI at
`mongodb://gentlemans_stack:gentlemans_stack_local_dev@localhost:27017/gentlemans-stack`. The rest of this section is for
when you really need a separate database — Mongo's
[`docker-entrypoint-initdb.d`](https://hub.docker.com/_/mongo) mechanism runs every `.js`/`.sh`
file there, in filename order, but **only the first time a container starts against an empty
`./mongo-data`**.

To add one, drop a new file next to [`mongo/init/10-gentlemans-stack.js`](mongo/init/10-gentlemans-stack.js),
e.g. `mongo/init/20-my-service.js`:

```js
db = db.getSiblingDB("my-service");

db.createUser({
	pwd: "my_service_local_dev",
	roles: [{ db: "my-service", role: "readWrite" }],
	user: "my_service",
});
```

Then point the service's Mongo URI at it:

```bash
MY_SERVICE_MONGO_URI=mongodb://my_service:my_service_local_dev@localhost:27017/my-service
```

These are local-dev-only credentials committed for convenience — never reuse them outside this
compose stack.

Dropping a new file into `mongo/init/` does **nothing** on its own once `./mongo-data` already has
data in it — Mongo only runs that directory the first time it initializes an empty data
directory, restarting the container included. Two ways to actually apply a new file:

- **Wipe and reinitialize** (loses every database in the instance, not just the new one):

  ```bash
  docker compose down
  rm -rf mongo-data/*
  docker compose up -d
  ```

- **Apply it to the running instance instead** (keeps existing data — the normal case when you're
  just adding one more service). `mongo/init/` is bind-mounted at `/docker-entrypoint-initdb.d/`
  inside the container, so the new file is already there to run directly:

  ```bash
  docker compose exec -T mongodb mongosh -u root -p root-local-dev --authenticationDatabase admin \
    --quiet /docker-entrypoint-initdb.d/20-my-service.js
  ```

## Adding a scoped user for a new service or app (Redis)

Redis's official image has no `docker-entrypoint-initdb.d` equivalent, and there's no per-database
isolation to lean on the way Mongo has separate databases — a Redis instance is one flat keyspace,
even in clustered mode. So the pattern here is: give each service its own
[ACL](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/) user, scoped by
key prefix instead of by database, defined in its own file under `redis/acl.d/`. The container's
`entrypoint` concatenates every `*.acl` file there (plus a `default` user built from
`REDIS_ROOT_PASSWORD`) into one ACL file on every start — unlike Mongo's init scripts, this isn't a
one-time bootstrap, so adding a file just needs a restart, not a wiped volume.

To add one, drop a new file next to
[`redis/acl.d/10-todo-service.acl`](redis/acl.d/10-todo-service.acl), e.g.
`redis/acl.d/30-my-service.acl`:

```
user my_service on >my_service_local_dev ~my-service:* &my-service:* +@all -@dangerous
```

A service that runs a job queue also needs `+info` after `-@dangerous`, as in
[`redis/acl.d/20-iam-service.acl`](redis/acl.d/20-iam-service.acl).

Then point the service's Redis URI at it, keeping every key it writes under that same prefix
(`my-service:*`) — the ACL will refuse anything outside it:

```bash
MY_SERVICE_REDIS_URI=redis://my_service:my_service_local_dev@localhost:6379
```

Same rule as Mongo: these are local-dev-only credentials committed for convenience, never reused
outside this compose stack. After adding or editing a file:

```bash
docker compose restart redis
```

## Telemetry (traces, metrics, logs)

Every service sends OTLP to the Collector (`otel-collector/config.yaml`), which redacts credential headers and query
strings from spans and forwards to Grafana LGTM (`grafana/otel-lgtm`). Services never talk to Grafana directly, so
switching backend means editing the Collector config: it has commented exporter blocks for Google Cloud and Grafana Cloud.

- Start it: `pnpm infra:up`, run the services, open http://localhost:9300. The home page is the **Overview** dashboard.
- Grafana holds only what is in `grafana/`: `dashboards.yaml` loads the JSON files in `dashboards/`, and `datasources.yaml`
  defines Prometheus, Tempo and Loki and the links between them. Both replace the image's own files, so its default
  dashboards are gone. Edit a file, not the UI: Grafana reloads dashboards within 10 seconds and refuses UI edits.

| Dashboard | File in `grafana/dashboards/` | Shows |
| --- | --- | --- |
| Overview | `overview.json` | Headline counts, traffic, who calls whom, latest errors |
| Services | `services.json` | Request rate, p95 by service and route, status codes, auth failures, warnings |
| Errors | `errors.json` | Web app and service errors |
| Logs and traces | `correlation.json` | One trace's spans beside its logs; failed and slow traces; log search |
| Mail queue and data | `jobs-and-data.json` | Mail jobs and their log, MongoDB connections, database and Redis calls |
| Web app | `web-app.json` | Web vitals, calls from the browser, browser errors |
| Infrastructure | `infrastructure.json` | Redis and MongoDB: up or down, memory, load, connections |

[Screenshots of all seven](../docs/observability.md#dashboards). After you change a dashboard, take them again with
`node scripts/observability/shoot-dashboards.mjs`, then look at each image: they are published on the docs site.

To follow a problem from one signal to another:

- Log to trace: open a log line, then **Open trace**.
- Trace to logs: paste its id into **Logs and traces**, or click **Related logs** on a span.
- Latency to trace: click a dot on a p95 graph.

A counter that appears for the first time counts from its second value, so a one-off event can read 0 on a metric panel.
The error and mail totals on the Overview count log lines for that reason.

- The **Errors** dashboard (`grafana/dashboards/errors.json`, http://localhost:9300/d/gs-errors) shows web app and service
  errors: over time, by message, release and page, and their stacks. Click a trace id in "Last request before an error" to
  see the service logs of that request.
- Two alerts (`grafana/alerting/infrastructure.yaml`), "Redis is down" and "MongoDB is down". The Collector reads both servers every
  15 seconds, and an alert fires about two minutes after the numbers stop. If both fire, check the Collector first. They watch
  the servers, not whether a service can reach them; each service's `/` shows that.
- Two alerts (`grafana/alerting/errors.yaml`), each firing on more than 10 errors in 5 minutes from one app or service:
  "Web app error spike" (browser errors) and "Service error spike" (5xx responses and errors with no status, such as a
  crash; an expected 401 or 404 does not count). They show in Grafana only. To be told, add a contact point and a
  notification policy under Alerting in Grafana, or provision them in the same folder as `errors.yaml`. A single crash does
  not reach the threshold; lower it in that file if it should.
- **Browser telemetry:** `apps/todo-ui` sends traces, web vitals and errors to the Collector's HTTP receiver (`VITE_OTEL_COLLECTOR_URL`,
  `http://localhost:4318`). That receiver is public by nature: it holds no credentials, accepts CORS only from the origins under
  `receivers.otlp.protocols.http.cors.allowed_origins` (add your deployed UI origin there), and the `transform/redact`
  processor strips query strings again on the server, so a client that skips the browser-side filter still cannot store a token.
- **No rate limit at the Collector:** `otel/opentelemetry-collector-contrib` 0.166 ships only `memory_limiter` (it sheds load when
  memory is high, it does not limit per client). In production, put the OTLP/HTTP port behind a reverse proxy or load balancer
  that rate-limits per IP (for example nginx `limit_req`, Cloud Armor or a Cloudflare rule) and cap the body size.
