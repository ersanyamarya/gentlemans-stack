# Backups

## What it does

`mongodump` and `mongorestore`, MongoDB's own tools, copy the whole database server into one compressed file and back. Both
are inside the `mongo` image, so there is nothing to install. The commands below are for the local database that
`pnpm infra:up` starts; run them from the repository root.

Redis is not backed up: it holds caches and queued jobs.

## How it works

### Back up

```bash
mkdir -p ~/mongo-backups
docker compose -f LOCAL_INFRA/docker-compose.yml exec -T mongodb sh -c 'mongodump --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --oplog --gzip --archive' > ~/mongo-backups/backup.archive.gz
```

`--oplog` also saves the writes made while the dump runs, so the file is the database at one moment, with the services still
running. It works only on a replica set and only for the whole server, so there is no `--db`. Give each backup its own name,
and keep a copy on another machine.

### Restore

This replaces the application's data with the backup's. **Stop every service first.**

1. Empty the database. On a new computer it is already empty, and this does nothing.

   ```bash
   docker compose -f LOCAL_INFRA/docker-compose.yml exec -T mongodb sh -c 'mongosh --quiet --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --eval "db.getSiblingDB(\"gentlemans-stack\").dropDatabase()"'
   ```

2. Restore the file.

   ```bash
   docker compose -f LOCAL_INFRA/docker-compose.yml exec -T mongodb sh -c 'mongorestore --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --oplogReplay --gzip --archive' < ~/mongo-backups/backup.archive.gz
   ```

Do not add `--drop`. It replaces the database users too, the restore loses its own login halfway, and the indexes are never
created. Without it, users that already exist are kept as they are.

### Rehearse a restore

A backup you have never restored is a guess. Restore it into an empty, throwaway server and compare. Stop the services
first, so nothing changes between the backup and the comparison.

1. Back up, then record a count and a hash of every collection.

   ```bash
   docker compose -f LOCAL_INFRA/docker-compose.yml exec -T mongodb sh -c 'mongosh --quiet --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --eval "const d = db.getSiblingDB(\"gentlemans-stack\"); Object.entries(d.runCommand({ dbHash: 1 }).collections).sort().forEach(([name, hash]) => print(name, d.getCollection(name).countDocuments(), hash))"' > ~/mongo-backups/source.txt
   ```

2. Start an empty replica set of one, with no published port and no login.

   ```bash
   docker run -d --name restore-rehearsal mongo:8.0 --replSet rs0
   until docker exec restore-rehearsal mongosh --quiet --eval 'db.hello()' > /dev/null 2>&1; do sleep 1; done
   docker exec restore-rehearsal mongosh --quiet --eval 'rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "localhost:27017" }] })'
   until docker exec restore-rehearsal mongosh --quiet --eval 'db.hello().isWritablePrimary' | grep -q true; do sleep 1; done
   ```

3. Restore into it, and compare. `diff` prints nothing when the records are the same.

   ```bash
   docker exec -i restore-rehearsal mongorestore --oplogReplay --gzip --archive < ~/mongo-backups/backup.archive.gz
   docker exec restore-rehearsal mongosh --quiet --eval 'const d = db.getSiblingDB("gentlemans-stack"); Object.entries(d.runCommand({ dbHash: 1 }).collections).sort().forEach(([name, hash]) => print(name, d.getCollection(name).countDocuments(), hash))' > ~/mongo-backups/restored.txt
   diff ~/mongo-backups/source.txt ~/mongo-backups/restored.txt
   ```

4. Remove the throwaway server and its data.

   ```bash
   docker rm -f -v restore-rehearsal
   ```

### The replica set

The server you restore into must be a replica set, even with one member: the services write in transactions, which a
standalone server refuses. The local `mongodb` service and step 2 above each set one up. On your own server, start `mongod`
with `--replSet` and run `rs.initiate()` once.

## The sign-in data

Better Auth's accounts and sessions are ordinary collections, so the backup holds them, including password hashes and session
tokens. Protect the file like the database itself.

- Keep `IAM_SERVICE_AUTH_SECRET` somewhere safe, apart from the file. Two-factor secrets are encrypted with it, so a restore
  with another secret cannot read them.
- With `IAM_SERVICE_AUTH_DATABASE_NAME` set, those collections are in that database. The backup still holds them; drop and
  compare that database too.

## In the code

- `LOCAL_INFRA/docker-compose.yml` starts `mongodb` as the replica set `rs0`, with a root login.

## Rules

- These commands were run only against the local setup. A hosted database has its own backup service and its own limits on
  these tools: read its documentation, and rehearse a restore there as well.
