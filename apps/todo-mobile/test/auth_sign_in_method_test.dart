import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/core/localization/user_message.dart';
import 'package:todo_mobile/core/router/app_router.dart';
import 'package:todo_mobile/core/router/app_routes.dart';

import 'support/auth.dart';
import 'support/fake_api.dart';
import 'support/fake_sign_in.dart';

void main() {
  late MemoryTokenStore store;
  late FakeSignInMethod method;
  late AuthController auth;
  late FakeHttpAdapter http;

  setUp(() {
    store = MemoryTokenStore();
    method = FakeSignInMethod()..store = store;
    http = FakeHttpAdapter();
    final clients = ApiClients(
      config: const ApiConfig(
        iamBaseUrl: 'http://iam.test/api',
        todoBaseUrl: 'http://todo.test/api',
      ),
      httpClientAdapter: http,
      store: store,
    );
    auth = createAuth(iam: clients.iam, store: store, method: method);
  });

  group('a sign-up or sign-in that waits for the address', () {
    test('shows the verification page with no session', () async {
      method.result = const VerificationPendingResult(email: 'ada@example.com');

      await auth.signUp(email: 'ada@example.com', name: 'Ada', password: 'x');

      expect(auth.status, AuthStatus.awaitingVerification);
      expect(auth.pendingEmail, 'ada@example.com');
      expect(auth.user, isNull);
      expect(await store.read(), isNull);
      expect(auth.error, isNull);
    });

    test('a check that is still unconfirmed says so and stays there', () async {
      method.result = const VerificationPendingResult(email: 'ada@example.com');
      await auth.signIn(email: 'ada@example.com', password: 'x');

      method.continuation = const VerificationPendingResult(
        email: 'ada@example.com',
      );
      await auth.checkVerification();

      expect(auth.status, AuthStatus.awaitingVerification);
      expect(auth.error, AuthController.notConfirmedMessage);
      expect(method.calls, contains('continueSignIn'));
    });

    test('a check after the address is confirmed signs in', () async {
      method.result = const VerificationPendingResult(email: 'ada@example.com');
      await auth.signIn(email: 'ada@example.com', password: 'x');

      method.continuation = FakeSignInMethod.session;
      await auth.checkVerification();

      expect(auth.status, AuthStatus.signedIn);
      expect(auth.user?.email, 'ada@example.com');
      expect(await store.read(), 'session-token');
    });

    test('resending the link keeps the address and shows a notice', () async {
      method.result = const VerificationPendingResult(email: 'ada@example.com');
      await auth.signIn(email: 'ada@example.com', password: 'x');

      await auth.resendVerification();

      expect(auth.status, AuthStatus.awaitingVerification);
      expect(auth.pendingEmail, 'ada@example.com');
      expect(auth.notice, AuthController.verificationSentMessage);
      expect(method.calls, contains('sendVerificationEmail'));
    });
  });

  group('the Google and Apple buttons', () {
    test('a cancelled sheet leaves no error', () async {
      method.result = null;

      await auth.signInWithGoogle();

      expect(auth.status, AuthStatus.signedOut);
      expect(auth.error, isNull);
      expect(auth.busy, isFalse);
    });

    test('a sign-in with Apple signs in and keeps the session token', () async {
      method.result = FakeSignInMethod.session;

      await auth.signInWithApple();

      expect(auth.status, AuthStatus.signedIn);
      expect(method.calls, ['signInWithApple']);
    });
  });

  test('a refusal shows the method message and keeps no token', () async {
    method.failure = const AuthFailure(
      UserMessage.key('auth.errors.otherMethod'),
    );

    await auth.signIn(email: 'ada@example.com', password: 'x');

    expect(auth.status, AuthStatus.signedOut);
    expect(auth.error, const UserMessage.key('auth.errors.otherMethod'));
    expect(await store.read(), isNull);
  });

  group('restoring a session', () {
    test('finishes a sign-in without a password after a restart', () async {
      method.continuation = FakeSignInMethod.session;

      await auth.restore();

      expect(auth.status, AuthStatus.signedIn);
      expect(method.calls, ['continueSignIn']);
    });

    test('opens the verification page for an unconfirmed person', () async {
      method.continuation = const VerificationPendingResult(
        email: 'ada@example.com',
      );

      await auth.restore();

      expect(auth.status, AuthStatus.awaitingVerification);
      expect(auth.pendingEmail, 'ada@example.com');
    });

    test('signs out when the method has nothing to finish', () async {
      await auth.restore();

      expect(auth.status, AuthStatus.signedOut);
      expect(auth.canRetryRestore, isFalse);
    });

    test('a refusal from the method is shown and offers no retry', () async {
      method.failure = const AuthFailure(
        UserMessage.key('auth.errors.refused'),
      );

      await auth.restore();

      expect(auth.status, AuthStatus.signedOut);
      expect(auth.error, const UserMessage.key('auth.errors.refused'));
      expect(auth.canRetryRestore, isFalse);
    });
  });

  test('sign-out and an expired session both sign the method out', () async {
    method.result = FakeSignInMethod.session;
    await auth.signIn(email: 'ada@example.com', password: 'x');

    http.on('GET', '/auth/get-session', const FakeReply(200, null));
    await auth.checkSession();
    expect(method.calls, contains('signOut'));
    expect(auth.status, AuthStatus.signedOut);

    method.result = FakeSignInMethod.session;
    await auth.signIn(email: 'ada@example.com', password: 'x');
    await auth.signOut();
    expect(method.calls.where((call) => call == 'signOut'), hasLength(2));
  });

  test('a password reset shows the same notice whatever the address', () async {
    await auth.sendPasswordReset(email: 'nobody@example.com');

    expect(auth.notice, AuthController.resetSentMessage);
    expect(method.calls, contains('sendPasswordReset:nobody@example.com'));
  });

  group('the route guard for the verification page', () {
    test('sends an unconfirmed person there from the login page', () {
      expect(
        authRedirect(AuthStatus.awaitingVerification, AppRoutes.login),
        AppRoutes.verifyEmail,
      );
    });

    test('keeps them on it', () {
      expect(
        authRedirect(AuthStatus.awaitingVerification, AppRoutes.verifyEmail),
        isNull,
      );
    });

    test('sends a signed-in person off it to home', () {
      expect(
        authRedirect(AuthStatus.signedIn, AppRoutes.verifyEmail),
        AppRoutes.home,
      );
    });
  });
}
