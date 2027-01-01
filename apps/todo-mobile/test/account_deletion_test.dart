import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/router/app_router.dart';
import 'package:todo_mobile/core/router/app_routes.dart';

import 'support/fake_api.dart';
import 'support/fake_sign_in.dart';
import 'support/test_app.dart';

const _restoreToken = 'restore_SECRET';
const _bobId = '6b0fb267a28ae3a41944ed31';
const _members = '/workspaces/$fixtureWorkspaceId/members';
const _deletion = '/account/deletion';
const _appleAccess = '/account/deletion/apple-access';

Map<String, Object?> _preview({String outcome = 'deleted', int days = 30}) => {
  'restoreDays': days,
  'workspaces': [
    {'id': fixtureWorkspaceId, 'name': 'Acme', 'outcome': outcome},
  ],
};

Map<String, Object?> _deleted({String appleAccess = 'not_needed'}) => {
  'appleAccess': appleAccess,
  'deletedAt': '2026-12-31T10:00:00.000Z',
  'purgeAt': '2027-01-30T10:00:00.000Z',
  'restoreToken': _restoreToken,
};

/// IAM's errors: the general `code`, the cause in `data`.
FakeReply _failure(int status, String cause) => FakeReply(status, {
  'code': 'X',
  'data': {'cause': cause},
  'message': cause,
});

Object? _body(TestApp app, String path) {
  final data = app.http.requests
      .lastWhere((r) => r.method == 'POST' && r.path == path)
      .data;
  return data is String ? jsonDecode(data) : data;
}

bool _posted(TestApp app, String path) =>
    app.http.requests.any((r) => r.method == 'POST' && r.path == path);

Future<void> _tap(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.tap(finder);
  await settle(tester);
}

/// A signed-in person with one workspace, whose method is [method].
Future<TestApp> _signedIn(
  WidgetTester tester,
  FakeSignInMethod method, {
  Map<String, Object?>? preview,
}) async {
  final app = TestApp(method: method, token: secretToken);
  method.store = app.store;
  app.http
    ..on('GET', '/auth/get-session', sessionReply())
    ..on('GET', '/workspaces', FakeReply(200, [workspaceJson()]))
    ..on('GET', '/', FakeReply(200, todoPageJson([])))
    ..on('GET', '/invitations/mine', const FakeReply(200, <Object?>[]))
    ..on('GET', _deletion, FakeReply(200, preview ?? _preview()))
    ..on('POST', _deletion, FakeReply(200, _deleted()));
  await app.launch(tester);
  return app;
}

Future<void> _openDeletePage(WidgetTester tester, TestApp app) async {
  app.router.go(AppRoutes.deleteAccount);
  await settle(tester);
}

/// Opens the last question and answers it with the password.
Future<void> _deleteWithPassword(WidgetTester tester) async {
  await _tap(tester, find.widgetWithText(FilledButton, 'Delete account'));
  await tester.enterText(find.byType(TextField), 'a-password');
  await _tap(
    tester,
    find.descendant(
      of: find.byType(AlertDialog),
      matching: find.widgetWithText(FilledButton, 'Delete account'),
    ),
  );
}

/// One change of a workspace that never reached the server.
Future<void> _leaveUnsent(WidgetTester tester, TestApp app) async {
  app.http.on('POST', '/workspaces', const FakeReply.offline());
  await tester.runAsync(
    () => app.sync.repository.create('workspaces', {'name': 'Garden'}),
  );
  await settle(tester);
}

void main() {
  test('the deleted account page comes before sign-in and guest pages', () {
    String? to(AuthStatus status, String at, {bool guest = false}) =>
        authRedirect(status, at, deleted: true, guest: guest);

    expect(to(AuthStatus.signedOut, AppRoutes.login), '/account-deleted');
    expect(
      to(AuthStatus.signedOut, AppRoutes.home, guest: true),
      '/account-deleted',
    );
    expect(to(AuthStatus.signedOut, AppRoutes.accountDeleted), isNull);
    expect(
      authRedirect(AuthStatus.signedOut, AppRoutes.accountDeleted),
      AppRoutes.login,
    );
    expect(
      authRedirect(AuthStatus.signedIn, AppRoutes.accountDeleted),
      AppRoutes.home,
    );
    expect(
      authRedirect(AuthStatus.signedOut, AppRoutes.deleteAccount, guest: true),
      AppRoutes.home,
    );
  });

  testWidgets('the settings lead to the page, which names what is lost', (
    tester,
  ) async {
    final app = await _signedIn(tester, FakeSignInMethod());
    await _leaveUnsent(tester, app);
    app.router.go(AppRoutes.settings);
    await settle(tester);

    await _tap(tester, find.widgetWithText(ListTile, 'Delete account'));

    expect(find.textContaining('restore the account for 30'), findsOneWidget);
    expect(find.text('Deleted with its todos'), findsOneWidget);
    expect(
      find.text('1 change has not reached the server. It is lost.'),
      findsOneWidget,
    );
    expect(_posted(app, _deletion), isFalse);
  });

  testWidgets('deleting signs in again, then wipes the device', (tester) async {
    final method = FakeSignInMethod();
    final app = await _signedIn(tester, method);
    await _leaveUnsent(tester, app);
    expect(app.sync.unsent, 1);
    await _openDeletePage(tester, app);

    await _deleteWithPassword(tester);

    expect(method.calls, containsAllInOrder(['confirm:password', 'signOut']));
    expect(_body(app, _deletion), <String, Object?>{});
    expect(app.sync.repository.store.owner, isNull);
    expect(app.sync.repository.store.rows('workspaces'), isEmpty);
    expect(app.store.token, isNull);
    expect(app.store.user, isNull);
    expect(find.text('Account deleted'), findsOneWidget);
    expect(find.textContaining('Until then you can restore'), findsOneWidget);
  });

  testWidgets('a 401 while deleting does not sign out before the wipe', (
    tester,
  ) async {
    final app = await _signedIn(tester, FakeSignInMethod());
    await _leaveUnsent(tester, app);
    await _openDeletePage(tester, app);
    final answer = Completer<void>();
    app.http.holds['POST $_deletion'] = answer.future;
    await _deleteWithPassword(tester);

    // The server has ended the sessions, and another request finds out.
    app.http.on('GET', '/auth/get-session', const FakeReply(200, null));
    await tester.runAsync(app.auth.checkSession);
    expect(app.container.read(authProvider).status, AuthStatus.signedIn);

    answer.complete();
    await settle(tester);
    expect(app.sync.repository.store.owner, isNull);
    expect(find.text('Account deleted'), findsOneWidget);
  });

  testWidgets('cancelling the sign-in deletes nothing', (tester) async {
    final method = FakeSignInMethod()..fresh = null;
    final app = await _signedIn(tester, method);
    await _openDeletePage(tester, app);

    await _deleteWithPassword(tester);

    expect(_posted(app, _deletion), isFalse);
    expect(app.container.read(authProvider).status, AuthStatus.signedIn);
  });

  for (final (reply, message) in [
    (
      _failure(403, 'fresh_sign_in_required'),
      'Your sign-in is too old. Sign in again to confirm.',
    ),
    (
      const FakeReply.offline(),
      'You are offline. Deleting and restoring need a connection.',
    ),
  ]) {
    testWidgets('a deletion that fails says why and keeps the data: $message', (
      tester,
    ) async {
      final app = await _signedIn(tester, FakeSignInMethod());
      await _leaveUnsent(tester, app);
      await _openDeletePage(tester, app);
      app.http.on('POST', _deletion, reply);

      await _deleteWithPassword(tester);

      expect(find.text(message), findsOneWidget);
      expect(app.sync.unsent, 1);
      expect(app.store.token, secretToken);
    });
  }

  testWidgets('offline, the page says so and offers another try', (
    tester,
  ) async {
    final app = await _signedIn(tester, FakeSignInMethod());
    app.http.on('GET', _deletion, const FakeReply.offline());

    await _openDeletePage(tester, app);

    expect(
      find.text('You are offline. Deleting and restoring need a connection.'),
      findsOneWidget,
    );
    app.http.on('GET', _deletion, FakeReply(200, _preview()));
    await _tap(tester, find.text('Try again'));
    expect(find.text('Acme'), findsOneWidget);
  });

  testWidgets('a sole owner names a new owner on the members page first', (
    tester,
  ) async {
    final app = await _signedIn(
      tester,
      FakeSignInMethod(),
      preview: _preview(outcome: 'new_owner_required'),
    );
    app.http
      ..on(
        'GET',
        _members,
        const FakeReply(200, [
          {
            'email': 'bob@example.com',
            'name': 'Bob',
            'role': 'member',
            'userId': _bobId,
          },
        ]),
      )
      ..on(
        'GET',
        '/workspaces/$fixtureWorkspaceId/invitations',
        const FakeReply(200, <Object?>[]),
      )
      ..on(
        'POST',
        '/workspaces/$fixtureWorkspaceId/transfer-owner',
        FakeReply(200, workspaceJson(role: 'admin')),
      );
    await _openDeletePage(tester, app);
    final delete = find.widgetWithText(FilledButton, 'Delete account');
    expect(tester.widget<FilledButton>(delete).onPressed, isNull);

    await _tap(tester, find.text('Choose owner'));
    await _tap(
      tester,
      find.descendant(
        of: find.widgetWithText(ListTile, 'Bob'),
        matching: find.byType(PopupMenuButton<String>),
      ),
    );
    await _tap(tester, find.text('Make owner'));
    app.http.on('GET', _deletion, FakeReply(200, _preview(outcome: 'left')));
    await _tap(tester, find.widgetWithText(FilledButton, 'Make owner'));

    expect(_body(app, '/workspaces/$fixtureWorkspaceId/transfer-owner'), {
      'userId': _bobId,
    });
    await _tap(tester, find.byType(BackButton));
    expect(find.text('You leave it. The others keep it.'), findsOneWidget);
    expect(tester.widget<FilledButton>(delete).onPressed, isNotNull);
  });

  testWidgets('Apple: sends the new token, and tries again while pending', (
    tester,
  ) async {
    final method = FakeSignInMethod()
      ..proofs = const [Proof.apple]
      ..fresh = const FreshProof(
        appleToken: AppleToken.authorizationCode('apple-code'),
        idToken: 'id-token',
      );
    final app = await _signedIn(tester, method);
    app.http
      ..on('POST', _deletion, FakeReply(200, _deleted(appleAccess: 'pending')))
      ..on(
        'POST',
        _appleAccess,
        const FakeReply(200, {'appleAccess': 'revoked'}),
      );
    await _openDeletePage(tester, app);

    await _tap(tester, find.widgetWithText(FilledButton, 'Delete account'));
    await _tap(
      tester,
      find.widgetWithText(FilledButton, 'Continue with Apple'),
    );

    const token = {'type': 'authorization_code', 'value': 'apple-code'};
    expect(_body(app, _deletion), {'appleToken': token, 'idToken': 'id-token'});
    expect(find.textContaining('not revoked yet'), findsOneWidget);

    await _tap(tester, find.text('Revoke Apple access'));

    expect(_body(app, _appleAccess), {
      'appleToken': token,
      'idToken': 'id-token',
      'restoreToken': _restoreToken,
    });
    expect(find.textContaining('not revoked yet'), findsNothing);
    expect(method.calls.last, 'signOut');
  });

  group('signing in to a deleted account', () {
    /// The sign-in is refused the way IAM refuses a deleted account.
    Future<TestApp> refused(
      WidgetTester tester,
      FakeSignInMethod method,
    ) async {
      final app = TestApp(method: method);
      await app.launch(tester);
      final request = RequestOptions(path: '/auth/sign-in/email');
      method.failure = DioException(
        requestOptions: request,
        response: Response<dynamic>(
          data: {'code': 'ACCOUNT_DELETED', ..._deleted()},
          requestOptions: request,
          statusCode: 403,
        ),
      );
      await tester.runAsync(
        () => app.auth.signIn(email: 'person@example.com', password: 'pw'),
      );
      await settle(tester);
      return app;
    }

    testWidgets('offers to restore it, then to sign in', (tester) async {
      final method = FakeSignInMethod();
      final app = await refused(tester, method);
      app.http.on(
        'POST',
        '/account/restore',
        const FakeReply(200, {
          'missingWorkspaces': ['Garden'],
        }),
      );
      expect(find.text('Account deleted'), findsOneWidget);
      expect(method.calls.last, 'signOut');

      await _tap(tester, find.text('Restore account'));

      expect(_body(app, '/account/restore'), {'restoreToken': _restoreToken});
      expect(find.text('Your account is back. Sign in again.'), findsOneWidget);
      expect(
        find.text('These workspaces were deleted in the meantime: Garden'),
        findsOneWidget,
      );
      await _tap(tester, find.text('Go to sign in'));
      expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);
    });

    for (final (reply, message) in [
      (
        _failure(401, 'expired_token'),
        'This took too long. Sign in again to restore the account.',
      ),
      (
        _failure(409, 'account_not_restorable'),
        'This account can no longer be restored.',
      ),
    ]) {
      testWidgets('a restore that fails says why: $message', (tester) async {
        final app = await refused(tester, FakeSignInMethod());
        app.http.on('POST', '/account/restore', reply);

        await _tap(tester, find.text('Restore account'));

        expect(find.text(message), findsOneWidget);
      });
    }
  });
}
