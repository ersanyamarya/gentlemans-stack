import 'dart:convert';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/sync/local_store.dart';
import 'package:todo_mobile/core/sync/sync_state.dart';

import 'support/fake_api.dart';
import 'support/test_app.dart';

const _todoId = '6b0fb267a28ae3a41944ed21';
const _workspace = '/workspaces/$fixtureWorkspaceId';

List<String> _writes(TestApp app) => [
  for (final request in app.http.requests)
    if (request.method != 'GET') '${request.method} ${request.path}',
];

Map<String, Object?> _body(TestApp app, String method, String path) {
  final data = app.http.requests
      .lastWhere((r) => r.method == method && r.path == path)
      .data;
  return (data is String ? jsonDecode(data) : data) as Map<String, Object?>;
}

Future<void> _tap(WidgetTester tester, Finder finder) async {
  await tester.tap(finder);
  await settle(tester);
}

/// A todo the server knows, with a change of the phone's on it.
SyncRow _changed({
  required ChangeKind kind,
  String? cause,
  Map<String, Object?> fields = const {},
}) => SyncRow(
  id: _todoId,
  parentId: fixtureWorkspaceId,
  refusal: cause == null ? null : Refusal(at: DateTime.now(), cause: cause),
  saved: todoJson(title: 'Theirs', id: _todoId, version: 1),
  serverId: _todoId,
  waiting: Change(
    baseVersion: 0,
    change: 1,
    fields: fields,
    key: 'key-1',
    kind: kind,
  ),
);

/// A signed-in app whose store holds [todos] and [workspaces], on the list of
/// changes.
Future<TestApp> _onChanges(
  WidgetTester tester, {
  List<SyncRow> todos = const [],
  List<SyncRow>? workspaces,
}) async {
  final app = TestApp.signedIn();
  app.http.on(
    'GET',
    '/',
    FakeReply(
      200,
      todoPageJson([todoJson(title: 'Theirs', id: _todoId, version: 1)]),
    ),
  );
  app.seed = (store) async {
    await store.setOwner(fixtureUserId);
    final rows = {
      'workspaces':
          workspaces ??
          [
            SyncRow(
              id: fixtureWorkspaceId,
              saved: workspaceJson(),
              serverId: fixtureWorkspaceId,
            ),
          ],
      'todos': todos,
    };
    for (final MapEntry(key: type, value: list) in rows.entries) {
      for (final row in list) {
        await store.update(type, row.id, (_) => row);
      }
    }
  };
  await app.launch(tester);
  app.router.go('/changes');
  await settle(tester);
  return app;
}

void main() {
  testWidgets('the status counts what waits offline and lists it', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    await app.launch(tester);
    expect(find.textContaining('Up to date'), findsOneWidget);

    app.network.add([ConnectivityResult.none]);
    app.http
      ..on('POST', '/workspaces', const FakeReply.offline())
      ..on('GET', '/workspaces', const FakeReply.offline());
    await settle(tester);
    expect(find.text('Offline'), findsOneWidget);
    await tester.runAsync(
      () => app.sync.repository.create('workspaces', {'name': 'Garden'}),
    );
    await settle(tester);

    await _tap(tester, find.text('Offline, 1 waiting'));
    expect(find.text('New workspace: Garden'), findsOneWidget);
    expect(find.text('Waiting for the server'), findsOneWidget);
    expect(find.text('Discard'), findsNothing);

    // Back online, "Sync now" sends it.
    app.http
      ..on('POST', '/workspaces', FakeReply(200, workspaceJson(id: 'w2')))
      ..on('GET', '/workspaces', FakeReply(200, [workspaceJson()]));
    app.network.add([ConnectivityResult.wifi]);
    await settle(tester);
    expect(find.text('No changes are waiting.'), findsOneWidget);
    expect(find.textContaining('Up to date'), findsOneWidget);
  });

  testWidgets('a refused edit shows both versions and is edited again', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http
      ..on(
        'PATCH',
        '/$_todoId',
        const FakeReply(409, {
          'code': 'RESOURCE_CONFLICT',
          'data': {'cause': 'version_outdated'},
        }),
      )
      ..on(
        'GET',
        '/',
        FakeReply(
          200,
          todoPageJson([todoJson(title: 'Theirs', id: _todoId, version: 1)]),
        ),
      );
    app.seed = (store) async {
      await store.setOwner(fixtureUserId);
      await store.update(
        'workspaces',
        fixtureWorkspaceId,
        (_) => SyncRow(
          id: fixtureWorkspaceId,
          saved: workspaceJson(),
          serverId: fixtureWorkspaceId,
        ),
      );
      await store.update(
        'todos',
        _todoId,
        (_) => SyncRow(
          id: _todoId,
          parentId: fixtureWorkspaceId,
          saved: todoJson(title: 'Before', id: _todoId),
          serverId: _todoId,
          waiting: const Change(
            baseVersion: 0,
            change: 1,
            fields: {'title': 'Mine'},
            key: 'key-1',
            kind: ChangeKind.update,
          ),
        ),
      );
    };
    await app.launch(tester);

    await _tap(tester, find.text('1 needs attention'));
    expect(find.text('Edited todo: Mine'), findsOneWidget);
    expect(find.text('Acme'), findsOneWidget);
    expect(
      find.text('Someone changed it before your change arrived.'),
      findsOneWidget,
    );
    expect(find.text('Yours: Mine'), findsOneWidget);
    expect(find.text('On the server: Theirs, Not done'), findsOneWidget);

    app.http.on(
      'PATCH',
      '/$_todoId',
      FakeReply(200, todoJson(title: 'Both', id: _todoId, version: 2)),
    );
    await _tap(tester, find.text('Edit again'));
    await tester.enterText(find.byType(TextField), 'Both');
    await tester.pump();
    await _tap(tester, find.widgetWithText(FilledButton, 'Save'));

    expect(_body(app, 'PATCH', '/$_todoId'), containsPair('title', 'Both'));
    expect(_body(app, 'PATCH', '/$_todoId'), containsPair('version', 1));
    expect(find.text('No changes are waiting.'), findsOneWidget);
  });

  testWidgets("edit again waits for the server's newer version", (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http.on('GET', '/', const FakeReply.offline());
    app.seed = (store) async {
      await store.setOwner(fixtureUserId);
      await store.update(
        'workspaces',
        fixtureWorkspaceId,
        (_) => SyncRow(
          id: fixtureWorkspaceId,
          saved: workspaceJson(),
          serverId: fixtureWorkspaceId,
        ),
      );
      await store.update(
        'todos',
        _todoId,
        (_) => SyncRow(
          id: _todoId,
          parentId: fixtureWorkspaceId,
          refusal: Refusal(at: DateTime.now(), cause: 'version_outdated'),
          saved: todoJson(title: 'Before', id: _todoId),
          serverId: _todoId,
          waiting: const Change(
            baseVersion: 0,
            change: 1,
            fields: {'title': 'Mine'},
            key: 'key-1',
            kind: ChangeKind.update,
          ),
        ),
      );
    };
    await app.launch(tester);
    app.router.go('/changes');
    await settle(tester);

    final button = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Edit again'),
    );
    expect(button.onPressed, isNull);
  });

  testWidgets('a refused delete is discarded and the todo stays', (
    tester,
  ) async {
    final app = await _onChanges(
      tester,
      todos: [_changed(kind: ChangeKind.delete, cause: 'insufficient_role')],
    );
    expect(find.text('Deleted todo: Theirs'), findsOneWidget);
    expect(find.text('Your role does not allow this.'), findsOneWidget);
    expect(find.text('Yours: Delete'), findsOneWidget);

    await _tap(tester, find.text('Discard'));

    expect(find.text('No changes are waiting.'), findsOneWidget);
    expect(_writes(app), isEmpty);
    final row = app.sync.repository.store.row('todos', _todoId)!;
    expect(row.state, SyncState.synced);
  });

  testWidgets('a refused delete is edited again', (tester) async {
    final app = await _onChanges(
      tester,
      todos: [_changed(kind: ChangeKind.delete, cause: 'something_new')],
    );
    expect(find.text('The server did not accept this change.'), findsOneWidget);
    app.http.on(
      'PATCH',
      '/$_todoId',
      FakeReply(200, todoJson(title: 'Kept', id: _todoId, version: 2)),
    );

    await _tap(tester, find.text('Edit again'));
    // A newer copy arrives while the form is open.
    await tester.runAsync(
      () => app.sync.repository.store.update(
        'todos',
        _todoId,
        (row) => row?.copyWith(
          saved: () => todoJson(title: 'Newer', id: _todoId, version: 5),
        ),
      ),
    );
    await tester.enterText(find.byType(TextField), 'Kept');
    await tester.pump();
    await _tap(tester, find.widgetWithText(FilledButton, 'Save'));

    expect(_writes(app), ['PATCH /$_todoId']);
    expect(_body(app, 'PATCH', '/$_todoId'), containsPair('version', 1));
  });

  testWidgets('an expired create is sent as new with a new key', (
    tester,
  ) async {
    final app = await _onChanges(
      tester,
      todos: [
        SyncRow(
          id: 'local-1',
          parentId: fixtureWorkspaceId,
          refusal: Refusal(at: DateTime(2026), cause: 'create_expired'),
          waiting: const Change(
            change: 1,
            fields: {'title': 'Late'},
            key: 'old-key',
            kind: ChangeKind.create,
          ),
        ),
      ],
    );
    expect(find.text('New todo: Late'), findsOneWidget);
    expect(find.text('Edit again'), findsNothing);
    app.http.on(
      'POST',
      '/',
      FakeReply(200, todoJson(title: 'Late', id: _todoId)),
    );

    await _tap(tester, find.text('Send as new'));

    final sent = app.http.requests.singleWhere((r) => r.method == 'POST');
    expect(sent.headers['Idempotency-Key'], isNot('old-key'));
  });

  testWidgets('discarding a refused workspace asks about its todos', (
    tester,
  ) async {
    final app = await _onChanges(
      tester,
      workspaces: [
        SyncRow(
          id: 'local-ws',
          refusal: Refusal(at: DateTime.now(), cause: 'something_new'),
          waiting: const Change(
            change: 1,
            fields: {'name': 'Garden'},
            key: 'k1',
            kind: ChangeKind.create,
          ),
        ),
      ],
      todos: const [
        SyncRow(
          id: 'local-todo',
          parentId: 'local-ws',
          waiting: Change(
            change: 2,
            fields: {'title': 'Seeds'},
            key: 'k2',
            kind: ChangeKind.create,
          ),
        ),
      ],
    );

    await _tap(tester, find.text('Discard'));
    expect(find.text('1 unsent todo change in it is lost.'), findsOneWidget);
    await _tap(tester, find.text('Cancel'));
    expect(find.text('New todo: Seeds'), findsOneWidget);

    await _tap(tester, find.text('Discard'));
    await _tap(tester, find.widgetWithText(FilledButton, 'Discard').last);
    expect(find.text('No changes are waiting.'), findsOneWidget);
    expect(app.sync.repository.store.rows('todos'), isEmpty);
  });

  testWidgets('a record that is gone can only be discarded', (tester) async {
    final app = await _onChanges(
      tester,
      todos: [
        _changed(
          kind: ChangeKind.update,
          cause: 'not_a_member',
          fields: {'title': 'Mine'},
        ).copyWith(gone: true),
      ],
    );
    expect(find.text('On the server: No longer there'), findsOneWidget);
    expect(find.text('Edit again'), findsNothing);

    await _tap(tester, find.text('Discard'));
    expect(app.sync.repository.store.rows('todos'), isEmpty);
    expect(app.http.requests.where((r) => r.path == _workspace), isEmpty);
  });

  group('saved data that cannot be read', () {
    Future<(TestApp, List<String>)> open(
      WidgetTester tester, {
      required Object error,
    }) async {
      var broken = true;
      final calls = <String>[];
      final app = TestApp.signedIn();
      app.openStore = (types) async {
        calls.add('open');
        if (broken) throw error;
        return await LocalStore.open(types: types, inMemory: true);
      };
      app.deleteStore = (types) {
        calls.add('delete');
        broken = false;
        return Future.value();
      };
      await app.launch(tester);
      return (app, calls);
    }

    testWidgets('is retried, and deleted only after a yes', (tester) async {
      final (_, calls) = await open(
        tester,
        error: const StoreUnreadable('sync_todos'),
      );
      expect(find.text("Your saved data can't be opened."), findsOneWidget);

      await _tap(tester, find.text('Try again'));
      expect(calls, ['open', 'open']);
      expect(find.text("It still can't be opened."), findsOneWidget);

      await _tap(tester, find.text('Delete from this device'));
      await _tap(tester, find.text('Cancel'));
      expect(calls, ['open', 'open']);

      await _tap(tester, find.text('Delete from this device'));
      expect(
        find.text('Changes that have not reached the server are lost.'),
        findsOneWidget,
      );
      await _tap(tester, find.widgetWithText(FilledButton, 'Delete'));
      expect(calls, ['open', 'open', 'delete', 'open']);
      expect(find.text('Acme'), findsOneWidget);
    });

    testWidgets('is not offered for deletion after another failure', (
      tester,
    ) async {
      await open(tester, error: StateError('no directory'));
      expect(find.text('Try again'), findsOneWidget);
      expect(find.text('Delete from this device'), findsNothing);
    });
  });
}
