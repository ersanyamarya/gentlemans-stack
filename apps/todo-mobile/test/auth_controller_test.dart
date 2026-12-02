import 'package:flutter_test/flutter_test.dart';
import 'package:logging/logging.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/config/api_config.dart';

import 'support/fake_api.dart';

const _config = ApiConfig(
  iamBaseUrl: 'http://iam.test/api',
  todoBaseUrl: 'http://todo.test/api',
);

void main() {
  late FakeHttpAdapter http;
  late MemoryTokenStore store;
  late AuthController auth;

  setUp(() {
    http = FakeHttpAdapter();
    store = MemoryTokenStore();
    final clients = ApiClients(
      config: _config,
      httpClientAdapter: http,
      store: store,
    );
    auth = AuthController(iam: clients.iam, store: store);
  });

  group('restore', () {
    test('signs in with a stored token IAM still accepts', () async {
      store.token = secretToken;
      http.on('GET', '/auth/get-session', sessionReply());

      await auth.restore();

      expect(auth.status, AuthStatus.signedIn);
      expect(auth.user?.email, 'person@example.com');
    });

    test('forgets an expired token', () async {
      store.token = secretToken;
      http.on('GET', '/auth/get-session', const FakeReply(200, null));

      await auth.restore();

      expect(auth.status, AuthStatus.signedOut);
      expect(store.token, isNull);
    });

    test('is signed out without a token, and asks IAM nothing', () async {
      await auth.restore();

      expect(auth.status, AuthStatus.signedOut);
      expect(http.requests, isEmpty);
    });

    test('is signed out when secure storage fails', () async {
      final failing = AuthController(
        iam: ApiClients(
          config: _config,
          httpClientAdapter: http,
          store: store,
        ).iam,
        store: _FailingStore(),
      );

      await failing.restore();

      expect(failing.status, AuthStatus.signedOut);
      expect(failing.error, AuthController.genericMessage);
    });

    test('keeps the token when IAM cannot be reached', () async {
      store.token = secretToken;
      http.on('GET', '/auth/get-session', const FakeReply.offline());

      await auth.restore();

      expect(auth.status, AuthStatus.signedOut);
      expect(auth.error, AuthController.offlineMessage);
      expect(auth.canRetryRestore, isTrue);
      expect(store.token, secretToken);
    });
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

    expect(auth.error, 'User already exists');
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

    expect(http.requests.single.headers.containsKey('Authorization'), isFalse);
    expect(store.token, isNull);
  });

  test('signing out offline still forgets the token', () async {
    store.token = secretToken;
    http
      ..on('GET', '/auth/get-session', sessionReply())
      ..on('POST', '/auth/sign-out', const FakeReply.offline());
    await auth.restore();

    await auth.signOut();

    expect(auth.status, AuthStatus.signedOut);
    expect(store.token, isNull);
  });

  test('expire signs a signed-in person out', () async {
    store.token = secretToken;
    http.on('GET', '/auth/get-session', sessionReply());
    await auth.restore();

    await auth.expire();

    expect(auth.status, AuthStatus.signedOut);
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
}

class _FailingStore extends MemoryTokenStore {
  @override
  Future<String?> read() => Future.error(StateError('keychain unavailable'));
}
