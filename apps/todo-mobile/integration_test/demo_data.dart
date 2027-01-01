// The made-up servers behind demo mode, which only the screenshot run starts. It lives outside lib/, so a build of
// lib/main.dart cannot contain it, whatever it is given with --dart-define. test/demo_mode_test.dart holds that.
import 'package:flutter/foundation.dart';

import '../test/support/fake_api.dart';
import '../test/support/test_app.dart';

/// Refuses to start demo mode in a release build.
void requireDemoBuild({bool release = kReleaseMode}) {
  if (release) {
    throw StateError(
      'Demo mode does not run in a release build. Use a debug or profile build.',
    );
  }
}

const demoWorkspaceId = fixtureWorkspaceId;
const demoWorkspaceName = 'Family';

const _me = (
  id: fixtureUserId,
  name: 'Amara Okafor',
  email: 'amara@example.com',
  role: 'owner',
);
const _others = [
  (
    id: '6b0fb267a28ae3a41944ed0a',
    name: 'Jonas Weber',
    email: 'jonas@example.com',
    role: 'admin',
  ),
  (
    id: '6b0fb267a28ae3a41944ed0b',
    name: 'Priya Raman',
    email: 'priya@example.com',
    role: 'member',
  ),
];

/// A signed-in app on made-up data, with no network. Dates count back from [now].
TestApp demoApp({DateTime? now}) {
  final today = (now ?? DateTime.now()).toUtc();
  String ago(int days) =>
      today.subtract(Duration(days: days)).toIso8601String();
  Map<String, Object?> workspace(
    String id,
    String name,
    String role,
    int days,
  ) => {
    ...workspaceJson(id: id, name: name, role: role),
    'createdAt': ago(days),
    'members': [
      {'role': role, 'userId': _me.id},
      for (final other in _others) {'role': 'member', 'userId': other.id},
    ],
  };

  final session = sessionReply().body! as Map<String, Object?>;
  final app = TestApp.signedIn();
  app.http
    ..on(
      'GET',
      '/auth/get-session',
      FakeReply(200, {
        ...session,
        'user': {
          ...session['user']! as Map<String, Object?>,
          'email': _me.email,
          'emailVerified': true,
          'name': _me.name,
        },
      }),
    )
    ..on(
      'GET',
      '/workspaces',
      FakeReply(200, [
        workspace(demoWorkspaceId, demoWorkspaceName, 'owner', 40),
        workspace('6b0fb267a28ae3a41944ed11', 'Studio Lumen', 'admin', 21),
        workspace('6b0fb267a28ae3a41944ed12', 'Allotment garden', 'member', 9),
      ]),
    )
    ..on(
      'GET',
      '/',
      FakeReply(
        200,
        todoPageJson([
          for (final (index, (title, done)) in const [
            ('Book train tickets to Hamburg', false),
            ('Call the dentist', false),
            ('Water the tomatoes', false),
            ('Plan Saturday’s dinner', false),
            ('Renew the library cards', true),
            ('Pick up the parcel', true),
          ].indexed)
            todoJson(
              id: '6b0fb267a28ae3a41944ed2$index',
              title: title,
              done: done,
              createdAt: ago(index),
            ),
        ]),
      ),
    )
    ..on(
      'GET',
      '/workspaces/$demoWorkspaceId/members',
      FakeReply(200, [
        for (final person in [_me, ..._others])
          {
            'email': person.email,
            'name': person.name,
            'role': person.role,
            'userId': person.id,
          },
      ]),
    )
    ..on(
      'GET',
      '/workspaces/$demoWorkspaceId/invitations',
      FakeReply(200, [
        {
          'createdAt': ago(1),
          'email': 'noor@example.com',
          'expiresAt': ago(-6),
          'id': '6b0fb267a28ae3a41944ed30',
          'invitedBy': _me.id,
          'role': 'viewer',
          'workspaceId': demoWorkspaceId,
        },
      ]),
    )
    ..on(
      'GET',
      '/invitations/mine',
      FakeReply(200, [
        {
          'createdAt': ago(2),
          'email': _me.email,
          'expiresAt': ago(-5),
          'id': '6b0fb267a28ae3a41944ed31',
          'invitedBy': '6b0fb267a28ae3a41944ed0d',
          'role': 'member',
          'workspaceId': '6b0fb267a28ae3a41944ed13',
          'workspaceName': 'Book club',
        },
      ]),
    );
  return app;
}
