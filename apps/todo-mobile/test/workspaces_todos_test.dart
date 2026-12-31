import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/features/todos/todos_provider.dart';
import 'package:todo_mobile/features/workspaces/workspaces_provider.dart';

import 'support/fake_api.dart';
import 'support/test_app.dart';

void main() {
  testWidgets('the workspace list shows a spinner while it loads', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    await tester.runAsync(app.auth.restore);

    await tester.pumpWidget(app.widget());
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    await settle(tester);
  });

  testWidgets("lists the workspaces with the caller's role", (tester) async {
    await TestApp.signedIn().launch(tester);

    expect(find.text('Acme'), findsOneWidget);
    expect(find.text('owner'), findsOneWidget);
  });

  testWidgets('a person with no workspace is told to create one on the web', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http.on('GET', '/workspaces', const FakeReply(200, <Object?>[]));

    await app.launch(tester);

    expect(find.textContaining('Create one on the web'), findsOneWidget);
  });

  testWidgets('a failed load offers a retry that recovers', (tester) async {
    final app = TestApp.signedIn();
    app.http.on('GET', '/workspaces', const FakeReply(500, {}));
    await app.launch(tester);
    expect(find.text("Couldn't load this list."), findsOneWidget);
    // Riverpod retries on its own unless told not to.
    await tester.pump(const Duration(seconds: 10));
    await settle(tester);
    expect(
      app.http.requests.where((r) => r.path.endsWith('/workspaces')),
      hasLength(1),
    );

    app.http.on('GET', '/workspaces', FakeReply(200, [workspaceJson()]));
    await tester.tap(find.widgetWithText(FilledButton, 'Try again'));
    await settle(tester);

    expect(find.text('Acme'), findsOneWidget);
  });

  testWidgets('tapping a workspace lists its todos, done ones marked', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http.on(
      'GET',
      '/',
      FakeReply(
        200,
        todoPageJson([
          todoJson(title: 'Write the plan', done: true),
          todoJson(title: 'Ship it'),
        ]),
      ),
    );
    await app.launch(tester);

    await tester.tap(find.text('Acme'));
    await settle(tester);

    expect(find.text('Write the plan'), findsOneWidget);
    expect(find.text('Ship it'), findsOneWidget);
    expect(find.byIcon(Icons.check_circle), findsOneWidget);
    expect(find.byIcon(Icons.radio_button_unchecked), findsOneWidget);
    final request = app.http.requests.last;
    expect(request.uri.queryParameters['workspaceId'], fixtureWorkspaceId);
    expect(find.text('Load more'), findsNothing);
  });

  testWidgets('"Load more" adds the next page, and a failure keeps the list', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http.on(
      'GET',
      '/',
      FakeReply(
        200,
        todoPageJson([todoJson(title: 'Newest')], nextCursor: 'cursor-1'),
      ),
    );
    await app.launch(tester);
    await tester.tap(find.text('Acme'));
    await settle(tester);

    app.http.on('GET', '/', const FakeReply.offline());
    await tester.tap(find.text('Load more'));
    await settle(tester);
    expect(find.textContaining("Can't reach the server"), findsOneWidget);
    expect(find.text('Newest'), findsOneWidget);

    app.http.on(
      'GET',
      '/',
      FakeReply(200, todoPageJson([todoJson(title: 'Oldest')])),
    );
    ScaffoldMessenger.of(tester.element(find.text('Newest')))
        .removeCurrentSnackBar();
    await settle(tester);
    await tester.tap(find.text('Load more'));
    await settle(tester);

    expect(app.http.requests.last.uri.queryParameters['cursor'], 'cursor-1');
    expect(find.text('Newest'), findsOneWidget);
    expect(find.text('Oldest'), findsOneWidget);
    expect(find.text('Load more'), findsNothing);
  });

  testWidgets('an empty workspace says it has no todos', (tester) async {
    final app = TestApp.signedIn();
    await app.launch(tester);

    await tester.tap(find.text('Acme'));
    await settle(tester);

    expect(find.text('No todos in this workspace yet.'), findsOneWidget);
  });

  testWidgets('a todo list error retries', (tester) async {
    final app = TestApp.signedIn();
    app.http.on('GET', '/', const FakeReply.offline());
    await app.launch(tester);
    await tester.tap(find.text('Acme'));
    await settle(tester);
    expect(find.textContaining("Can't reach the server"), findsOneWidget);

    app.http.on(
      'GET',
      '/',
      FakeReply(200, todoPageJson([todoJson(title: 'Ship it')])),
    );
    await tester.tap(find.widgetWithText(FilledButton, 'Try again'));
    await settle(tester);

    expect(find.text('Ship it'), findsOneWidget);
  });

  testWidgets('a 401 from todo-service ends on the login page', (tester) async {
    final app = TestApp.signedIn();
    app.http.on('GET', '/', const FakeReply(401, {'code': 'UNAUTHORIZED'}));
    await app.launch(tester);
    app.http.on('GET', '/auth/get-session', const FakeReply(200, null));

    await tester.tap(find.text('Acme'));
    await settle(tester);

    expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
    expect(app.store.token, isNull);
  });

  testWidgets('a refresh while "Load more" runs keeps the newer list', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http.on(
      'GET',
      '/',
      FakeReply(
        200,
        todoPageJson([todoJson(title: 'Newest')], nextCursor: 'cursor-1'),
      ),
    );
    await app.launch(tester);
    await tester.tap(find.text('Acme'));
    await settle(tester);

    final older = Completer<void>();
    app.http.holds['GET /'] = older.future;
    app.http.on(
      'GET',
      '/',
      FakeReply(200, todoPageJson([todoJson(title: 'Oldest')])),
    );
    await tester.tap(find.text('Load more'));
    await tester.pump();
    app.http.holds.clear();
    app.http.on(
      'GET',
      '/',
      FakeReply(200, todoPageJson([todoJson(title: 'Refreshed')])),
    );
    final reloaded = app.container
        .read(todosProvider(fixtureWorkspaceId).notifier)
        .reload();
    await settle(tester);
    older.complete();
    await settle(tester);
    await reloaded;

    expect(find.text('Refreshed'), findsOneWidget);
    expect(find.text('Oldest'), findsNothing);
    expect(find.text('Newest'), findsNothing);
  });

  testWidgets("another account does not get the last one's workspaces", (
    tester,
  ) async {
    final app = TestApp.signedIn();
    await app.launch(tester);
    final list = app.container.listen(workspacesProvider, (_, _) {});
    expect(list.read().value?.items, hasLength(1));

    app.http
      ..on('GET', '/auth/get-session', sessionReply(userId: 'someone-else'))
      ..on('GET', '/workspaces', const FakeReply(200, <Object?>[]));
    await tester.runAsync(app.auth.restore);
    await settle(tester);

    expect(list.read().value?.items, isEmpty);
    expect(find.text('Acme'), findsNothing);
  });
}
