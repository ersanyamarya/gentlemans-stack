---
title: Sync engine
description: How the Flutter app keeps a copy of its data on the phone, sends changes made offline, and what the engine does not handle yet.
---

# Sync engine

## What it does

The Flutter app (`apps/todo-mobile`) keeps a copy of workspaces and todos on the phone. It shows that copy at once, accepts
changes without a network, and sends them to the server later. Each change is sent once, even when an answer is lost.

Code: `apps/todo-mobile/lib/core/sync/`. Screens for unsent and refused changes: `apps/todo-mobile/lib/features/sync/`. Tests:
`apps/todo-mobile/test/sync/`. The full rules, with rule numbers, are in [sync engine rules](sync-engine-rules.md).

## How it works

- **Store.** One Hive box per record type, one JSON text per row. A box `sync_meta` holds the owner's id. Rows are not encrypted.
- **Ids.** A row's `id` is made on the phone and never changes. The server's id is kept in `serverId`. Children point to their
  parent by the phone's `id`, so an answer to a create changes one row only.
- **Row fields.** `saved` is the server's last copy. `waiting` is the person's change. `attempt` is a frozen copy of the change
  while its answer is unknown. `refusal` holds the cause when the server said no. `gone` marks a record the server no longer lists.
- **Sending.** The attempt is saved before the request leaves. A retry sends the same input, version and `Idempotency-Key`.
  A late answer never marks a newer edit as sent.
- **Order.** Parents are sent before children. Deletes of children come before deletes of parents. A child waits while its
  parent has no `serverId`.
- **Loading.** A load reads every page of 100 until there is no next cursor. Rows are removed only after all pages arrived. A
  failed load changes nothing.
- **Retries.** A failed request waits 15 seconds, doubling up to 5 minutes, plus up to 20 % at random. A `Retry-After` header
  is always obeyed. A 401 pauses the run and checks the session with iam-service. It signs the person out only when no session
  is left.
- **When it runs.** After a change, when the app comes back online, when the app reopens, and on "Sync now". Nothing is sent
  while the app is closed or in the background. Only one run happens at a time.
- **Accounts.** Data is tied to one owner. A different signed-in user wipes the store, after asking when there are unsent changes.
  Guest data asks before it joins an account that already has workspaces.

## Limits

1. **Web keeps nothing after a reload.** The web store lives in memory, so unsent changes are lost on reload.
2. **Members, roles and invitations need a connection.** Those screens call iam-service directly and do not use the store.
   Offline, they show saved data only.
3. **A deleted workspace leaves its todos on the server** until `purge-todos` runs
   ([todo-service](../services/todo-service/README.md#purging-the-todos-of-deleted-workspaces)). Nothing in the app can reach them.
4. **No change feed.** The server has no query for changes since a time and keeps no trace of deleted records. A deleted
   record is found only when a full load no longer lists it.
5. **A power cut can lose the last write.** The system may not have written it to disk yet.
6. **Create limit.** A create sent 29 or more days ago with no answer is refused as `create_expired`. The person chooses
   "send as new" or "discard".

## When to add an outbox

The engine sends the final state of a record. Three offline edits become one update. That is right for todos.

Add an outbox only when each action counts, or the order of actions matters: start, pause and finish, or chat messages.

- An outbox has its own box with one entry per action: key, owner, action, the record's phone `id`, input and time.
- It sends in order. A retry stops every entry behind it. A refused entry becomes a note for the person.
- In a run it goes after creates and updates and before deletes, so its records already have a `serverId`.
- A record type belongs to the engine or to an outbox, never to both.

The starter has no outbox.

## Rules

- Keep a copy of the owner in `sync_meta` before the first row is written.
- Write one row at a time, and read it again before changing it after a request.
- Send the same key, input and version on every retry of one attempt.
- Never send one account's rows for another account. Send nothing while a question about the owner is open.
- A new record type is added through its record description (`record_type.dart`), not by changing the engine.
