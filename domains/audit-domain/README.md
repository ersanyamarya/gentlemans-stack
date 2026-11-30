# @gentlemans-stack/audit-domain

Mongoose persistence boundary for the append-only **audit log** (`audit_events` collection). The portable schema lives in
[`models/audit-model`](../../models/audit-model/README.md).

## What's in here

| File | Exports |
| --- | --- |
| audit.schema.ts | getAuditEventModel(connection, retentionDays?), AuditEventDocument, AuditEventMongooseModel |
| audit.repository.ts | createAuditDomainRepository(connection, logger, options?), AuditDomainRepository |

Rows are never updated, so the schema has no `updatedAt`, and the repository has no update or delete method.

## API

| Method | What it does |
| --- | --- |
| `record(event, { session? })` | Validates the event, drops `changes` fields the action does not allow (`AUDIT_CHANGE_FIELDS`) and stores one row. Pass the caller's `ClientSession` so the row commits or aborts with the change it describes. |
| `list({ workspaceId, action?, actorId?, cursor?, limit? })` | A workspace's events, newest first, as `{ items, nextCursor? }`. `limit` defaults to 50 (max 100). A malformed `cursor` is ignored. |

`options.retentionDays` adds a TTL index on `at`; without it every row is kept. The model is built once per connection, so the
option only takes effect the first time the repository is created on that connection.

## Indexes

- `{ workspaceId, at: -1 }`: the activity list.
- `{ workspaceId, action, at: -1 }`: the list filtered by action.
- `{ "actor.id", at: -1 }`: the list filtered by actor.

## Tests

`audit.repository.spec.ts` runs against a one-node in-memory replica set (transactions need one). It covers `record`
(serialization, the change allow-list, commit and abort with a session), `list` (order, workspace isolation, filters,
cursor paging) and that only `record` and `list` exist.
