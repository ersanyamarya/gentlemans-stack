import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';

import 'support/auth.dart';
import 'support/fake_sign_in.dart';
import 'support/test_app.dart';

void main() {
  testWidgets(
    'a Firebase build offers Google, Apple and a reset on the sign-in page',
    (tester) async {
      final method = FakeSignInMethod();
      final app = TestApp(method: method);
      method.store = app.store;

      await app.launch(tester);

      expect(find.text('Continue with Google'), findsOneWidget);
      expect(find.text('Continue with Apple'), findsOneWidget);
      expect(find.text('Forgot password?'), findsOneWidget);

      await tester.enterText(
        find.byType(TextFormField).first,
        'ada@example.com',
      );
      await tester.tap(find.text('Forgot password?'));
      await settle(tester);

      expect(method.calls, contains('sendPasswordReset:ada@example.com'));
      expect(
        find.text(
          'If this address has an account, we sent a link to reset its password.',
        ),
        findsOneWidget,
      );
    },
  );

  testWidgets('the sign-up page offers Google and Apple, but no reset', (
    tester,
  ) async {
    final method = FakeSignInMethod();
    final app = TestApp(method: method);
    method.store = app.store;
    await app.launch(tester);

    await tester.tap(find.text('No account? Create one'));
    await settle(tester);

    expect(find.text('Continue with Google'), findsOneWidget);
    expect(find.text('Continue with Apple'), findsOneWidget);
    expect(find.text('Forgot password?'), findsNothing);
  });

  testWidgets(
    'after a restart, an unconfirmed person lands on the verification page',
    (tester) async {
      final method = FakeSignInMethod(
        continuation: const VerificationPendingResult(email: 'ada@example.com'),
      );
      final app = TestApp(method: method);
      method.store = app.store;

      await app.launch(tester);

      expect(find.text('Verify your email'), findsWidgets);
      expect(find.textContaining('ada@example.com'), findsOneWidget);
      expect(find.text('Send the link again'), findsOneWidget);
    },
  );

  testWidgets('"I have verified" on an address still unconfirmed says so', (
    tester,
  ) async {
    final method = FakeSignInMethod(
      continuation: const VerificationPendingResult(email: 'ada@example.com'),
    );
    final app = TestApp(method: method);
    method.store = app.store;
    await app.launch(tester);

    await tester.tap(find.text('I have verified'));
    await settle(tester);

    expect(
      find.text(
        'Your email is not confirmed yet. Open the link in your mail, then try again.',
      ),
      findsOneWidget,
    );
    expect(find.text('Verify your email'), findsWidgets);
  });

  testWidgets('"I have verified" on a confirmed address leaves the page', (
    tester,
  ) async {
    final method = FakeSignInMethod(
      continuation: const VerificationPendingResult(email: 'ada@example.com'),
    );
    final app = TestApp(method: method);
    method.store = app.store;
    await app.launch(tester);

    method.continuation = FakeSignInMethod.session;
    await tester.tap(find.text('I have verified'));
    await settle(tester);

    expect(app.auth.status, AuthStatus.signedIn);
    expect(find.text('I have verified'), findsNothing);
  });
}
