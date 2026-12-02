import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_router.dart';
import 'package:todo_mobile/core/router/app_routes.dart';

import 'support/fake_api.dart';
import 'support/test_app.dart';

Future<void> _signIn(WidgetTester tester) async {
  await tester.enterText(
    find.widgetWithText(TextFormField, 'Email'),
    'person@example.com',
  );
  await tester.enterText(
    find.widgetWithText(TextFormField, 'Password'),
    'a-password',
  );
  await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
  await settle(tester);
}

void main() {
  testWidgets('a signed-out launch shows the login page', (tester) async {
    await TestApp().launch(tester);

    expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
  });

  testWidgets('a signed-in launch opens the workspaces', (tester) async {
    await TestApp.signedIn().launch(tester);

    expect(find.text('Acme'), findsOneWidget);
  });

  testWidgets('signing in lands on home, signing out returns to login', (
    tester,
  ) async {
    final app = TestApp();
    app.http
      ..on('POST', '/auth/sign-in/email', signedInReply())
      ..on('GET', '/workspaces', const FakeReply(200, <Object?>[]))
      ..on('POST', '/auth/sign-out', const FakeReply(200, {'success': true}));
    await app.launch(tester);

    await _signIn(tester);
    expect(find.text('Workspaces'), findsOneWidget);

    await tester.tap(find.byTooltip('Sign out'));
    await settle(tester);
    expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
    expect(app.store.token, isNull);
  });

  testWidgets('a two-factor account sees the not-supported message', (
    tester,
  ) async {
    final app = TestApp();
    app.http.on('POST', '/auth/sign-in/email', twoFactorReply());
    await app.launch(tester);

    await _signIn(tester);

    expect(find.text(AuthController.twoFactorMessage), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
  });

  testWidgets('empty fields are refused before any request', (tester) async {
    final app = TestApp();
    await app.launch(tester);

    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();

    expect(find.text('Enter your email.'), findsOneWidget);
    expect(find.text('Enter your password.'), findsOneWidget);
    expect(app.http.requests, isEmpty);
  });

  testWidgets('the sign-up page creates an account and opens home', (
    tester,
  ) async {
    final app = TestApp();
    app.http
      ..on('POST', '/auth/sign-up/email', signedUpReply())
      ..on('GET', '/workspaces', const FakeReply(200, <Object?>[]));
    await app.launch(tester);

    await tester.tap(find.text('No account? Create one'));
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextFormField, 'Name'), 'P');
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Email'),
      'person@example.com',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Password'),
      'short',
    );
    await tester.tap(find.widgetWithText(FilledButton, 'Create account'));
    await tester.pumpAndSettle();
    expect(find.text('Use at least 8 characters.'), findsOneWidget);

    await tester.enterText(
      find.widgetWithText(TextFormField, 'Password'),
      'a-long-password',
    );
    await tester.tap(find.widgetWithText(FilledButton, 'Create account'));
    await settle(tester);
    expect(find.text('Workspaces'), findsOneWidget);
  });

  testWidgets('an error does not follow the person to the other page', (
    tester,
  ) async {
    final app = TestApp();
    app.http.on('POST', '/auth/sign-in/email', const FakeReply(401, {}));
    await app.launch(tester);
    await _signIn(tester);
    expect(find.text(AuthController.wrongCredentialsMessage), findsOneWidget);

    await tester.tap(find.text('No account? Create one'));
    await tester.pumpAndSettle();

    expect(find.text(AuthController.wrongCredentialsMessage), findsNothing);
  });

  test('the guard sends each session state to the right place', () {
    expect(authRedirect(AuthStatus.unknown, AppRoutes.home), AppRoutes.splash);
    expect(authRedirect(AuthStatus.unknown, AppRoutes.splash), isNull);
    expect(authRedirect(AuthStatus.signedOut, AppRoutes.home), AppRoutes.login);
    expect(authRedirect(AuthStatus.signedOut, AppRoutes.signUp), isNull);
    expect(authRedirect(AuthStatus.signedIn, AppRoutes.login), AppRoutes.home);
    expect(authRedirect(AuthStatus.signedIn, AppRoutes.splash), AppRoutes.home);
    expect(authRedirect(AuthStatus.signedIn, AppRoutes.designTokens), isNull);
  });
}
