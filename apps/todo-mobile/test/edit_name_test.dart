import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/settings/edit_name_dialog.dart';
import 'package:todo_mobile/features/settings/profile_header.dart';

import 'support/fake_api.dart';
import 'support/test_app.dart';

const _path = '/auth/update-user';
const _saved = FakeReply(200, {'status': true});

final _field = find.descendant(
  of: find.byType(EditNameDialog),
  matching: find.byType(TextFormField),
);

Future<TestApp> _open(WidgetTester tester, {FakeReply reply = _saved}) async {
  final app = TestApp.signedIn();
  app.http.on('POST', _path, reply);
  await app.launch(tester);
  app.router.go(AppRoutes.settings);
  await settle(tester);
  await tester.tap(find.text('Change name'));
  await settle(tester);
  return app;
}

Future<void> _save(WidgetTester tester, String name) async {
  await tester.enterText(_field, name);
  await tester.tap(find.widgetWithText(FilledButton, 'Save'));
  await settle(tester);
}

Iterable<Object?> _sent(TestApp app) => app.http.requests
    .where((request) => request.path == _path)
    .map((request) => request.data);

Finder _inProfile(String text) =>
    find.descendant(of: find.byType(ProfileHeader), matching: find.text(text));

void main() {
  testWidgets('a new name is sent to IAM, shown and saved on the device', (
    tester,
  ) async {
    final app = await _open(tester);
    final before = app.store.user!;

    await _save(tester, '  Grace Hopper ');

    // The name only: an `image` of null would erase the account's picture.
    expect(_sent(app), ['{"name":"Grace Hopper"}']);
    expect(find.byType(EditNameDialog), findsNothing);
    expect(_inProfile('Grace Hopper'), findsOneWidget);
    expect(app.store.user!.name, 'Grace Hopper');
    expect(app.store.user!.id, before.id);
  });

  testWidgets('an empty name is not sent', (tester) async {
    final app = await _open(tester);

    await _save(tester, '   ');

    expect(find.text('Enter your name.'), findsOneWidget);
    expect(_sent(app), isEmpty);
  });

  testWidgets('without a network the dialog stays and the name does too', (
    tester,
  ) async {
    final app = await _open(tester, reply: const FakeReply.offline());
    final before = app.store.user!.name;

    await _save(tester, 'Grace');

    expect(find.byType(EditNameDialog), findsOneWidget);
    expect(
      find.text("Can't reach the server. Check your connection and try again."),
      findsOneWidget,
    );
    expect(app.store.user!.name, before);
  });

  testWidgets('a guest is not offered a name to change', (tester) async {
    final app = TestApp();
    await app.launch(tester);
    await tester.tap(find.text('Continue without an account'));
    await settle(tester);
    app.router.go(AppRoutes.settings);
    await settle(tester);

    expect(find.byType(ProfileHeader), findsOneWidget);
    expect(find.text('Change name'), findsNothing);
  });
}
