import 'dart:async';
import 'dart:convert';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/features/workspaces/team.dart';

import 'support/fake_api.dart';
import 'support/test_app.dart';

const _members = '/workspaces/$fixtureWorkspaceId/members';
const _invitations = '/workspaces/$fixtureWorkspaceId/invitations';
const _bobId = '6b0fb267a28ae3a41944ed31';
const _oliveId = '6b0fb267a28ae3a41944ed32';
const _inviteId = '6b0fb267a28ae3a41944ed41';
const _token = 'invite-token_SECRET';

Map<String, Object?> _member(String userId, String role, String name) => {
  'email': '${name.toLowerCase()}@example.com',
  'name': name,
  'role': role,
  'userId': userId,
};

Map<String, Object?> _invitation({String email = 'new@example.com'}) => {
  'createdAt': '2026-12-02T06:00:00.000Z',
  'email': email,
  'expiresAt': '2026-12-09T06:00:00.000Z',
  'id': _inviteId,
  'invitedBy': fixtureUserId,
  'role': 'viewer',
  'workspaceId': fixtureWorkspaceId,
};

List<String> _writes(TestApp app) => [
  for (final request in app.http.requests)
    if (request.method != 'GET') '${request.method} ${request.path}',
];

Object? _body(TestApp app) {
  final data = app.http.requests.lastWhere((r) => r.method != 'GET').data;
  return data is String ? jsonDecode(data) : data;
}

Future<void> _tap(WidgetTester tester, Finder finder) async {
  await tester.tap(finder);
  await settle(tester);
}

Finder _menuOf(String name) => find.descendant(
  of: find.widgetWithText(ListTile, name),
  matching: find.byType(PopupMenuButton<String>),
);

/// The members page of a workspace in which the signed-in person has [role],
/// with a member, Bob, and another owner, Olive.
Future<TestApp> _onMembers(
  WidgetTester tester, {
  String role = 'owner',
  String webAppUrl = '',
}) async {
  final app = TestApp.signedIn(webAppUrl: webAppUrl);
  app.http
    ..on('GET', '/workspaces', FakeReply(200, [workspaceJson(role: role)]))
    ..on(
      'GET',
      _members,
      FakeReply(200, [
        _member(fixtureUserId, role, 'Person'),
        _member(_bobId, 'member', 'Bob'),
        _member(_oliveId, 'owner', 'Olive'),
      ]),
    )
    ..on('GET', _invitations, FakeReply(200, [_invitation()]));
  await app.launch(tester);
  await _tap(tester, find.byTooltip('Members'));
  return app;
}

Future<void> _invite(WidgetTester tester, String email) async {
  await _tap(tester, find.widgetWithText(FilledButton, 'Invite'));
  await tester.enterText(find.byType(TextFormField), email);
  await _tap(tester, find.widgetWithText(FilledButton, 'Invite').last);
}

void main() {
  testWidgets('an owner changes and removes others, never themselves', (
    tester,
  ) async {
    final app = await _onMembers(tester);
    app.http
      ..on('PATCH', '$_members/$_bobId', FakeReply(200, workspaceJson()))
      ..on('DELETE', '$_members/$_bobId', FakeReply(200, workspaceJson()));

    expect(find.text('Person (You)'), findsOneWidget);
    expect(find.text('bob@example.com · Member'), findsOneWidget);
    expect(_menuOf('Person (You)'), findsNothing);
    // An owner's role cannot be changed, only the owner removed.
    await _tap(tester, _menuOf('Olive'));
    expect(find.text('Remove member'), findsOneWidget);
    expect(find.byType(CheckedPopupMenuItem<String>), findsNothing);
    // Beside the menu, inside the page: the sidebar is outside its barrier.
    await tester.tapAt(const Offset(400, 590));
    await settle(tester);

    await _tap(tester, _menuOf('Bob'));
    await _tap(
      tester,
      find.widgetWithText(CheckedPopupMenuItem<String>, 'Viewer'),
    );
    expect(_writes(app), ['PATCH $_members/$_bobId']);
    expect(_body(app), {'role': 'viewer'});

    await _tap(tester, _menuOf('Bob'));
    await _tap(tester, find.text('Remove member'));
    expect(_writes(app), hasLength(1), reason: 'asks first');
    await _tap(tester, find.widgetWithText(FilledButton, 'Remove'));
    expect(_writes(app).last, 'DELETE $_members/$_bobId');
  });

  testWidgets('an admin cannot touch an owner', (tester) async {
    await _onMembers(tester, role: 'admin');

    expect(_menuOf('Bob'), findsOneWidget);
    expect(_menuOf('Olive'), findsNothing);
    expect(find.widgetWithText(FilledButton, 'Invite'), findsOneWidget);
  });

  for (final role in ['member', 'viewer']) {
    testWidgets('a $role only reads the list', (tester) async {
      final app = await _onMembers(tester, role: role);

      expect(find.text('Bob'), findsOneWidget);
      expect(find.byType(PopupMenuButton<String>), findsNothing);
      expect(find.widgetWithText(FilledButton, 'Invite'), findsNothing);
      expect(find.text('Pending invitations'), findsNothing);
      expect(
        app.http.requests.map((r) => r.path),
        isNot(contains(_invitations)),
      );
    });
  }

  testWidgets('a refused change says why', (tester) async {
    final app = await _onMembers(tester);
    app.http.on(
      'DELETE',
      '$_members/$_oliveId',
      const FakeReply(409, {
        'code': 'CONFLICT',
        'data': {'cause': 'last_owner'},
      }),
    );

    await _tap(tester, _menuOf('Olive'));
    await _tap(tester, find.text('Remove member'));
    await _tap(tester, find.widgetWithText(FilledButton, 'Remove'));

    expect(find.text('A workspace needs at least one owner.'), findsOneWidget);
    expect(find.text('Olive'), findsOneWidget);
  });

  testWidgets('an invitation goes to the share sheet with the web link', (
    tester,
  ) async {
    final app = await _onMembers(tester, webAppUrl: 'https://todo.test/');
    app.http.on(
      'POST',
      _invitations,
      FakeReply(200, {..._invitation(), 'mailed': false, 'token': _token}),
    );

    await _invite(tester, 'not-an-address');
    expect(find.text('Enter a valid email.'), findsOneWidget);
    expect(_writes(app), isEmpty);
    await tester.enterText(find.byType(TextFormField), ' new@example.com ');
    await _tap(tester, find.widgetWithText(FilledButton, 'Invite').last);

    expect(_body(app), {'email': 'new@example.com', 'role': 'member'});
    expect(app.shared, [
      'You are invited to “Acme” as Member. Sign in with new@example.com to accept.\nhttps://todo.test/dashboard/invite#token=$_token',
    ]);
  });

  testWidgets('without a web address the invitation carries no link', (
    tester,
  ) async {
    final app = await _onMembers(tester);
    app.http.on(
      'POST',
      _invitations,
      FakeReply(200, {..._invitation(), 'mailed': false, 'token': _token}),
    );

    await _invite(tester, 'new@example.com');

    expect(app.shared.single, isNot(contains(_token)));
    expect(app.shared.single, contains('new@example.com'));
  });

  testWidgets('a share sheet that fails says how they can still join', (
    tester,
  ) async {
    final app = await _onMembers(tester);
    app.shareFails = true;
    app.http.on(
      'POST',
      _invitations,
      FakeReply(200, {..._invitation(), 'mailed': false, 'token': _token}),
    );

    await _invite(tester, 'new@example.com');

    expect(find.textContaining('sharing failed'), findsOneWidget);
  });

  testWidgets('a pending invitation is revoked after a yes', (tester) async {
    final app = await _onMembers(tester);
    app.http.on(
      'DELETE',
      '$_invitations/$_inviteId',
      FakeReply(200, _invitation()),
    );

    await _tap(tester, find.byTooltip('Revoke invitation'));
    expect(_writes(app), isEmpty);
    app.http.on('GET', _invitations, const FakeReply(200, <Object?>[]));
    await _tap(tester, find.widgetWithText(FilledButton, 'Revoke'));

    expect(_writes(app), ['DELETE $_invitations/$_inviteId']);
    expect(find.text('No pending invitations.'), findsOneWidget);
  });

  testWidgets('offline, the saved list is shown and nothing can be changed', (
    tester,
  ) async {
    final app = await _onMembers(tester);
    app.network.add([ConnectivityResult.none]);
    await settle(tester);

    expect(find.text('Bob'), findsOneWidget);
    expect(find.text('new@example.com'), findsOneWidget);
    expect(find.textContaining('need a connection'), findsNWidgets(2));
    final menu = tester.widget<PopupMenuButton<String>>(_menuOf('Bob'));
    expect(menu.enabled, isFalse);
    final invite = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Invite'),
    );
    expect(invite.onPressed, isNull);
  });

  testWidgets('signing out deletes the saved members', (tester) async {
    final app = await _onMembers(tester);
    final key = membersKey(fixtureWorkspaceId);
    expect(app.sync.repository.store.saved(key), isNotNull);

    await tester.runAsync(app.sync.signOut);
    await settle(tester);

    expect(app.sync.repository.store.saved(key), isNull);
    expect(
      app.sync.repository.store.saved(invitationsKey(fixtureWorkspaceId)),
      isNull,
    );
  });

  testWidgets('an answer that arrives after sign-out is not saved', (
    tester,
  ) async {
    final app = await _onMembers(tester);
    final answer = Completer<void>();
    app.http.holds['GET $_members'] = answer.future;
    unawaited(app.sync.syncNow());
    await settle(tester);

    await tester.runAsync(app.sync.signOut);
    answer.complete();
    await settle(tester);

    expect(
      app.sync.repository.store.saved(membersKey(fixtureWorkspaceId)),
      isNull,
    );
  });

  testWidgets('a refused list forgets the saved members', (tester) async {
    final app = await _onMembers(tester);
    app.http.on('GET', _members, const FakeReply(403, {'code': 'FORBIDDEN'}));

    await tester.runAsync(app.sync.syncNow);
    await settle(tester);

    expect(find.text('Bob'), findsNothing);
    // A refusal asks for one run, not one after each refused answer.
    final asked = app.http.requests.length;
    await settle(tester);
    expect(app.http.requests, hasLength(asked));
    expect(
      app.sync.repository.store.saved(membersKey(fixtureWorkspaceId)),
      isNull,
    );
  });

  testWidgets('a workspace the server stops listing loses its saved members', (
    tester,
  ) async {
    final app = await _onMembers(tester);
    app.http.on('GET', '/workspaces', const FakeReply(200, <Object?>[]));
    app.http.on('GET', _members, const FakeReply(500, {}));

    await tester.runAsync(app.sync.syncNow);
    await settle(tester);

    expect(
      app.sync.repository.store.saved(membersKey(fixtureWorkspaceId)),
      isNull,
    );
  });

  testWidgets('a waiting invitation is accepted and the workspace appears', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http
      ..on('GET', '/workspaces', const FakeReply(200, <Object?>[]))
      ..on(
        'GET',
        '/invitations/mine',
        FakeReply(200, [
          {
            ..._invitation(email: 'person@example.com'),
            'workspaceName': 'Acme',
          },
        ]),
      );
    await app.launch(tester);
    expect(find.text('Invitation to Acme'), findsOneWidget);
    expect(find.text('You are invited as Viewer.'), findsOneWidget);

    app.http
      ..on(
        'POST',
        '/invitations/$_inviteId/accept',
        FakeReply(200, workspaceJson(role: 'viewer')),
      )
      ..on(
        'GET',
        '/workspaces',
        FakeReply(200, [workspaceJson(role: 'viewer')]),
      )
      ..on('GET', '/invitations/mine', const FakeReply(200, <Object?>[]));
    await _tap(tester, find.widgetWithText(FilledButton, 'Accept'));

    expect(_writes(app), ['POST /invitations/$_inviteId/accept']);
    expect(find.text('Invitation to Acme'), findsNothing);
    expect(find.text('Acme'), findsOneWidget);
    expect(find.text('Viewer'), findsOneWidget);
  });

  testWidgets('an unknown address, such as an invitation link, leads home', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    await app.launch(tester);

    app.router.go('/dashboard/invite');
    await settle(tester);

    expect(app.router.state.uri.path, '/');
    expect(find.text('Acme'), findsOneWidget);
  });
}
