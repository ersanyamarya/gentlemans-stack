# Local infrastructure

Docker Compose services for local development. Starts with MongoDB and a Mongo Express UI on top
of it.

## Usage

```bash
cd LOCAL_INFRA
cp .env.example .env   # optional — defaults already work
docker compose up -d
```

Or, from the repo root: `pnpm infra:up` / `pnpm infra:down`.

- MongoDB: `mongodb://localhost:${MONGO_PORT:-27017}` (root credentials from `.env`)
- Mongo Express: http://localhost:${MONGO_EXPRESS_PORT:-8081} (basic-auth credentials from `.env`)

Data lives in `./mongo-data`, a plain local directory (not a named Docker volume) — inspect or
wipe it directly.

## Adding a database for a new service or app

Services never use the Mongo root user. Each service gets its own database and scoped
application user, provisioned by a script in `mongo/init/` — Mongo's
[`docker-entrypoint-initdb.d`](https://hub.docker.com/_/mongo) mechanism runs every `.js`/`.sh`
file there, in filename order, but **only the first time a container starts against an empty
`./mongo-data`**.

To add one, drop a new file next to [`mongo/init/10-todo-service.js`](mongo/init/10-todo-service.js),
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

To re-run init scripts (e.g. after adding a new one), the data directory has to be empty again:

```bash
docker compose down
rm -rf mongo-data/*
docker compose up -d
```
