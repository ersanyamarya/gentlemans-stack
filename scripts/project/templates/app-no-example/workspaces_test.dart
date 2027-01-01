import 'dart:async';
import 'dart:convert';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';
import 'support/test_app.dart';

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

  testWidgets('a workspace made offline shows at once and is sent later', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http.on('POST', '/workspaces', const FakeReply.offline());
    await app.launch(tester);

    await _tap(tester, find.text('New workspace'));
    await _enter(tester, 'Home', 'Create');

    expect(find.text('Home'), findsOneWidget);
    expect(find.byTooltip(_waiting), findsOneWidget);

    final home = workspaceJson(id: _newId, name: 'Home');
    app.http
      ..on('POST', '/workspaces', FakeReply(200, home))
      ..on('GET', '/workspaces', FakeReply(200, [workspaceJson(), home]));
    app.network.add([ConnectivityResult.wifi]);
    await _sync(tester, app);

    expect(find.text('Home'), findsOneWidget);
    expect(find.byTooltip(_waiting), findsNothing);
  });

  testWidgets('a renamed workspace is sent with its version', (tester) async {
    final app = TestApp.signedIn();
    app.http.on(
      'GET',
      '/workspaces',
      FakeReply(200, [
        {...workspaceJson(), 'version': 4},
      ]),
    );
    app.http.on('PATCH', _workspace, const FakeReply.offline());
    await app.launch(tester);

    await _tap(tester, find.byTooltip('Rename workspace'));
    await _enter(tester, 'Renamed', 'Save');

    expect(find.text('Renamed'), findsOneWidget);
    expect(_writes(app), ['PATCH $_workspace']);
    expect(_body(app, 'PATCH', _workspace), {'name': 'Renamed', 'version': 4});
  });

  testWidgets('a refused delete brings the workspace back', (tester) async {
    final app = TestApp.signedIn();
    app.http.on(
      'DELETE',
      _workspace,
      const FakeReply(409, {
        'code': 'RESOURCE_CONFLICT',
        'data': {'cause': 'version_outdated'},
      }),
    );
    await app.launch(tester);

    await _tap(tester, find.byTooltip('Delete workspace'));
    await _tap(tester, find.widgetWithText(FilledButton, 'Delete'));
    await _sync(tester, app);

    expect(_writes(app), contains('DELETE $_workspace'));
    expect(find.text('Acme'), findsOneWidget);
    expect(find.byTooltip('Refused by the server'), findsOneWidget);
  });

  testWidgets('tapping a workspace opens its members', (tester) async {
    final app = TestApp.signedIn();
    await app.launch(tester);

    await _tap(tester, find.text('Acme'));

    expect(
      app.router.routeInformationProvider.value.uri.path,
      '$_workspace/members',
    );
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
