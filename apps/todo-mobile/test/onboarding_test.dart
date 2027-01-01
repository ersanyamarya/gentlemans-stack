import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_router.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/onboarding/onboarding_screen.dart';

import 'support/test_app.dart';

/// An app that has not shown its onboarding pages yet.
TestApp firstStart(TestApp app) => app..onboarding.value = false;

void main() {
  testWidgets('a first start shows the pages once, then the login page', (
    tester,
  ) async {
    final app = firstStart(TestApp());
    await app.launch(tester);
    expect(find.text('Lists for everything'), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Next'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Next'));
    await tester.pumpAndSettle();
    expect(find.text('Works offline'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Get started'));
    await settle(tester);

    expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);
    expect(app.onboarding.value, isTrue);
  });

  testWidgets('skip leaves the pages and a guest can go on', (tester) async {
    await firstStart(TestApp()).launch(tester);

    await tester.tap(find.text('Skip'));
    await settle(tester);
    await tester.tap(find.text('Continue without an account'));
    await settle(tester);

    expect(find.byType(OnboardingScreen), findsNothing);
    expect(find.widgetWithText(AppBar, 'Sign in'), findsNothing);
  });

  testWidgets('a signed-in person lands on home after skipping', (
    tester,
  ) async {
    await firstStart(TestApp.signedIn()).launch(tester);
    await tester.tap(find.text('Skip'));
    await settle(tester);
    expect(find.text('Acme'), findsOneWidget);
  });

  testWidgets('a link to a page is not held up', (tester) async {
    final app = firstStart(TestApp.signedIn());
    tester.platformDispatcher.defaultRouteNameTestValue = AppRoutes.settings;
    addTearDown(tester.platformDispatcher.clearDefaultRouteNameTestValue);
    await app.launch(tester);
    expect(find.widgetWithText(AppBar, 'Settings'), findsOneWidget);

    app.router.go(AppRoutes.home);
    await settle(tester);
    expect(find.byType(OnboardingScreen), findsNothing);
    expect(app.onboarding.value, isFalse);
  });

  testWidgets('an unknown link, such as an invitation, leads home', (
    tester,
  ) async {
    final app = firstStart(TestApp.signedIn());
    tester.platformDispatcher.defaultRouteNameTestValue = '/invitations/abc';
    addTearDown(tester.platformDispatcher.clearDefaultRouteNameTestValue);
    await app.launch(tester);
    expect(find.byType(OnboardingScreen), findsNothing);
    expect(find.text('Acme'), findsOneWidget);
  });

  testWidgets('the pages are in German too', (tester) async {
    await firstStart(TestApp()).launch(tester);
    final context = tester.element(find.byType(OnboardingScreen));
    unawaited(context.setLocale(const Locale('de')));
    await settle(tester);
    expect(find.text('Listen für alles'), findsOneWidget);
    expect(find.text('Überspringen'), findsOneWidget);
  });

  test('onboarding stands in front of home and login only', () {
    String? go(AuthStatus status, String location, {bool guest = false}) =>
        authRedirect(status, location, guest: guest, onboarding: true);

    expect(go(AuthStatus.unknown, AppRoutes.home), AppRoutes.splash);
    expect(go(AuthStatus.signedOut, AppRoutes.home), AppRoutes.onboarding);
    expect(go(AuthStatus.signedOut, AppRoutes.onboarding), isNull);
    expect(go(AuthStatus.signedOut, AppRoutes.signUp), isNull);
    expect(
      go(AuthStatus.signedOut, AppRoutes.home, guest: true),
      AppRoutes.onboarding,
    );
    expect(go(AuthStatus.signedIn, AppRoutes.settings), isNull);
    expect(
      go(AuthStatus.awaitingVerification, AppRoutes.home),
      AppRoutes.verifyEmail,
    );
    expect(
      authRedirect(
        AuthStatus.signedOut,
        AppRoutes.home,
        deleted: true,
        onboarding: true,
      ),
      AppRoutes.accountDeleted,
    );
    expect(
      authRedirect(AuthStatus.signedIn, AppRoutes.onboarding),
      AppRoutes.home,
    );
  });
}
