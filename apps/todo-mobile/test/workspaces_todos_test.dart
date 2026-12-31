import 'dart:async';
import 'dart:convert';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';
import 'support/test_app.dart';

const _todoId = '6b0fb267a28ae3a41944ed21';
const _newId = '6b0fb267a28ae3a41944ed99';
const _waiting = 'Waiting for the server';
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

Future<void> _enter(WidgetTester tester, String text, String confirm) async {
  await tester.enterText(find.byType(TextField), text);
  await tester.pump();
  await _tap(tester, find.widgetWithText(FilledButton, confirm));
}

Future<void> _sync(WidgetTester tester, TestApp app) async {
  await tester.runAsync(app.sync.syncNow);
  await settle(tester);
}

/// A signed-in app with one todo, on the page of its workspace.
Future<TestApp> _onTodos(
  WidgetTester tester, {
  String role = 'owner',
  Map<String, Object?>? todo,
}) async {
  final app = TestApp.signedIn();
  app.http
    ..on('GET', '/workspaces', FakeReply(200, [workspaceJson(role: role)]))
    ..on(
      'GET',
      '/',
      FakeReply(
        200,
        todoPageJson([todo ?? todoJson(title: 'Ship it', id: _todoId)]),
      ),
    );
  await app.launch(tester);
  await _tap(tester, find.text('Acme'));
  return app;
}

void main() {
  testWidgets('the workspace list shows a spinner until its first load', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    final loading = Completer<void>();
    app.http.holds['GET /workspaces'] = loading.future;
    await app.startSync(tester);
    await tester.runAsync(app.auth.restore);

    await tester.pumpWidget(app.widget());
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    expect(find.textContaining('not in a workspace'), findsNothing);
    loading.complete();
    await settle(tester);
    expect(find.text('Acme'), findsOneWidget);
    expect(find.text('Owner'), findsOneWidget);
  });

  testWidgets('a person with no workspace is told to create one', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http.on('GET', '/workspaces', const FakeReply(200, <Object?>[]));

    await app.launch(tester);

    expect(find.textContaining('Create one to get started'), findsOneWidget);
  });

  testWidgets('a failed first load says so, and a retry recovers', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http.on('GET', '/workspaces', const FakeReply(500, {}));
    await app.launch(tester);
    expect(find.text("Couldn't load this list."), findsOneWidget);
    expect(find.textContaining('not in a workspace'), findsNothing);

    app.http.on('GET', '/workspaces', FakeReply(200, [workspaceJson()]));
    await _tap(tester, find.widgetWithText(FilledButton, 'Try again'));

    expect(find.text('Acme'), findsOneWidget);
  });

  testWidgets('a first load without a network says so, not "no todos"', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    await app.launch(tester);
    app.http.on('GET', '/', const FakeReply.offline());
    app.network.add([ConnectivityResult.none]);

    await _tap(tester, find.text('Acme'));

    expect(find.textContaining("Can't reach the server"), findsOneWidget);
    expect(find.text('No todos in this workspace yet.'), findsNothing);
  });

  testWidgets('lists todos, newest first, done ones marked', (tester) async {
    final app = TestApp.signedIn();
    app.http.on(
      'GET',
      '/',
      FakeReply(
        200,
        todoPageJson([
          todoJson(title: 'Older one', done: true),
          todoJson(title: 'Newer', createdAt: '2026-12-03T06:00:00.000Z'),
        ]),
      ),
    );
    await app.launch(tester);

    await _tap(tester, find.text('Acme'));

    expect(
      tester.getTopLeft(find.text('Newer')).dy,
      lessThan(tester.getTopLeft(find.text('Older one')).dy),
    );
    expect(find.byIcon(Icons.check_circle), findsOneWidget);
    expect(find.byIcon(Icons.radio_button_unchecked), findsOneWidget);
    expect(find.byTooltip(_waiting), findsNothing);
    expect(
      app.http.requests
          .lastWhere((r) => r.uri.queryParameters.containsKey('workspaceId'))
          .uri
          .queryParameters['workspaceId'],
      fixtureWorkspaceId,
    );
  });

  testWidgets('a todo made offline shows at once, marked, and is sent later', (
    tester,
  ) async {
    final app = await _onTodos(tester);
    app.http.on('POST', '/', const FakeReply.offline());

    await _tap(tester, find.text('New todo'));
    await _enter(tester, '  Buy milk  ', 'Create');

    expect(find.text('Buy milk'), findsOneWidget);
    expect(find.byTooltip(_waiting), findsOneWidget);
    expect(
      tester.getTopLeft(find.text('Buy milk')).dy,
      lessThan(tester.getTopLeft(find.text('Ship it')).dy),
    );

    app.http
      ..on('POST', '/', FakeReply(200, todoJson(title: 'Buy milk', id: _newId)))
      ..on(
        'GET',
        '/',
        FakeReply(200, todoPageJson([todoJson(title: 'Buy milk', id: _newId)])),
      );
    await _sync(tester, app);

    expect(_body(app, 'POST', '/'), {
      'title': 'Buy milk',
      'workspaceId': fixtureWorkspaceId,
    });
    expect(find.text('Buy milk'), findsOneWidget);
    expect(find.byTooltip(_waiting), findsNothing);
  });

  testWidgets('completing a todo is an update with its version', (
    tester,
  ) async {
    final app = await _onTodos(tester);
    app.http.on('PATCH', '/$_todoId', const FakeReply.offline());

    await _tap(tester, find.byTooltip('Mark as done'));

    expect(find.byIcon(Icons.check_circle), findsOneWidget);
    expect(find.byTooltip(_waiting), findsOneWidget);
    expect(_body(app, 'PATCH', '/$_todoId'), {
      'done': true,
      'version': 0,
      'workspaceId': fixtureWorkspaceId,
    });

    await _tap(tester, find.byTooltip('Mark as not done'));
    expect(find.byIcon(Icons.radio_button_unchecked), findsOneWidget);
  });

  testWidgets('an edit sends the version the form was filled from', (
    tester,
  ) async {
    final app = await _onTodos(tester);
    app.http.on('PATCH', '/$_todoId', const FakeReply.offline());
    await _tap(tester, find.byTooltip('Edit todo'));
    // Someone else's edit is loaded while the form is open.
    app.http.on(
      'GET',
      '/',
      FakeReply(
        200,
        todoPageJson([todoJson(title: 'Theirs', id: _todoId, version: 4)]),
      ),
    );
    await _sync(tester, app);

    await _enter(tester, 'Mine', 'Save');

    expect(_body(app, 'PATCH', '/$_todoId'), {
      'title': 'Mine',
      'version': 0,
      'workspaceId': fixtureWorkspaceId,
    });
    expect(find.text('Mine'), findsOneWidget);
  });

  testWidgets('deleting a todo asks first', (tester) async {
    final app = await _onTodos(tester);
    app.http.on('DELETE', '/$_todoId', const FakeReply.offline());

    await _tap(tester, find.byTooltip('Delete todo'));
    await _tap(tester, find.text('Cancel'));
    expect(find.text('Ship it'), findsOneWidget);
    expect(_writes(app), isEmpty);

    await _tap(tester, find.byTooltip('Delete todo'));
    await _tap(tester, find.widgetWithText(FilledButton, 'Delete'));

    expect(find.text('Ship it'), findsNothing);
    expect(_writes(app), ['DELETE /$_todoId']);
  });

  testWidgets('a viewer only reads', (tester) async {
    final app = await _onTodos(tester, role: 'viewer');

    expect(find.text('Ship it'), findsOneWidget);
    expect(find.text('New todo'), findsNothing);
    expect(find.byTooltip('Mark as done'), findsNothing);
    expect(find.byTooltip('Edit todo'), findsNothing);
    expect(find.byTooltip('Delete todo'), findsNothing);
    await tester.pageBack();
    await settle(tester);
    expect(find.byTooltip('Rename workspace'), findsNothing);
    expect(app.sync.unsent, 0);
  });

  testWidgets("a member does not delete another person's todo", (tester) async {
    await _onTodos(
      tester,
      role: 'member',
      todo: todoJson(title: 'Theirs', id: _todoId, ownerId: 'someone-else'),
    );

    expect(find.byTooltip('Edit todo'), findsOneWidget);
    expect(find.byTooltip('Delete todo'), findsNothing);
  });

  testWidgets('a renamed workspace is sent with its version', (tester) async {
    final app = TestApp.signedIn();
    app.http.on(
      'PATCH',
      '/workspaces/$fixtureWorkspaceId',
      const FakeReply.offline(),
    );
    await app.launch(tester);

    await _tap(tester, find.byTooltip('Rename workspace'));
    await _enter(tester, 'Acme 2', 'Save');

    expect(find.text('Acme 2'), findsOneWidget);
    expect(find.byTooltip(_waiting), findsOneWidget);
    expect(_body(app, 'PATCH', '/workspaces/$fixtureWorkspaceId'), {
      'name': 'Acme 2',
      'version': 0,
    });
    await _tap(tester, find.text('Acme 2'));
    expect(find.widgetWithText(AppBar, 'Acme 2'), findsOneWidget);
  });

  testWidgets('a rename sends the version the form was filled from', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http.on(
      'PATCH',
      '/workspaces/$fixtureWorkspaceId',
      const FakeReply.offline(),
    );
    await app.launch(tester);
    await _tap(tester, find.byTooltip('Rename workspace'));
    app.http.on(
      'GET',
      '/workspaces',
      FakeReply(200, [
        {...workspaceJson(name: 'Theirs'), 'version': 4},
      ]),
    );
    await _sync(tester, app);

    await _enter(tester, 'Mine', 'Save');

    expect(_body(app, 'PATCH', '/workspaces/$fixtureWorkspaceId'), {
      'name': 'Mine',
      'version': 0,
    });
  });

  testWidgets('a todo in a waiting workspace is sent after it', (tester) async {
    final app = TestApp.signedIn();
    app.http.on('POST', '/workspaces', const FakeReply.offline());
    await app.launch(tester);

    await _tap(tester, find.text('New workspace'));
    await _enter(tester, 'Home', 'Create');
    await _tap(tester, find.text('Home'));
    expect(find.text('No todos in this workspace yet.'), findsOneWidget);
    await _tap(tester, find.text('New todo'));
    await _enter(tester, 'Buy milk', 'Create');

    expect(find.text('Buy milk'), findsOneWidget);
    expect(_writes(app), everyElement('POST /workspaces'));

    final home = workspaceJson(id: _newId, name: 'Home');
    final milk = {
      ...todoJson(title: 'Buy milk', id: _todoId),
      'workspaceId': _newId,
    };
    app.http
      ..on('POST', '/workspaces', FakeReply(200, home))
      ..on('GET', '/workspaces', FakeReply(200, [workspaceJson(), home]))
      ..on('POST', '/', FakeReply(200, milk))
      ..on('GET', '/', FakeReply(200, todoPageJson([milk])));
    app.http.requests.clear();
    await _sync(tester, app);

    expect(_writes(app), ['POST /workspaces', 'POST /']);
    expect(_body(app, 'POST', '/')['workspaceId'], _newId);
    expect(find.text('Buy milk'), findsOneWidget);
    expect(find.byTooltip(_waiting), findsNothing);
  });

  testWidgets('a workspace opened again is loaded again', (tester) async {
    final app = await _onTodos(tester);
    await tester.pageBack();
    await settle(tester);
    app.http.on(
      'GET',
      '/',
      FakeReply(200, todoPageJson([todoJson(title: 'Fresh', id: _newId)])),
    );

    await _tap(tester, find.text('Acme'));

    expect(find.text('Fresh'), findsOneWidget);
    expect(find.text('Ship it'), findsNothing);
  });

  testWidgets('a list loaded as empty still says so without a network', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    await app.launch(tester);
    await _tap(tester, find.text('Acme'));
    await tester.pageBack();
    await settle(tester);
    app.http.on('GET', '/', const FakeReply.offline());
    app.network.add([ConnectivityResult.none]);

    await _tap(tester, find.text('Acme'));

    expect(find.text('No todos in this workspace yet.'), findsOneWidget);

    await tester.runAsync(app.sync.repository.store.wipe);
    expect(
      app.sync.repository.store.loaded('todos', fixtureWorkspaceId),
      isFalse,
    );
  });

  testWidgets('a 401 from todo-service ends on the login page', (tester) async {
    final app = TestApp.signedIn();
    app.http.on('GET', '/', const FakeReply(401, {'code': 'UNAUTHORIZED'}));
    await app.launch(tester);
    app.http.on('GET', '/auth/get-session', const FakeReply(200, null));

    await _tap(tester, find.text('Acme'));

    expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
    expect(app.store.token, isNull);
  });

  testWidgets("another account does not see the last one's unsent data", (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http.on('POST', '/workspaces', const FakeReply.offline());
    await app.launch(tester);
    await _tap(tester, find.text('New workspace'));
    await _enter(tester, 'Private', 'Create');

    app.http.on(
      'GET',
      '/auth/get-session',
      sessionReply(userId: 'someone-else'),
    );
    await tester.runAsync(app.auth.restore);
    await settle(tester);

    expect(find.textContaining('another account'), findsOneWidget);
    expect(find.text('Acme'), findsNothing);
    expect(find.text('Private'), findsNothing);
  });

  /// The workspace list, with two todos that could not be sent.
  Future<TestApp> withUnsentTodos(WidgetTester tester) async {
    final app = await _onTodos(tester);
    app.http.on('POST', '/', const FakeReply.offline());
    for (final title in ['One', 'Two']) {
      await _tap(tester, find.widgetWithText(FilledButton, 'New todo'));
      await _enter(tester, title, 'Create');
    }
    app.router.go('/');
    await settle(tester);
    return app;
  }

  testWidgets('deleting a workspace names the unsent changes and sends one '
      'delete', (tester) async {
    final app = await withUnsentTodos(tester);
    app.http.on('DELETE', _workspace, const FakeReply.offline());

    await _tap(tester, find.byTooltip('Delete workspace'));
    expect(
      find.text(
        '“Acme” and its todos are deleted for every member. '
        '2 unsent changes are lost.',
      ),
      findsOneWidget,
    );
    await _tap(tester, find.widgetWithText(TextButton, 'Cancel'));
    expect(find.text('Acme'), findsOneWidget);
    expect(_writes(app), isNot(contains('DELETE $_workspace')));

    // Offline it is gone at once, and waits.
    await _tap(tester, find.byTooltip('Delete workspace'));
    await _tap(tester, find.widgetWithText(FilledButton, 'Delete'));
    expect(find.text('Acme'), findsNothing);
    expect(app.sync.unsent, greaterThan(0));

    final before = _writes(app).length;
    app.http
      ..on('DELETE', _workspace, const FakeReply(200, {'id': 'gone'}))
      ..on('GET', '/workspaces', const FakeReply(200, <Object?>[]));
    await _sync(tester, app);

    expect(_writes(app).skip(before), ['DELETE $_workspace']);
    expect(_body(app, 'DELETE', _workspace), {'version': 0});
    expect(app.sync.repository.store.rows('workspaces'), isEmpty);
    expect(app.sync.repository.store.rows('todos'), isEmpty);
  });

  testWidgets('a refused workspace delete brings it back with its todos', (
    tester,
  ) async {
    final app = await withUnsentTodos(tester);
    app.http.on(
      'DELETE',
      _workspace,
      const FakeReply(409, {
        'code': 'RESOURCE_CONFLICT',
        'data': {'cause': 'version_outdated'},
      }),
    );

    await _tap(tester, find.byTooltip('Delete workspace'));
    await _tap(tester, find.widgetWithText(FilledButton, 'Delete'));
    // The failed creates left the engine waiting to try again.
    await _sync(tester, app);

    expect(_writes(app), contains('DELETE $_workspace'));
    expect(find.text('Acme'), findsOneWidget);
    expect(find.byTooltip('Refused by the server'), findsOneWidget);
    await _tap(tester, find.text('Acme'));
    expect(find.text('One'), findsOneWidget);
    expect(find.text('Two'), findsOneWidget);
    expect(find.byTooltip(_waiting), findsNWidgets(2));
  });

  for (final role in ['admin', 'member', 'viewer']) {
    testWidgets('a $role is not offered to delete the workspace', (
      tester,
    ) async {
      final app = TestApp.signedIn();
      app.http.on(
        'GET',
        '/workspaces',
        FakeReply(200, [workspaceJson(role: role)]),
      );
      await app.launch(tester);

      expect(find.text('Acme'), findsOneWidget);
      expect(find.byTooltip('Delete workspace'), findsNothing);
    });
  }
}
