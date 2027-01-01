import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:logging/logging.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/better_auth.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/config/api_config.dart';

import 'support/auth.dart';
import 'support/fake_api.dart';
import 'support/test_app.dart';

TestApp _app() =>
    TestApp(build: (clients) => BetterAuthSignIn(iam: clients.iam));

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
  group('the pages', () {
    testWidgets(
      'a Better Auth build offers no Google, Apple or password reset',
      (tester) async {
        final app = _app();

        await app.launch(tester);

        expect(find.text('Sign in'), findsWidgets);
        expect(find.text('Continue with Google'), findsNothing);
        expect(find.text('Continue with Apple'), findsNothing);
        expect(find.text('Forgot password?'), findsNothing);
      },
    );

    testWidgets('a new name goes to IAM only', (tester) async {
      final app = _app();
      app.http
        ..on('POST', '/auth/sign-in/email', signedInReply())
        ..on(
          'POST',
          '/auth/update-user',
          const FakeReply(200, {'status': true}),
        )
        ..on('GET', '/workspaces', const FakeReply(200, <Object?>[]));
      await app.launch(tester);
      await _signIn(tester);

      final auth = app.container.read(authProvider.notifier);
      expect(await tester.runAsync(() => auth.rename('Grace')), isNull);

      expect(app.http.requests.last.path, '/auth/update-user');
      expect(app.http.requests.last.data, '{"name":"Grace"}');
      expect(auth.user?.name, 'Grace');
    });

    testWidgets('signing in asks IAM and opens home', (tester) async {
      final app = _app();
      app.http
        ..on('POST', '/auth/sign-in/email', signedInReply())
        ..on('GET', '/workspaces', const FakeReply(200, <Object?>[]));
      await app.launch(tester);

      await _signIn(tester);

      expect(find.widgetWithText(AppBar, 'Workspaces'), findsOneWidget);
      expect(app.store.token, secretToken);
    });

    testWidgets('a two-factor account sees the not-supported message', (
      tester,
    ) async {
      final app = _app();
      app.http.on('POST', '/auth/sign-in/email', twoFactorReply());
      await app.launch(tester);

      await _signIn(tester);

      expect(
        find.text(
          'Two-factor sign-in is not supported on mobile yet. Sign in on the web.',
        ),
        findsOneWidget,
      );
      expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
    });

    testWidgets('a wrong password says so', (tester) async {
      final app = _app();
      app.http.on('POST', '/auth/sign-in/email', const FakeReply(401, {}));
      await app.launch(tester);
      await _signIn(tester);
      expect(find.text('Wrong email or password.'), findsOneWidget);

      await tester.tap(find.text('No account? Create one'));
      await tester.pumpAndSettle();

      expect(find.text('Wrong email or password.'), findsNothing);
    });
  });

  group('the controller', () {
    late FakeHttpAdapter http;
    late MemoryTokenStore store;
    late AuthController auth;

    setUp(() {
      http = FakeHttpAdapter();
      store = MemoryTokenStore();
      final clients = ApiClients(
        config: const ApiConfig(
          iamBaseUrl: 'http://iam.test/api',
          todoBaseUrl: 'http://todo.test/api',
        ),
        httpClientAdapter: http,
        store: store,
      );
      auth = createAuth(
        iam: clients.iam,
        store: store,
        method: BetterAuthSignIn(iam: clients.iam),
      );
    });

    test('signs in and keeps the token', () async {
      http.on('POST', '/auth/sign-in/email', signedInReply());

      await auth.signIn(email: 'person@example.com', password: 'pw');

      expect(auth.status, AuthStatus.signedIn);
      expect(auth.user?.name, 'Person');
      expect(store.token, secretToken);
      expect(auth.busy, isFalse);
    });

    test('signs up and is signed in', () async {
      http.on('POST', '/auth/sign-up/email', signedUpReply());

      await auth.signUp(
        email: 'person@example.com',
        name: 'Person',
        password: 'pw',
      );

      expect(auth.status, AuthStatus.signedIn);
      expect(store.token, secretToken);
    });

    test('a wrong password signs nobody in', () async {
      http.on('POST', '/auth/sign-in/email', const FakeReply(401, {}));

      await auth.signIn(email: 'person@example.com', password: 'wrong');

      expect(auth.status, AuthStatus.signedOut);
      expect(auth.error, AuthController.wrongCredentialsMessage);
      expect(store.token, isNull);
    });

    test("shows IAM's message for a refused sign-up", () async {
      http.on(
        'POST',
        '/auth/sign-up/email',
        const FakeReply(422, {'message': 'User already exists'}),
      );

      await auth.signUp(email: 'p@example.com', name: 'P', password: 'pw');

      expect(auth.error?.text, 'User already exists');
    });

    test('a two-factor account is told mobile does not support it', () async {
      http.on('POST', '/auth/sign-in/email', twoFactorReply());

      await auth.signIn(email: 'person@example.com', password: 'pw');

      expect(auth.status, AuthStatus.signedOut);
      expect(auth.error, AuthController.twoFactorMessage);
      expect(store.token, isNull);
    });

    test('a stale token is dropped before a new sign-in', () async {
      store.token = 'stale-token';
      http.on('POST', '/auth/sign-in/email', const FakeReply(401, {}));

      await auth.signIn(email: 'person@example.com', password: 'wrong');

      expect(
        http.requests.single.headers.containsKey('Authorization'),
        isFalse,
      );
      expect(store.token, isNull);
    });

    test('no log record carries the session token', () async {
      final records = <LogRecord>[];
      final previousLevel = Logger.root.level;
      Logger.root.level = Level.ALL;
      final subscription = Logger.root.onRecord.listen(records.add);
      addTearDown(() {
        Logger.root.level = previousLevel;
        return subscription.cancel();
      });

      http.on('POST', '/auth/sign-in/email', signedInReply());
      await auth.signIn(email: 'person@example.com', password: 'pw');
      http.on('GET', '/auth/get-session', const FakeReply.offline());
      await auth.restore();
      http.on('GET', '/auth/get-session', sessionReply());
      await auth.restore();
      http.on('POST', '/auth/sign-out', const FakeReply(500, {}));
      await auth.signOut();
      http.on('POST', '/auth/sign-up/email', const FakeReply(200, {'bad': 1}));
      store.token = secretToken;
      await auth.signUp(email: 'p@example.com', name: 'P', password: 'pw');
      http.on('POST', '/auth/sign-in/email', twoFactorReply());
      await auth.signIn(email: 'person@example.com', password: 'pw');

      expect(records, isNotEmpty);
      for (final record in records) {
        final text =
            '${record.message} ${record.error} ${record.stackTrace} '
            '${record.object}';
        expect(text, isNot(contains(secretToken)), reason: record.message);
        expect(text, isNot(contains('Bearer')), reason: record.message);
      }
    });
  });

  test('signing in again makes a new session with the password', () async {
    final http = FakeHttpAdapter()
      ..on('POST', '/auth/sign-in/email', signedInReply());
    final store = MemoryTokenStore('old-token');
    final method = BetterAuthSignIn(
      iam: ApiClients(
        config: const ApiConfig(
          iamBaseUrl: 'http://iam.test/api',
          todoBaseUrl: 'http://todo.test/api',
        ),
        httpClientAdapter: http,
        onUnauthorized: () async {},
        store: store,
      ).iam,
    );

    expect(method.proofs, [Proof.password]);
    final fresh = await method.confirm(
      Proof.password,
      email: 'person@example.com',
      password: 'a-password',
    );

    expect(fresh?.idToken, isNull);
    expect(store.token, secretToken);
  });
}
