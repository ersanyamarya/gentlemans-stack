---
name: add-synced-record
description: "Add a kind of record that works offline to a Flutter app with the sync engine (lib/core/sync): server model, generated client, record mapping, send order, version handling, screen and tests. Use when the app must create, edit or delete a new kind of data without a network, such as notes or tags inside a workspace, or when an online-only list should become offline-capable."
user-invocable: true
---

# Add a synced record

Run `flutter` and `pnpm nx run <app>:...` commands from the repo root. Paths below are relative to `apps/<app>/`. The worked
example is `apps/todo-mobile`: workspaces (a parent) and todos (its children). Its rules are in `docs/sync-engine.md`.

The engine (`lib/core/sync/`) knows a record only through one `RecordType`. Do not edit the engine to add a record.

## Check first that the engine fits

- The engine sends a record's final state: three offline edits become one update. When each action or their order counts, such
  as start, pause and finish, or chat messages, it needs an outbox instead. Say so and stop.
- It handles two levels: a record with no parent, and a child of one. A grandchild is not supported.
- A child list is loaded only for the parent that is open.

## Steps

1. **Model (server).** The service needs `list`, `create`, `update` and `delete` for the record; add missing ones with the
   `api-endpoints` skill. The engine depends on these:
   - Every record has `id`, `version` and `createdAt`.
   - `create` and `update` are idempotent (`Idempotency-Key`). `update` requires `version`, `delete` accepts it, and a stale one
     is refused with `version_outdated`.
   - `list` returns every record, in pages with `nextCursor` or in one answer.

2. **Client.** Add the paths to `swagger_parser.yaml` if its service has an `include_paths` filter, then run
   `pnpm nx run <app>:sync-api` and `pnpm nx run <app>:codegen`. Never edit `lib/data/api/`.

3. **Mapping.** Write `lib/features/<name>/<name>_record.dart`: a function that takes the generated API and returns a
   `RecordType`. Copy `lib/features/todos/todo_record.dart` for a child or `lib/features/workspaces/workspace_record.dart` for a
   parent, and read `lib/core/sync/record_type.dart`.
   - `name` is the box's name; `parent` is the parent type's `name`, or omitted.
   - Field keys are the server's JSON names, because screens show the saved record with the waiting fields on top.
   - `createFields` lists only what `create` takes. Any other field set before the create was sent follows as an update.
   - `trimmedFields` lists the text fields the server trims.
   - `create` and `update` pass `options` on to the call: it carries the key. `update` sends only the fields it got, plus
     `version`.
   - `parentId` is the parent's **server** id.
   - The key is a header in `options`, so leave the generated `idempotencyKey:` argument out. If the spec makes that header
     required, the argument is too and replaces it: pass `options.headers!['Idempotency-Key']! as String`.
   - The generated update model leaves a null field out of the request, so this mapping cannot clear a field. Clear a text field
     with `''`, or stop and say so if the server needs `null`.

4. **Order.** Add the type to the `types:` list of `startSyncOrOffer` in `lib/main.dart`, **after its parent**. Parents are sent
   first and deleted last, and a child waits until its parent has a server id. Make the same change in
   `test/support/test_app.dart`, both in its `types` list and in the box names it gives `LocalStore.open`.

5. **Screen.** Add the page with the `add-flutter-page` skill. Copy `lib/features/todos/todos_screen.dart`:
   - Read rows with `SyncedView`, `SyncedList` and `sync.repository.visible(type, parentId: ...)`, and show `SyncMark(row)`.
     Screens read the store, never an API answer.
   - Change records only with `sync.repository.create`, `edit` and `delete`. Each shows at once and sends later.
   - For a child, call `sync.open(parent.id)` while its parent's page is open (`_open` in that file), or its list never loads.
     `parent.id` is the id on the phone, not the server's.

6. **Version.** Read `row.saved?['version']` when the form or the delete question **opens**, and pass it as `baseVersion` to
   `edit` or `version` to `delete`. Reading it on save would overwrite a change someone else made while the form was open.

7. **Changes screen.** `lib/features/sync/changes_screen.dart` names each waiting and refused change and assumes there are only
   the types it lists: it picks headings, the edited field, its label and its length limit from a two-way test. Turn that into a
   `switch` on `entry.type` and add the new type, or its changes are shown as a workspace's.

8. **Texts.** Add every key to `assets/translations/en.json` and `de.json`.

9. **Tests.** Add `test/<name>_record_test.dart`, driving the real `RecordType` over a fake server. `test/sync/spec_test.dart`
   shows the setup: `FakeServices`, a `LocalStore` and a `SyncRepository`. Cover what the mapping can get wrong:
   - a create sends the key and only `createFields`, and the row keeps its `id` and gets a `serverId`
   - an edit sends only the changed fields and the version the form was filled from
   - `version_outdated` leaves the change refused, and nothing is sent again by itself
   - a delete sends the version
   - a load reads every page
   - for a child: nothing is sent until its parent is, and the call uses the parent's server id

   Add a widget test for the screen, with no network, in the way `test/changes_test.dart` drives the app.

10. **Verify:**

    ```bash
    pnpm nx run <app>:format
    pnpm nx run <app>:analyze
    pnpm nx run <app>:test
    pnpm nx run <app>:codegen-check
    ```

## Not covered

Deleting a parent on the server does not delete its children there unless the service does it. Check the service's `delete`.
