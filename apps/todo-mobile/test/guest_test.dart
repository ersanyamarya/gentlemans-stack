import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_router.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/core/sync/local_store.dart';
import 'package:todo_mobile/core/sync/sync_state.dart';

import 'support/fake_api.dart';
import 'support/test_app.dart';

const _continue = 'Continue without an account';
const _question =
    'Your account already has workspaces. Add what you made without signing '
    'in, or delete it?';
const _newId = '6b0fb267a28ae3a41944ed99';
const _otherUser = '6b0fb267a28ae3a41944ed55';

List<String> _requests(TestApp app) => [
  for (final request in app.http.requests)
    '${request.method} ${request.path.split('?').first}',
];

List<String> _writes(TestApp app) => [
  for (final request in _requests(app))
    if (!request.startsWith('GET')) request,
];

Future<void> _tap(WidgetTester tester, Finder finder) async {
  await tester.tap(finder);
  await settle(tester);
}

Future<void> _enter(WidgetTester tester, String text) async {
  await tester.enterText(find.byType(TextField), text);
  await tester.pump();
  await _tap(tester, find.widgetWithText(FilledButton, 'Create'));
}

Future<void> _createWorkspace(WidgetTester tester, String name) async {
  await _tap(tester, find.text('New workspace'));
  await _enter(tester, name);
}

Future<void> _signIn(WidgetTester tester) async {
  await tester.enterText(
    find.widgetWithText(TextFormField, 'Email'),
    'person@example.com',
  );
  await tester.enterText(
    find.widgetWithText(TextFormField, 'Password'),
    'a-password',
  );
  await _tap(tester, find.widgetWithText(FilledButton, 'Sign in'));
}

Future<void> _openSettings(WidgetTester tester) =>
    _tap(tester, find.byIcon(Icons.settings_outlined));

/// A guest with the workspace "Home".
Future<TestApp> _asGuest(WidgetTester tester) async {
  final app = TestApp();
  await app.launch(tester);
  await _tap(tester, find.text(_continue));
  await _createWorkspace(tester, 'Home');
  return app;
}

/// The guest signs in to an account that has the workspace "Acme".
Future<void> _guestSignsIn(WidgetTester tester, TestApp app) async {
  app.http
    ..on('GET', '/workspaces', FakeReply(200, [workspaceJson()]))
    ..on('GET', '/invitations/mine', const FakeReply(200, <Object?>[]))
    ..on(
      'POST',
      '/workspaces',
      FakeReply(201, workspaceJson(id: _newId, name: 'Home')),
    );
  await _openSettings(tester);
  await _tap(tester, find.text('Sign in'));
  await _signIn(tester);
}

Future<void> _storeWorkspace(LocalStore store, String owner) async {
  await store.setOwner(owner);
  await store.update(
    'workspaces',
    'local-1',
    (_) => const SyncRow(
      id: 'local-1',
      waiting: Change(
        change: 1,
        fields: {'name': 'Kept'},
        key: 'key-kept-0000000000000',
        kind: ChangeKind.create,
      ),
    ),
  );
}

void main() {
  test('a guest has every page except the members of a workspace', () {
    String? go(String location, {Uri? uri}) =>
        authRedirect(AuthStatus.signedOut, location, guest: true, uri: uri);

    expect(go(AppRoutes.home), isNull);
    expect(go(AppRoutes.settings), isNull);
    expect(go(AppRoutes.login), isNull);
    expect(go('/workspaces/1/todos'), isNull);
    expect(go('/workspaces/1/members'), AppRoutes.login);
    expect(go(AppRoutes.splash), AppRoutes.home);
    expect(
      authRedirect(AuthStatus.signedOut, AppRoutes.settings),
      AppRoutes.login,
    );
  });

  group('with the setting off', () {
    testWidgets('the login page has no entry without an account', (
      tester,
    ) async {
      final app = TestApp(allowGuests: false);
      await app.launch(tester);

      expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
      expect(find.text(_continue), findsNothing);
    });

    testWidgets('old guest data does not skip the login page, and still gets '
        'its question', (tester) async {
      final app = TestApp(allowGuests: false)
        ..seed = (store) => _storeWorkspace(store, LocalStore.guestOwner);
      app.http.on('GET', '/workspaces', FakeReply(200, [workspaceJson()]));
      await app.launch(tester);
      expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);

      await _signIn(tester);

      expect(find.text(_question), findsOneWidget);
      expect(_writes(app).where((r) => r.contains('workspaces')), isEmpty);
    });
  });

  group('with the setting on', () {
    testWidgets('a guest makes workspaces and todos, and none are sent', (
      tester,
    ) async {
      final app = await _asGuest(tester);
      expect(find.byTooltip('Waiting for the server'), findsNothing);
      await _tap(tester, find.text('Home'));
      await _tap(tester, find.text('New todo'));
      await _enter(tester, 'Water the plants');

      expect(find.text('Water the plants'), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsNothing);
      expect(find.byTooltip('Waiting for the server'), findsNothing);
      expect(app.sync.unsent, 2);
      expect(_requests(app), isEmpty);
    });

    testWidgets('a guest who has nothing yet sees an empty list', (
      tester,
    ) async {
      final app = TestApp();
      await app.launch(tester);
      await _tap(tester, find.text(_continue));

      expect(find.textContaining('not in a workspace'), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsNothing);
    });

    testWidgets('a guest is asked to sign in for members', (tester) async {
      final app = await _asGuest(tester);

      await _tap(tester, find.byTooltip('Members'));
      expect(
        find.text('Sign in to invite people and manage members.'),
        findsOneWidget,
      );
      await _tap(tester, find.widgetWithText(FilledButton, 'Sign in'));

      expect(find.text(_continue), findsOneWidget);
      expect(_requests(app), isEmpty);
    });

    testWidgets('the settings offer a guest to sign in, not to sign out', (
      tester,
    ) async {
      await _asGuest(tester);
      await _openSettings(tester);

      expect(find.text('Sign out'), findsNothing);
      await _tap(tester, find.text('Sign in'));
      await _tap(tester, find.text(_continue));
      expect(find.text('Home'), findsOneWidget);
    });

    testWidgets('a guest comes back as one after a restart', (tester) async {
      final app = TestApp()
        ..seed = (store) => _storeWorkspace(store, LocalStore.guestOwner);
      await app.launch(tester);

      expect(find.text('Kept'), findsOneWidget);
    });

    testWidgets('only the web build warns that a reload loses the data', (
      tester,
    ) async {
      final warning = find.textContaining('when you reload the page');
      await TestApp().launch(tester);
      expect(warning, findsNothing);

      await TestApp(isWeb: true).launch(tester);
      expect(warning, findsOneWidget);
    });

    testWidgets("adding to the account sends the guest's workspace", (
      tester,
    ) async {
      final app = await _asGuest(tester);
      await _guestSignsIn(tester, app);
      expect(find.text(_question), findsOneWidget);
      expect(find.text('Home'), findsNothing);
      expect(_writes(app), isNot(contains('POST /workspaces')));

      await _tap(tester, find.text('Add to the account'));

      expect(_writes(app), contains('POST /workspaces'));
      expect(find.text(_question), findsNothing);

      // No longer a guest: signing out leads to the login page.
      app.http.on('POST', '/auth/sign-out', const FakeReply(200, {}));
      await _openSettings(tester);
      await _tap(tester, find.text('Sign out'));
      expect(find.text(_continue), findsOneWidget);
    });

    testWidgets("deleting at the question sends none of the guest's data", (
      tester,
    ) async {
      final app = await _asGuest(tester);
      await _guestSignsIn(tester, app);

      await _tap(tester, find.text('Delete from this device'));

      expect(_writes(app), isNot(contains('POST /workspaces')));
      expect(find.text('Acme'), findsOneWidget);
      expect(find.text('Home'), findsNothing);
      expect(app.sync.unsent, 0);
    });

    testWidgets('signing out at the question gives the guest the data back', (
      tester,
    ) async {
      final app = await _asGuest(tester);
      await _guestSignsIn(tester, app);
      app.http.on('POST', '/auth/sign-out', const FakeReply(200, {}));

      await _tap(tester, find.widgetWithText(TextButton, 'Sign out'));

      expect(app.store.token, isNull);
      expect(find.text('Home'), findsOneWidget);
    });

    testWidgets("a guest is asked before another account's changes go", (
      tester,
    ) async {
      final app = TestApp()
        ..seed = (store) => _storeWorkspace(store, _otherUser);
      await app.launch(tester);
      await _tap(tester, find.text(_continue));

      expect(
        find.text('This device holds 1 unsent change of another account.'),
        findsOneWidget,
      );
      expect(find.text('Kept'), findsNothing);
      await _tap(tester, find.text('Delete from this device'));

      expect(find.textContaining('not in a workspace'), findsOneWidget);
      expect(app.sync.unsent, 0);
    });
  });

  group('signing out with unsent changes', () {
    Future<TestApp> unsent(WidgetTester tester) async {
      final app = TestApp.signedIn();
      app.http
        ..on('POST', '/workspaces', const FakeReply.offline())
        ..on('POST', '/auth/sign-out', const FakeReply(200, {}));
      await app.launch(tester);
      await _createWorkspace(tester, 'Home');
      await _openSettings(tester);
      await _tap(tester, find.text('Sign out'));
      expect(
        find.textContaining('1 change has not reached the server'),
        findsOneWidget,
      );
      return app;
    }

    testWidgets('can be cancelled', (tester) async {
      final app = await unsent(tester);

      await _tap(tester, find.text('Cancel'));

      expect(app.store.token, isNotNull);
      expect(app.sync.unsent, 1);
    });

    testWidgets('can lose them', (tester) async {
      final app = await unsent(tester);

      await _tap(tester, find.text('Sign out and lose them'));

      expect(app.store.token, isNull);
      expect(app.sync.unsent, 0);
      // Signed out, not a guest: the store is empty.
      expect(find.text(_continue), findsOneWidget);
    });

    testWidgets('can send them first', (tester) async {
      final app = await unsent(tester);
      app.http.on(
        'POST',
        '/workspaces',
        FakeReply(201, workspaceJson(id: _newId, name: 'Home')),
      );

      await _tap(tester, find.text('Send now'));

      expect(_writes(app), contains('POST /auth/sign-out'));
      expect(app.store.token, isNull);
      expect(
        _writes(app).lastIndexOf('POST /workspaces'),
        lessThan(_writes(app).indexOf('POST /auth/sign-out')),
      );
    });
  });
}
