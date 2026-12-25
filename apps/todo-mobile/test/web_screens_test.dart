import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_router.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/widgets/centered_content.dart';

import 'support/fake_api.dart';
import 'support/fake_sign_in.dart';
import 'support/test_app.dart';

/// A store whose clear stays open until the test ends it.
class _SlowStore extends MemoryTokenStore {
  final gate = Completer<void>();

  @override
  Future<void> clear() => gate.future;
}

void main() {
  group('the redirect', () {
    final todos = Uri.parse(todosLocation(id: 'w1', name: 'Acme'));

    test('a reload comes back to the same page', () {
      final splash = authRedirect(AuthStatus.unknown, todos.path, uri: todos)!;

      expect(Uri.parse(splash).path, AppRoutes.splash);
      expect(
        authRedirect(
          AuthStatus.signedIn,
          AppRoutes.splash,
          uri: Uri.parse(splash),
        ),
        todos.toString(),
      );
    });

    test('home needs no return address', () {
      expect(
        authRedirect(AuthStatus.unknown, '/', uri: Uri.parse('/')),
        AppRoutes.splash,
      );
    });
  });

  testWidgets('a reload of a todo page restores it, with back to home', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.router.go(todosLocation(id: 'w1', name: 'Release'));
    await tester.runAsync(app.auth.restore);
    await app.launch(tester);

    expect(find.widgetWithText(AppBar, 'Release'), findsOneWidget);
    await tester.pageBack();
    await settle(tester);
    expect(find.widgetWithText(AppBar, 'Workspaces'), findsOneWidget);
  });

  testWidgets('opening a workspace changes the address', (tester) async {
    final app = TestApp.signedIn();
    await app.launch(tester);

    await tester.tap(find.text('Acme'));
    await settle(tester);

    expect(
      app.router.routeInformationProvider.value.uri.path,
      startsWith('/workspaces/'),
    );
  });

  testWidgets('Enter in the password field signs in', (tester) async {
    final app = TestApp();
    app.http
      ..on('POST', '/auth/sign-in/email', signedInReply())
      ..on('GET', '/workspaces', const FakeReply(200, <Object?>[]));
    await app.launch(tester);
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Email'),
      'person@example.com',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Password'),
      'a-password',
    );

    await tester.testTextInput.receiveAction(TextInputAction.done);
    await settle(tester);

    expect(find.text('Workspaces'), findsOneWidget);
  });

  testWidgets('a wide window keeps the form and the list narrow', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1600, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await TestApp().launch(tester);
    expect(
      tester.getSize(find.widgetWithText(TextFormField, 'Email')).width,
      lessThanOrEqualTo(CenteredContent.formWidth),
    );

    await TestApp.signedIn().launch(tester);
    expect(
      tester.getSize(find.byType(ListTile)).width,
      lessThanOrEqualTo(CenteredContent.listWidth),
    );
  });

  test('sign-in starts before storage answers', () async {
    final store = _SlowStore();
    final method = FakeSignInMethod(result: FakeSignInMethod.session);
    final controller = AuthController(
      iam: TestApp().clients.iam,
      method: method,
      store: store,
    );

    final done = controller.signInWithGoogle();

    expect(method.calls, isNotEmpty);
    store.gate.complete();
    await done;
  });
}
