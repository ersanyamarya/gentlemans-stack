# Database users

## What it does

Every service shares one MongoDB server. In production, Better Auth's collections (password hashes and session tokens) go in
a database of their own, and only iam-service has a login that can read it:

| User | Used by | May read and write |
| --- | --- | --- |
| `app` | every other service | the app database (`gentlemans-stack`) |
| `iam_service` | iam-service | the app database and the sign-in database (`gentlemans-stack-auth`) |

Locally nothing changes: the services share one user and one database.

## How it works

### Create the users

Run the script once, with a login that may manage users. Running it again changes the passwords and puts the roles back.

```bash
export MONGO_ADMIN_URI='mongodb://<admin>:<password>@<host>/?authSource=admin&replicaSet=<name>'
export IAM_SERVICE_AUTH_DATABASE_NAME=gentlemans-stack-auth
export MONGO_APP_PASSWORD='<password>' IAM_SERVICE_MONGO_PASSWORD='<another password>'
node scripts/infra/mongo-users.mjs
```

`MONGO_DB_NAME`, `MONGO_APP_USER` and `IAM_SERVICE_MONGO_USER` change the defaults. The users are created in the app
database, so both connection strings name it, and that is also where they log in:

| Setting | Value |
| --- | --- |
| `MONGO_URI` of the other services | `mongodb://app:<password>@<host>/gentlemans-stack?replicaSet=<name>` |
| `MONGO_URI` of iam-service | `mongodb://iam_service:<password>@<host>/gentlemans-stack?replicaSet=<name>` |
| `IAM_SERVICE_AUTH_DATABASE_NAME` of iam-service | `gentlemans-stack-auth` |

On Cloud Run the two strings are the secrets `MONGO_URI` and `IAM_SERVICE_MONGO_URI`.

MongoDB Atlas does not let a connection create users. Add the two in Atlas, each with the `readWrite` role on the databases
in the table above, and use the connection string Atlas gives you.

### Move existing accounts

A project that already has accounts keeps them in the app database. **Stop every service**, [take a backup](backups.md), and
move the collections with the admin login, before iam-service starts with the new setting:

```bash
mongosh "$MONGO_ADMIN_URI" --eval '
const names = db.getSiblingDB("gentlemans-stack").getCollectionNames();
for (const name of ["account", "passkey", "rateLimit", "session", "twoFactor", "user", "verification"].filter((n) => names.includes(n))) {
  db.adminCommand({ renameCollection: `gentlemans-stack.${name}`, to: `gentlemans-stack-auth.${name}` });
}'
```

## In the code

- `scripts/infra/mongo-users.mjs` creates or updates the two users.
- `services/iam-service/src/main.ts` opens `IAM_SERVICE_AUTH_DATABASE_NAME` for Better Auth.
- `pnpm check:iam-boundary` fails when anything outside iam-service reads those collections.

## Rules

- Never give the other services iam-service's connection string.
- The script and the move were tried against a local replica set with authentication, not against a hosted database.
